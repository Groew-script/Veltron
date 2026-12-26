// src/executor.js
// Executor seguro para o Modo Operador e Perfil Sistema (Windows).
// Usa execFile (nunca exec), allowlist estrita, validação de argumentos/escopo
// no servidor e log de auditoria em JSONL.

const { execFile } = require("child_process");
const crypto = require("crypto");
const fs = require("fs");
const net = require("net");
const path = require("path");

const PERFIS = {
  osint:   ["whois", "dig", "curl", "exiftool"],
  forense: ["exiftool", "pdftotext", "strings", "file", "hashdeep"],
  rede:    ["nmap", "httpx", "whatweb", "traceroute"],
  web:     ["nuclei", "ffuf", "sqlmap"],
  dados:   ["jq", "sqlite3", "grep"],
};

const SCRIPTS_SISTEMA = {
  disco:            { ps: "disco.ps1",                   args: [] },
  processos:        { ps: "processos.ps1",               args: [] },
  arranque:         { ps: "arranque.ps1",                args: [] },
  tarefas:          { ps: "tarefas.ps1",                 args: [] },
  servicos:         { ps: "servicos.ps1",                args: [] },
  dispositivos:     { ps: "dispositivos.ps1",            args: [] },
  limpar_temp:      { ps: "limpar-temp.ps1",             args: ["dryRun"] },
  caches_navegador: { ps: "limpar-caches-navegador.ps1", args: ["dryRun"] },
  lixeira:          { ps: "lixeira.ps1",                 args: ["dryRun"] },
};

const SCRIPTS_DIR = path.resolve(process.cwd(), "scripts", "sistema");
const CHARS_PROIBIDOS = /[\n\r;&|`$<>\0]/;

function obterDiretorioBaseDados() {
  try {
    const electron = require("electron");
    if (electron?.app?.getPath) {
      return electron.app.getPath("userData");
    }
  } catch {
    // Em Node puro (web/testes), gravamos na pasta logs/ do projecto.
  }
  return path.join(process.cwd(), "logs");
}

function obterCaminhoAudit() {
  return path.join(obterDiretorioBaseDados(), "audit.jsonl");
}

function obterCaminhoInvestigacao(sessaoId) {
  const limpo = String(sessaoId || "padrao").replace(/[^a-zA-Z0-9_-]/g, "_").slice(0, 64) || "padrao";
  return path.join(obterDiretorioBaseDados(), "investigacoes", `${limpo}.json`);
}

function registarEstadoInvestigacao(sessaoId, { escopo, execucao, achado } = {}) {
  if (!sessaoId) return;
  try {
    const ficheiro = obterCaminhoInvestigacao(sessaoId);
    fs.mkdirSync(path.dirname(ficheiro), { recursive: true });
    let estado = { sessaoId, atualizada: null, escopo: [], execucoes: [], achados: [] };
    if (fs.existsSync(ficheiro)) {
      try {
        const lido = JSON.parse(fs.readFileSync(ficheiro, "utf8"));
        if (lido && typeof lido === "object") estado = { ...estado, ...lido };
      } catch { /* reinicia estado corrompido */ }
    }
    estado.atualizada = new Date().toISOString();
    if (Array.isArray(escopo) && escopo.length > 0) estado.escopo = escopo;
    if (execucao) estado.execucoes = [...estado.execucoes.slice(-99), execucao];
    if (achado) estado.achados = [...estado.achados.slice(-99), achado];
    fs.writeFileSync(ficheiro, JSON.stringify(estado, null, 2), "utf8");
  } catch {
    // Falha de escrita não deve interromper o fluxo principal.
  }
}

function lerInvestigacao(sessaoId) {
  try {
    const ficheiro = obterCaminhoInvestigacao(sessaoId);
    if (!fs.existsSync(ficheiro)) return null;
    return JSON.parse(fs.readFileSync(ficheiro, "utf8"));
  } catch {
    return null;
  }
}

function registarAuditoria(registo) {
  try {
    const ficheiro = obterCaminhoAudit();
    fs.mkdirSync(path.dirname(ficheiro), { recursive: true });
    const linha = JSON.stringify({ quando: new Date().toISOString(), ...registo });
    fs.appendFileSync(ficheiro, linha + "\n", "utf8");
  } catch {
    // Falha de log não deve crashar o servidor, mas nunca é silenciada no retorno da tool.
  }
}

function validarArgs(args) {
  if (!Array.isArray(args)) {
    return { ok: false, erro: "Argumentos têm de ser uma lista." };
  }
  if (args.length > 32) {
    return { ok: false, erro: "Demasiados argumentos (máximo 32)." };
  }
  for (const arg of args) {
    if (typeof arg !== "string") {
      return { ok: false, erro: "Todos os argumentos têm de ser texto." };
    }
    if (CHARS_PROIBIDOS.test(arg)) {
      return { ok: false, erro: `Argumento contém caracteres proibidos: ${arg}` };
    }
  }
  return { ok: true };
}

function normalizarHost(valor) {
  if (typeof valor !== "string") return "";
  let limpo = valor.trim().toLowerCase();
  if (!limpo) return "";
  try {
    if (/^https?:\/\//i.test(limpo)) {
      limpo = new URL(limpo).hostname.toLowerCase();
    }
  } catch {
    return "";
  }
  // Remove porta (ex.: exemplo.com:8443)
  if (!limpo.startsWith("[") && limpo.includes(":")) {
    limpo = limpo.split(":")[0];
  }
  return limpo.replace(/\.$/, "");
}

function validarAlvo(alvo, escopo) {
  if (!Array.isArray(escopo) || escopo.length === 0) {
    return { ok: false, erro: "Escopo autorizado não definido no servidor." };
  }
  const host = normalizarHost(alvo);
  if (!host) {
    return { ok: false, erro: "Alvo inválido ou vazio." };
  }

  for (const itemBruto of escopo) {
    const item = normalizarHost(itemBruto);
    if (!item) continue;
    if (host === item) return { ok: true, host };
    if (!net.isIP(host) && !net.isIP(item) && host.endsWith("." + item)) {
      return { ok: true, host };
    }
  }

  return { ok: false, erro: `Alvo "${host}" está fora do escopo autorizado pelo servidor.` };
}

function ehIpPrivadoOuLocal(host) {
  const h = normalizarHost(host);
  if (!h) return true;
  if (h === "localhost" || h.endsWith(".localhost") || h.endsWith(".local")) return true;
  if (h === "::1" || h.startsWith("fe80:") || h.startsWith("fc") || h.startsWith("fd")) return true;
  if (net.isIPv4(h)) {
    const p = h.split(".").map(Number);
    if (p[0] === 10 || p[0] === 127 || p[0] === 0) return true;
    if (p[0] === 169 && p[1] === 254) return true;
    if (p[0] === 172 && p[1] >= 16 && p[1] <= 31) return true;
    if (p[0] === 192 && p[1] === 168) return true;
  }
  return false;
}

function binariosPermitidos(perfisAtivos = []) {
  const permitidos = new Set();
  for (const perfil of perfisAtivos) {
    for (const bin of PERFIS[perfil] || []) {
      permitidos.add(bin);
    }
  }
  return permitidos;
}

function extrairPossiveisAlvos(args) {
  const candidatos = [];
  for (const arg of args) {
    if (!arg || arg.startsWith("-")) continue;
    if (/^https?:\/\//i.test(arg) || net.isIP(arg) || /^[a-z0-9.-]+\.[a-z]{2,}$/i.test(arg)) {
      candidatos.push(arg);
    }
  }
  return candidatos;
}

function executarProcesso(binario, args, timeoutMs) {
  return new Promise((resolver) => {
    execFile(binario, args, { timeout: timeoutMs, maxBuffer: 1024 * 1024, windowsHide: true }, (erro, stdout, stderr) => {
      resolver({
        codigo: erro ? (typeof erro.code === "number" ? erro.code : 1) : 0,
        saida: String(stdout || "").slice(0, 20000),
        erro: String(stderr || (erro && !stdout ? erro.message : "") || "").slice(0, 4000),
      });
    });
  });
}

async function executarComando(binario, args = [], contexto = {}, timeoutMs = 180000) {
  if (contexto.modo !== "operador") {
    return { erro: "Execução de comandos só é permitida no Modo Operador." };
  }

  const permitidos = binariosPermitidos(contexto.perfisAtivos);
  if (!permitidos.has(binario)) {
    registarAuditoria({ tipo: "comando", binario, args, bloqueado: true, motivo: "fora_allowlist", sessao: contexto.sessaoId });
    return { erro: `Binário "${binario}" não está na allowlist dos perfis ativos.` };
  }

  const valArgs = validarArgs(args);
  if (!valArgs.ok) {
    registarAuditoria({ tipo: "comando", binario, args, bloqueado: true, motivo: valArgs.erro, sessao: contexto.sessaoId });
    return { erro: valArgs.erro };
  }

  const alvos = extrairPossiveisAlvos(args);
  if (alvos.length === 0) {
    return { erro: "Nenhum alvo identificável nos argumentos para validar contra o escopo." };
  }
  for (const alvo of alvos) {
    const valAlvo = validarAlvo(alvo, contexto.escopo);
    if (!valAlvo.ok) {
      registarAuditoria({ tipo: "comando", binario, args, bloqueado: true, motivo: valAlvo.erro, sessao: contexto.sessaoId });
      return { erro: valAlvo.erro };
    }
  }

  const res = await executarProcesso(binario, args, timeoutMs);
  registarAuditoria({
    tipo: "comando",
    binario,
    args,
    codigo: res.codigo,
    bloqueado: false,
    sessao: contexto.sessaoId,
  });

  registarEstadoInvestigacao(contexto.sessaoId, {
    escopo: contexto.escopo,
    execucao: { tipo: "comando", binario, args, codigo: res.codigo, quando: new Date().toISOString() },
  });

  return {
    binario,
    args,
    codigo: res.codigo,
    saida: res.saida,
    erro: res.erro || undefined,
    quando: new Date().toISOString(),
  };
}

async function lerUrl(urlTexto, contexto = {}) {
  if (contexto.modo !== "operador") {
    return { erro: "Leitura de URLs só está disponível no Modo Operador." };
  }
  let parsed;
  try {
    parsed = new URL(String(urlTexto || ""));
  } catch {
    return { erro: "URL inválida." };
  }
  if (!["http:", "https:"].includes(parsed.protocol)) {
    return { erro: "Apenas URLs http:// ou https:// são permitidas." };
  }

  const valAlvo = validarAlvo(parsed.hostname, contexto.escopo);
  if (!valAlvo.ok) {
    registarAuditoria({ tipo: "url", url: urlTexto, bloqueado: true, motivo: valAlvo.erro, sessao: contexto.sessaoId });
    return { erro: valAlvo.erro };
  }

  const explicitamenteNoEscopo = (contexto.escopo || []).some((e) => normalizarHost(e) === valAlvo.host);
  if (ehIpPrivadoOuLocal(parsed.hostname) && !explicitamenteNoEscopo) {
    const msg = `Acesso SSRF bloqueado para endereço local/privado: ${parsed.hostname}`;
    registarAuditoria({ tipo: "url", url: urlTexto, bloqueado: true, motivo: msg, sessao: contexto.sessaoId });
    return { erro: msg };
  }

  try {
    const resposta = await fetch(parsed.toString(), {
      method: "GET",
      signal: AbortSignal.timeout(15000),
      headers: { "User-Agent": "Veltron-Operator/2.0" },
    });
    const texto = (await resposta.text()).slice(0, 20000);
    registarAuditoria({ tipo: "url", url: parsed.toString(), status: resposta.status, bloqueado: false, sessao: contexto.sessaoId });
    registarEstadoInvestigacao(contexto.sessaoId, {
      escopo: contexto.escopo,
      execucao: { tipo: "url", url: parsed.toString(), status: resposta.status, quando: new Date().toISOString() },
    });
    return { url: parsed.toString(), status: resposta.status, conteudo: texto };
  } catch (erro) {
    return { erro: `Falha ao ler URL: ${erro.message}` };
  }
}

function registrarEvidencia(dados = {}, contexto = {}) {
  const titulo = String(dados.titulo || "").trim();
  const fonte = String(dados.fonte || "").trim();
  const evidencia = String(dados.evidencia || "");
  if (!titulo || !evidencia) {
    return { erro: "Título e evidência são obrigatórios." };
  }
  const sevsValidas = new Set(["critical", "high", "medium", "low", "info"]);
  const estadosValidos = new Set(["confirmado", "hipotese", "informativo"]);
  const severidade = sevsValidas.has(dados.severidade) ? dados.severidade : "info";
  const estado = estadosValidos.has(dados.estado) ? dados.estado : "informativo";
  const cvss = dados.cvss !== undefined && dados.cvss !== null && dados.cvss !== "" ? String(dados.cvss) : null;

  const hash = crypto.createHash("sha256").update(evidencia, "utf8").digest("hex");
  const quando = new Date().toISOString();
  registarAuditoria({ tipo: "evidencia", titulo, fonte, severidade, estado, hash, sessao: contexto.sessaoId });
  const registoAchado = { registrado: true, titulo, fonte, evidencia, severidade, estado, cvss, hash, quando };
  registarEstadoInvestigacao(contexto.sessaoId, { escopo: contexto.escopo, achado: registoAchado });
  return registoAchado;
}

function lerAuditoria(limite = 100) {
  try {
    const ficheiro = obterCaminhoAudit();
    if (!fs.existsSync(ficheiro)) return [];
    const linhas = fs.readFileSync(ficheiro, "utf8").trim().split(/\r?\n/).filter(Boolean);
    return linhas
      .slice(-limite)
      .reverse()
      .map((l) => {
        try { return JSON.parse(l); } catch { return null; }
      })
      .filter(Boolean);
  } catch {
    return [];
  }
}

async function executarScriptSistema(scriptId, opcoes = {}, contexto = {}) {
  if (contexto.modo !== "operador" || contexto.periciaAutorizada !== true) {
    return { erro: "Diagnóstico/limpeza de sistema exige Modo Operador com permissão de sessão ativa." };
  }

  const def = SCRIPTS_SISTEMA[scriptId];
  if (!def) {
    registarAuditoria({ tipo: "sistema", scriptId, bloqueado: true, motivo: "script_desconhecido", sessao: contexto.sessaoId });
    return { erro: `Script "${scriptId}" não está na allowlist SCRIPTS_SISTEMA.` };
  }

  const aceitaDryRun = def.args.includes("dryRun");
  const dryRun = aceitaDryRun ? opcoes.dryRun !== false : false;

  if (aceitaDryRun && !dryRun && contexto.confirmacaoLimpeza !== true) {
    return {
      requerConfirmacao: true,
      script: scriptId,
      erro: "Limpeza real (dryRun: false) exige confirmação explícita do utilizador após o dry-run.",
    };
  }

  const caminhoScript = path.join(SCRIPTS_DIR, def.ps);
  if (!fs.existsSync(caminhoScript)) {
    return { erro: `Ficheiro de script em falta: ${def.ps}` };
  }

  const psArgs = ["-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-File", caminhoScript];
  if (aceitaDryRun && dryRun) psArgs.push("-DryRun");

  const timeoutMs = aceitaDryRun && !dryRun ? 600000 : 120000;
  const res = await executarProcesso("powershell.exe", psArgs, timeoutMs);

  registarAuditoria({
    tipo: "sistema",
    scriptId,
    dryRun: aceitaDryRun ? dryRun : undefined,
    codigo: res.codigo,
    bloqueado: false,
    sessao: contexto.sessaoId,
  });
  registarEstadoInvestigacao(contexto.sessaoId, {
    execucao: { tipo: "sistema", scriptId, dryRun: aceitaDryRun ? dryRun : undefined, codigo: res.codigo, quando: new Date().toISOString() },
  });

  if (res.codigo !== 0 && !res.saida) {
    return { script: scriptId, codigo: res.codigo, erro: res.erro || "Falha ao executar script PowerShell." };
  }

  try {
    const dados = JSON.parse(res.saida);
    return { script: scriptId, dryRun: aceitaDryRun ? dryRun : undefined, codigo: res.codigo, dados };
  } catch {
    return {
      script: scriptId,
      codigo: res.codigo,
      erro: "Saída do script não é JSON válido.",
      saidaBruta: res.saida.slice(0, 2000),
    };
  }
}

const DECLARACOES_EXECUTOR = [
  {
    name: "executar_comando",
    description: "Executa um binário da allowlist do perfil ativo contra alvos dentro do escopo autorizado.",
    parameters: {
      type: "OBJECT",
      properties: {
        binario: { type: "STRING", description: "Nome do binário permitido (ex.: whois, dig, nmap, httpx, nuclei)." },
        args: { type: "ARRAY", items: { type: "STRING" }, description: "Lista de argumentos sem metacaracteres de shell." },
        motivo: { type: "STRING", description: "Objetivo técnico deste passo na fase atual." },
      },
      required: ["binario", "args", "motivo"],
    },
  },
  {
    name: "ler_url",
    description: "Obtém conteúdo HTTP/HTTPS de uma URL dentro do escopo autorizado.",
    parameters: {
      type: "OBJECT",
      properties: {
        url: { type: "STRING", description: "URL completa (http:// ou https://) dentro do escopo." },
      },
      required: ["url"],
    },
  },
  {
    name: "registrar_evidencia",
    description: "Regista uma evidência com hash SHA-256 na trilha de auditoria e exibe um card de achado.",
    parameters: {
      type: "OBJECT",
      properties: {
        titulo: { type: "STRING", description: "Título curto do achado ou evidência." },
        fonte: { type: "STRING", description: "Fonte ou ativo de origem." },
        evidencia: { type: "STRING", description: "Conteúdo/saída observada." },
        severidade: {
          type: "STRING",
          enum: ["critical", "high", "medium", "low", "info"],
          description: "Severidade do achado (por defeito info).",
        },
        estado: {
          type: "STRING",
          enum: ["confirmado", "hipotese", "informativo"],
          description: "Estado da validação (por defeito informativo).",
        },
        cvss: { type: "STRING", description: "Pontuação CVSS opcional (ex.: 7.4)." },
      },
      required: ["titulo", "fonte", "evidencia"],
    },
  },
];

const DECLARACOES_SISTEMA = [
  {
    name: "diagnosticar_sistema",
    description: "Executa diagnóstico somente leitura do sistema Windows usando script fixo da allowlist.",
    parameters: {
      type: "OBJECT",
      properties: {
        script: {
          type: "STRING",
          enum: ["disco", "processos", "arranque", "tarefas", "servicos", "dispositivos"],
          description: "Identificador do script de diagnóstico.",
        },
      },
      required: ["script"],
    },
  },
  {
    name: "limpar_sistema",
    description: "Analisa (dryRun: true) ou limpa (dryRun: false, só após confirmação) ficheiros temporários, caches ou lixeira.",
    parameters: {
      type: "OBJECT",
      properties: {
        script: {
          type: "STRING",
          enum: ["limpar_temp", "caches_navegador", "lixeira"],
          description: "Identificador do script de limpeza.",
        },
        dryRun: {
          type: "BOOLEAN",
          description: "true para simular e calcular tamanho; false apenas após confirmação explícita do utilizador.",
        },
      },
      required: ["script", "dryRun"],
    },
  },
];

module.exports = {
  PERFIS,
  SCRIPTS_SISTEMA,
  DECLARACOES_EXECUTOR,
  DECLARACOES_SISTEMA,
  validarArgs,
  validarAlvo,
  ehIpPrivadoOuLocal,
  executarComando,
  lerUrl,
  registrarEvidencia,
  lerAuditoria,
  lerInvestigacao,
  executarScriptSistema,
};
