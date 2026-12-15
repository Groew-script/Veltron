// Interface do Veltron. A comunicação com o servidor e o histórico existente
// são preservados; este ficheiro também controla os novos elementos visuais.
const listaDeMensagens = document.getElementById("mensagens");
const formulario = document.getElementById("formulario");
const caixa = document.getElementById("caixa");
const botao = document.getElementById("botao");
const sugestoes = document.getElementById("sugestoes");
const contador = document.getElementById("contador");
const botaoNova = document.getElementById("botaoNova");
const toggleTema = document.getElementById("toggle-tema");
const btnTema = document.getElementById("btn-tema");
const CHAVE_HISTORICO = "assistente:conversa";
const CHAVE_TEMA = "veltron:tema";
let MENSAGEM_INICIAL = "Olá! Sou o Veltron. Em que posso ajudar?";
const CHAVE_CONVERSAS = "veltron:conversas";
const CHAVE_CONFIG = "veltron:config";
const TITULO_PADRAO = "Nova conversa";

// ——— Configurações simples (guardadas no navegador) ———
let config = { enterEnvia: true, tamanhoTexto: "medio" };
try {
  const guardada = JSON.parse(localStorage.getItem(CHAVE_CONFIG) || "{}");
  if (typeof guardada.enterEnvia === "boolean") config.enterEnvia = guardada.enterEnvia;
  if (["pequeno", "medio", "grande"].includes(guardada.tamanhoTexto)) config.tamanhoTexto = guardada.tamanhoTexto;
} catch {}
function guardarConfig() {
  try { localStorage.setItem(CHAVE_CONFIG, JSON.stringify(config)); } catch {}
  document.documentElement.setAttribute("data-texto", config.tamanhoTexto);
}
document.documentElement.setAttribute("data-texto", config.tamanhoTexto);

// ——— Conversas: cada conversa tem id, título, mensagens e data da última atividade ———
let conversas = [];
let conversaAtual = null;
let historico = []; // aponta sempre para as mensagens da conversa atual

function criarConversa() {
  return { id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6), titulo: TITULO_PADRAO, mensagens: [], atualizada: Date.now() };
}
function mensagensValidas(lista) {
  return Array.isArray(lista) ? lista.filter(m => m && typeof m.texto === "string" && ["utilizador", "assistente"].includes(m.papel)) : [];
}
try {
  const lidas = JSON.parse(localStorage.getItem(CHAVE_CONVERSAS) || "[]");
  if (Array.isArray(lidas)) {
    conversas = lidas
      .filter(c => c && typeof c.id === "string")
      .map(c => ({ id: c.id, titulo: String(c.titulo || TITULO_PADRAO), mensagens: mensagensValidas(c.mensagens), atualizada: Number(c.atualizada) || 0 }));
  }
} catch { conversas = []; }

// Se existir a conversa da versão antiga, passa a ser a primeira da lista.
try {
  const antiga = mensagensValidas(JSON.parse(localStorage.getItem(CHAVE_HISTORICO) || "[]"));
  if (conversas.length === 0 && antiga.length > 0) {
    const c = criarConversa();
    c.mensagens = antiga;
    c.titulo = antiga[0].texto.slice(0, 40); // o título é a primeira pergunta
    conversas.push(c);
  }
} catch {}

// Ao abrir a página, começamos numa conversa nova e vazia (as outras ficam em "Conversas").
conversaAtual = criarConversa();
historico = conversaAtual.mensagens;

function guardarConversas() {
  // Só entra na lista depois de ter pelo menos uma mensagem.
  if (conversaAtual.mensagens.length > 0 && !conversas.includes(conversaAtual)) conversas.push(conversaAtual);
  if (conversaAtual.titulo === TITULO_PADRAO && conversaAtual.mensagens[0]) {
    conversaAtual.titulo = conversaAtual.mensagens[0].texto.slice(0, 40);
  }
  conversaAtual.atualizada = Date.now();
  conversaAtual.mensagens = conversaAtual.mensagens.slice(-100);
  historico = conversaAtual.mensagens;
  // Guardamos só as 30 conversas mais recentes para não encher o navegador.
  conversas.sort((a, b) => b.atualizada - a.atualizada);
  conversas = conversas.slice(0, 30);
  try { localStorage.setItem(CHAVE_CONVERSAS, JSON.stringify(conversas)); localStorage.removeItem(CHAVE_HISTORICO); } catch {}
}

function aplicarTema(tema) {
  const valido = tema === "claro" ? "claro" : "escuro";
  document.documentElement.setAttribute("data-tema", valido);
  toggleTema.checked = valido === "claro";
  try { localStorage.setItem(CHAVE_TEMA, valido); } catch {}
}
try { aplicarTema(localStorage.getItem(CHAVE_TEMA) || "escuro"); } catch { aplicarTema("escuro"); }
toggleTema.addEventListener("change", () => aplicarTema(toggleTema.checked ? "claro" : "escuro"));
btnTema?.addEventListener("click", () => aplicarTema(document.documentElement.dataset.tema === "escuro" ? "claro" : "escuro"));

async function carregarInfo() {
  try {
    const res = await fetch("/api/info");
    if (!res.ok) return;
    const dados = await res.json();
    const nome = dados.nome || "Veltron";
    document.title = `${nome} — Assistente pessoal`;
    document.querySelector(".header-info strong").textContent = nome;
    document.querySelector(".perfil strong").textContent = nome;
    MENSAGEM_INICIAL = `Olá! Sou o ${nome}. Em que posso ajudar?`;
    if (historico.length === 0 && listaDeMensagens.children.length <= 1) {
      listaDeMensagens.innerHTML = "";
      adicionarMensagem(MENSAGEM_INICIAL, "assistente");
    }
  } catch { /* O chat continua disponível mesmo se a informação do servidor falhar. */ }
}
function horaAtual() {
  return new Date().toLocaleTimeString("pt-PT", { hour: "2-digit", minute: "2-digit" });
}
function criarFeedback(conteudo) {
  const feedback = document.createElement("div");
  feedback.className = "feedback";
  const icones = [
    ['<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 10v12"/><path d="M15 5.88 14 10h5.83a2 2 0 0 1 1.92 2.56l-2.33 8A2 2 0 0 1 17.5 22H4a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2h2.76a2 2 0 0 0 1.79-1.11L12 2a3.13 3.13 0 0 1 3 3.88Z"/></svg>', "Gostei"],
    ['<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M17 14V2"/><path d="M9 18.12 10 14H4.17a2 2 0 0 1-1.92-2.56l2.33-8A2 2 0 0 1 6.5 2H20a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2h-2.76a2 2 0 0 0-1.79 1.11L12 22a3.13 3.13 0 0 1-3-3.88Z"/></svg>', "Não gostei"]
  ];
  icones.forEach(([svg, titulo]) => {
    const btn = document.createElement("button");
    btn.type = "button"; btn.className = "btn-feedback"; btn.innerHTML = svg;
    btn.title = titulo; btn.setAttribute("aria-label", titulo);
    btn.addEventListener("click", () => {
      feedback.querySelectorAll("button").forEach(b => b.classList.remove("selecionado"));
      btn.classList.add("selecionado");
    });
    feedback.appendChild(btn);
  });
  conteudo.appendChild(feedback);
}
function formatarMarkdown(texto) {
  const seguro = texto
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
  return seguro
    .replace(/^#{1,3}\s+(.+)$/gm, "<strong>$1</strong>")
    .replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>")
    .replace(/\*([^*\n]+?)\*/g, "<em>$1</em>")
    .replace(/`([^`\n]+?)`/g, "<code style=\"background:rgba(255,255,255,0.1);padding:1px 5px;border-radius:4px;font-size:0.9em;\">$1</code>")
    .replace(/\n/g, "<br>");
}
function adicionarMensagem(texto, tipo) {
  const linha = document.createElement("div");
  linha.className = `mensagem-linha mensagem-linha--${tipo}`;
  const avatar = document.createElement("div");
  avatar.className = `mensagem-avatar mensagem-avatar--${tipo}`;
  avatar.textContent = tipo === "utilizador" ? "Tu" : "V";
  const conteudo = document.createElement("div"); conteudo.className = "mensagem-conteudo";
  const balao = document.createElement("div"); balao.className = `mensagem mensagem--${tipo}`;
  if (tipo === "assistente") balao.innerHTML = formatarMarkdown(texto);
  else balao.textContent = texto;
  const meta = document.createElement("div"); meta.className = "mensagem-meta"; meta.textContent = horaAtual();
  conteudo.append(balao, meta);
  if (tipo === "assistente") {
    const copiar = document.createElement("button"); copiar.type = "button"; copiar.className = "btn-copiar"; copiar.textContent = "Copiar";
    copiar.addEventListener("click", async () => {
      try { await navigator.clipboard.writeText(balao.textContent); copiar.textContent = "Copiado!"; }
      catch { copiar.textContent = "Não foi possível copiar"; }
      setTimeout(() => { copiar.textContent = "Copiar"; }, 1600);
    });
    meta.appendChild(copiar);
    criarFeedback(conteudo);
  }
  linha.append(avatar, conteudo); listaDeMensagens.appendChild(linha);
  listaDeMensagens.scrollTop = listaDeMensagens.scrollHeight;
  return linha;
}
function adicionarIndicadorPensando() {
  const linha = document.createElement("div"); linha.className = "mensagem-linha mensagem-linha--assistente";
  const avatar = document.createElement("div"); avatar.className = "mensagem-avatar mensagem-avatar--assistente"; avatar.textContent = "V";
  const balao = document.createElement("div"); balao.className = "mensagem mensagem--assistente mensagem--pensando";
  for (let i = 0; i < 3; i++) { const ponto = document.createElement("span"); ponto.className = "ponto-pensar"; balao.appendChild(ponto); }
  linha.append(avatar, balao); listaDeMensagens.appendChild(linha); listaDeMensagens.scrollTop = listaDeMensagens.scrollHeight;
  return linha;
}
function atualizarContador() { contador.textContent = `${caixa.value.length} / 2000`; }
function definirOcupado(ocupado) { caixa.disabled = ocupado; botao.disabled = ocupado; botaoNova.disabled = ocupado; if (!ocupado) caixa.focus(); }
async function enviarMensagem(textoOpcional) {
  const texto = (textoOpcional ?? caixa.value).trim();
  if (!texto || caixa.disabled) return;
  sugestoes.classList.add("oculto");
  adicionarMensagem(texto, "utilizador");
  caixa.value = ""; caixa.style.height = "auto"; atualizarContador(); definirOcupado(true);
  const aviso = adicionarIndicadorPensando();
  let balaoResposta = null; let linhaResposta = null; let textoAcumulado = "";
  const anexosParaEnviar = anexosContexto;
  anexosContexto = "";
  if (typeof anexosBarra !== "undefined") { anexosBarra.innerHTML = ""; anexosBarra.hidden = true; }
  try {
    const resposta = await fetch("/api/chat/stream", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ mensagem: texto, anexos: anexosParaEnviar, historico: historico.slice(-20) }) });
    if (!resposta.ok) {
      const dados = await resposta.json().catch(() => ({})); aviso.remove(); adicionarMensagem(dados.erro || "Algo correu mal.", "erro"); return;
    }
    const leitor = resposta.body.getReader(); const descodificador = new TextDecoder(); let buffer = "";
    while (true) {
      const { done, value } = await leitor.read(); if (done) break;
      buffer += descodificador.decode(value, { stream: true });
      const linhas = buffer.split(/\r?\n/); buffer = linhas.pop() ?? "";
      for (const linha of linhas) {
        const limpa = linha.trim(); if (!limpa.startsWith("data:")) continue;
        const evento = JSON.parse(limpa.slice(5).trim()); if (evento.erro) throw new Error(evento.erro);
        if (evento.pedaco) {
          textoAcumulado += evento.pedaco;
          if (!balaoResposta) { aviso.remove(); linhaResposta = adicionarMensagem("", "assistente"); balaoResposta = linhaResposta.querySelector(".mensagem"); }
          balaoResposta.innerHTML = formatarMarkdown(textoAcumulado.trimStart()); listaDeMensagens.scrollTop = listaDeMensagens.scrollHeight;
        }
      }
    }
    if (!balaoResposta && textoAcumulado) { aviso.remove(); adicionarMensagem(textoAcumulado.trim(), "assistente"); }
    historico.push({ papel: "utilizador", texto }, { papel: "assistente", texto: textoAcumulado.trim() });
    guardarConversas();
  } catch (erro) {
    aviso.remove(); adicionarMensagem(erro.message || "Erro na ligação.", "erro");
  } finally { definirOcupado(false); }
}

// Desenha no ecrã a conversa que está aberta.
function mostrarConversaAtual() {
  listaDeMensagens.innerHTML = "";
  if (historico.length === 0) {
    adicionarMensagem(MENSAGEM_INICIAL, "assistente");
    sugestoes.classList.remove("oculto");
  } else {
    historico.forEach(m => adicionarMensagem(m.texto, m.papel));
    sugestoes.classList.add("oculto");
  }
}
function novaConversa() {
  if (caixa.disabled) return false; // está a responder, espera
  if (conversaAtual.mensagens.length > 0) {
    conversaAtual = criarConversa();
    historico = conversaAtual.mensagens;
  }
  mostrarConversaAtual();
  caixa.focus();
  return true;
}
function abrirConversa(id) {
  if (caixa.disabled) return false;
  const alvo = conversas.find(c => c.id === id);
  if (!alvo) return false;
  conversaAtual = alvo;
  historico = alvo.mensagens;
  mostrarConversaAtual();
  return true;
}
function apagarConversa(id) {
  if (caixa.disabled) return false;
  conversas = conversas.filter(c => c.id !== id);
  if (conversaAtual.id === id) { conversaAtual = criarConversa(); historico = conversaAtual.mensagens; mostrarConversaAtual(); }
  try { localStorage.setItem(CHAVE_CONVERSAS, JSON.stringify(conversas)); } catch {}
  return true;
}
function apagarTodasAsConversas() {
  if (caixa.disabled) return false;
  conversas = [];
  conversaAtual = criarConversa(); historico = conversaAtual.mensagens;
  try { localStorage.removeItem(CHAVE_CONVERSAS); localStorage.removeItem(CHAVE_HISTORICO); } catch {}
  mostrarConversaAtual();
  return true;
}

carregarInfo();
mostrarConversaAtual();
botaoNova.addEventListener("click", () => { novaConversa(); fecharSidebar(); window.Veltron?.fecharPainel?.(); });
formulario.addEventListener("submit", e => { e.preventDefault(); enviarMensagem(); });
caixa.addEventListener("keydown", e => { if (e.key === "Enter" && !e.shiftKey && (config.enterEnvia || e.ctrlKey)) { e.preventDefault(); enviarMensagem(); } });
caixa.addEventListener("input", () => { caixa.style.height = "auto"; caixa.style.height = `${Math.min(caixa.scrollHeight, 180)}px`; atualizarContador(); });
sugestoes.querySelectorAll("[data-texto]").forEach(btn => btn.addEventListener("click", () => enviarMensagem(btn.dataset.texto)));
document.getElementById("atalhoBtn").addEventListener("click", () => { sugestoes.classList.toggle("oculto"); });
const painelFundoEl = document.getElementById("painelFundo");
const painelFecharEl = document.getElementById("painelFechar");
function fecharPopup() {
  if (painelFundoEl) painelFundoEl.hidden = true;
}
painelFecharEl?.addEventListener("click", fecharPopup);
painelFundoEl?.addEventListener("click", (e) => {
  if (e.target === painelFundoEl) fecharPopup();
});
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && painelFundoEl && !painelFundoEl.hidden) fecharPopup();
});

const inputFicheiros = document.createElement("input");
inputFicheiros.type = "file";
inputFicheiros.multiple = true;
inputFicheiros.hidden = true;
document.body.appendChild(inputFicheiros);

const inputPasta = document.createElement("input");
inputPasta.type = "file";
inputPasta.multiple = true;
inputPasta.setAttribute("webkitdirectory", "");
inputPasta.setAttribute("directory", "");
inputPasta.hidden = true;
document.body.appendChild(inputPasta);

const IGNORAR_PASTAS = ["node_modules/", ".git/", "dist/", "build/", ".next/"];
const EXT_BINARIAS = /\.(png|jpe?g|gif|webp|ico|bmp|svgz|mp3|wav|ogg|mp4|webm|avi|mov|woff2?|ttf|eot|otf|exe|dll|so|dylib|bin|class|pyc|o|a|7z|rar|tar|gz)$/i;
let anexosContexto = "";

function carregarScriptExterno(src) {
  return new Promise((resolve, reject) => {
    if (document.querySelector(`script[src="${src}"]`)) return resolve();
    const s = document.createElement("script");
    s.src = src;
    s.onload = resolve;
    s.onerror = () => reject(new Error(`Falha ao carregar ${src}`));
    document.head.appendChild(s);
  });
}

async function extrairTextoPdf(arrayBuffer) {
  await carregarScriptExterno("https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js");
  const pdfjsLib = window.pdfjsLib;
  pdfjsLib.GlobalWorkerOptions.workerSrc = "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js";
  const pdf = await pdfjsLib.getDocument({ data: arrayBuffer }).promise;
  const paginas = [];
  const maxPaginas = Math.min(pdf.numPages, 1000);
  let total = 0;
  for (let i = 1; i <= maxPaginas; i++) {
    const pagina = await pdf.getPage(i);
    const conteudo = await pagina.getTextContent();
    const txt = conteudo.items.map(item => item.str).join(" ");
    paginas.push(txt);
    total += txt.length;
    if (total >= 150000) break;
  }
  return paginas.join("\n");
}

async function extrairTextoZip(arrayBuffer, nomeZip, limiteRestante) {
  await carregarScriptExterno("https://cdnjs.cloudflare.com/ajax/libs/jszip/3.10.1/jszip.min.js");
  const zip = await window.JSZip.loadAsync(arrayBuffer);
  const partesZip = [];
  let chars = 0;

  for (const [caminho, entrada] of Object.entries(zip.files)) {
    if (entrada.dir || IGNORAR_PASTAS.some(p => caminho.includes(p))) continue;
    if (chars >= limiteRestante) break;
    try {
      if (/\.pdf$/i.test(caminho)) {
        const buf = await entrada.async("arraybuffer");
        const txt = (await extrairTextoPdf(buf)).slice(0, 150000);
        if (txt.trim()) {
          chars += txt.length;
          partesZip.push(`--- ${nomeZip}/${caminho} ---\n${txt}`);
        }
      } else if (!EXT_BINARIAS.test(caminho)) {
        const txt = await entrada.async("string");
        if (!txt.includes("\0")) {
          const trecho = txt.slice(0, 150000);
          chars += trecho.length;
          partesZip.push(`--- ${nomeZip}/${caminho} ---\n${trecho}`);
        }
      }
    } catch {}
  }
  return { texto: partesZip.join("\n\n"), chars };
}

const anexarMenu = document.createElement("div");
anexarMenu.className = "anexar-menu";
anexarMenu.hidden = true;
anexarMenu.style.cssText = "position:fixed;z-index:1200;min-width:210px;padding:6px;border-radius:12px;background:var(--fundo-painel, #151923);border:1px solid rgba(255,255,255,0.12);box-shadow:0 12px 32px rgba(0,0,0,0.45);backdrop-filter:blur(12px);display:flex;flex-direction:column;gap:4px;opacity:0;transform:translateY(6px) scale(0.97);transition:opacity 0.16s ease, transform 0.16s ease;";
anexarMenu.innerHTML = `
  <button id="btnEscolherFicheiros" type="button" style="display:flex;align-items:center;gap:10px;width:100%;padding:9px 12px;border:none;border-radius:8px;background:transparent;color:inherit;font:inherit;font-size:13.5px;cursor:pointer;text-align:left;">
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14.5 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7.5L14.5 2z"/><polyline points="14 2 14 8 20 8"/></svg>
    Selecionar ficheiros
  </button>
  <button id="btnEscolherPasta" type="button" style="display:flex;align-items:center;gap:10px;width:100%;padding:9px 12px;border:none;border-radius:8px;background:transparent;color:inherit;font:inherit;font-size:13.5px;cursor:pointer;text-align:left;">
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 20h16a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.93a2 2 0 0 1-1.66-.9l-.82-1.2A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13c0 1.1.9 2 2 2Z"/></svg>
    Selecionar pasta
  </button>
`;
document.body.appendChild(anexarMenu);

anexarMenu.querySelectorAll("button").forEach(b => {
  b.addEventListener("mouseenter", () => { b.style.background = "rgba(255,255,255,0.08)"; });
  b.addEventListener("mouseleave", () => { b.style.background = "transparent"; });
});

function abrirAnexarMenu() {
  const btn = document.getElementById("anexarBtn");
  const rect = btn.getBoundingClientRect();
  anexarMenu.hidden = false;
  anexarMenu.style.left = `${Math.max(12, rect.left)}px`;
  anexarMenu.style.bottom = `${window.innerHeight - rect.top + 8}px`;
  requestAnimationFrame(() => {
    anexarMenu.style.opacity = "1";
    anexarMenu.style.transform = "translateY(0) scale(1)";
  });
}
function fecharAnexarMenu() {
  if (anexarMenu.hidden) return;
  anexarMenu.style.opacity = "0";
  anexarMenu.style.transform = "translateY(6px) scale(0.97)";
  setTimeout(() => { anexarMenu.hidden = true; }, 160);
}

document.getElementById("btnEscolherFicheiros").addEventListener("click", () => { fecharAnexarMenu(); inputFicheiros.click(); });
document.getElementById("btnEscolherPasta").addEventListener("click", () => { fecharAnexarMenu(); inputPasta.click(); });
document.addEventListener("click", (e) => {
  if (!anexarMenu.hidden && !anexarMenu.contains(e.target) && e.target.id !== "anexarBtn" && !e.target.closest("#anexarBtn")) {
    fecharAnexarMenu();
  }
});

async function processarSelecaoArquivos(files) {
  const todos = Array.from(files || []).filter(f => {
    const caminho = f.webkitRelativePath || f.name;
    return !IGNORAR_PASTAS.some(p => caminho.includes(p));
  });
  if (!todos.length) return;

  const legiveis = todos.filter(f => /\.pdf$/i.test(f.name) || /\.zip$/i.test(f.name) || !EXT_BINARIAS.test(f.name)).slice(0, 10);
  const partes = [];
  let totalChars = 0;

  for (const f of legiveis) {
    if (totalChars >= 150000) break;
    const nome = f.webkitRelativePath || f.name;
    try {
      if (/\.pdf$/i.test(f.name)) {
        const texto = await extrairTextoPdf(await f.arrayBuffer());
        const trecho = texto.slice(0, 150000 - totalChars);
        if (trecho.trim()) {
          totalChars += trecho.length;
          partes.push(`--- ${nome} ---\n${trecho}`);
        }
      } else if (/\.zip$/i.test(f.name)) {
        const res = await extrairTextoZip(await f.arrayBuffer(), nome, 150000 - totalChars);
        if (res.texto) {
          totalChars += res.chars;
          partes.push(res.texto);
        }
      } else {
        const texto = await f.text();
        if (!texto.includes("\0")) {
          const trecho = texto.slice(0, 150000 - totalChars);
          totalChars += trecho.length;
          partes.push(`--- ${nome} ---\n${trecho}`);
        }
      }
    } catch {}
  }

  const listaNomes = todos.slice(0, 25).map(f => f.webkitRelativePath || f.name).join(", ");
  anexosContexto = `Contexto do projeto/ficheiros anexados (${todos.length} ficheiro(s): ${listaNomes}):\n\n${partes.join("\n\n")}`;

  const ehPasta = todos.some(f => f.webkitRelativePath && f.webkitRelativePath.includes("/"));
  const tituloChip = ehPasta
    ? `${todos[0].webkitRelativePath.split("/")[0]} (${todos.length} ficheiros)`
    : (todos.length === 1 ? todos[0].name : `${todos.length} ficheiros`);
  mostrarAnexoChip(tituloChip, ehPasta);
  caixa.focus();
}

const anexosBarra = document.createElement("div");
anexosBarra.id = "anexosBarra";
anexosBarra.hidden = true;
anexosBarra.style.cssText = "display:flex;flex-wrap:wrap;gap:8px;flex-basis:100%;width:100%;order:-1;padding:2px 0 8px;";
caixa.parentElement.style.flexWrap = "wrap";
caixa.parentElement.insertBefore(anexosBarra, caixa);
caixa.style.scrollbarWidth = "none";
caixa.style.overflowY = "hidden";

function mostrarAnexoChip(titulo, ehPasta) {
  const icone = ehPasta
    ? `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 20h16a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.93a2 2 0 0 1-1.66-.9l-.82-1.2A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13c0 1.1.9 2 2 2Z"/></svg>`
    : `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14.5 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7.5L14.5 2z"/><polyline points="14 2 14 8 20 8"/></svg>`;
  anexosBarra.innerHTML = `
    <span style="display:inline-flex;align-items:center;gap:8px;padding:7px 12px;border-radius:10px;background:rgba(255,255,255,0.07);border:1px solid rgba(255,255,255,0.12);font-size:13px;max-width:100%;">
      ${icone}
      <span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;max-width:240px;">${titulo.replace(/</g, "&lt;")}</span>
      <button type="button" id="removerAnexoBtn" aria-label="Remover anexo" style="border:none;background:transparent;color:inherit;cursor:pointer;font-size:15px;line-height:1;padding:0 2px;opacity:0.75;">&times;</button>
    </span>`;
  anexosBarra.hidden = false;
  document.getElementById("removerAnexoBtn").addEventListener("click", () => {
    anexosContexto = "";
    anexosBarra.innerHTML = "";
    anexosBarra.hidden = true;
  });
}
inputFicheiros.addEventListener("change", () => { processarSelecaoArquivos(inputFicheiros.files); inputFicheiros.value = ""; });
inputPasta.addEventListener("change", () => { processarSelecaoArquivos(inputPasta.files); inputPasta.value = ""; });

document.getElementById("anexarBtn").addEventListener("click", () => {
  if (anexarMenu.hidden) abrirAnexarMenu();
  else fecharAnexarMenu();
});
document.getElementById("premiumInfo")?.addEventListener("click", () => { alert("As funcionalidades Premium estarão disponíveis numa atualização futura."); });
document.getElementById("maisOpcoes").addEventListener("click", () => {
  const fundo = document.getElementById("painelFundo");
  const titulo = document.getElementById("painelTitulo");
  const corpo = document.getElementById("painelCorpo");
  if (!fundo || !titulo || !corpo) return;

  titulo.textContent = "Sobre o Veltron";
  corpo.innerHTML = `
    <div style="display:flex;flex-direction:column;gap:12px;line-height:1.5;">
      <p><strong>Veltron</strong> é o teu assistente pessoal inteligente, pensado para conversar de forma natural e ajudar no dia a dia.</p>
      <p><strong>Ano de criação:</strong> 2026<br><strong>Criador:</strong> Equipa Veltron</p>
      <div>
        <strong>O que posso fazer por ti:</strong>
        <ul style="margin:6px 0 0 18px;display:flex;flex-direction:column;gap:4px;">
          <li>Responder a perguntas e explicar temas complexos de forma simples</li>
          <li>Ajudar a estudar, programar e rever textos</li>
          <li>Organizar ideias, planos de produtividade e resumos</li>
          <li>Guardar lembretes, anotações e histórico de conversas no navegador</li>
          <li>Receber mensagens por voz através do microfone</li>
        </ul>
      </div>
    </div>
  `;
  fundo.hidden = false;
});

const sidebar = document.getElementById("sidebar"); const overlay = document.getElementById("sidebarOverlay");
function fecharSidebar() { sidebar.classList.remove("aberta"); overlay.classList.remove("visivel"); }
document.getElementById("abrirMenu")?.addEventListener("click", () => { sidebar.classList.add("aberta"); overlay.classList.add("visivel"); });
document.getElementById("fecharMenu")?.addEventListener("click", fecharSidebar);
overlay.addEventListener("click", fecharSidebar);

const microfone = document.getElementById("microfoneBtn");
const ReconhecimentoVoz = window.SpeechRecognition || window.webkitSpeechRecognition;
if (ReconhecimentoVoz) {
  microfone.addEventListener("click", () => {
    const reconhecimento = new ReconhecimentoVoz(); reconhecimento.lang = "pt-PT"; reconhecimento.interimResults = false;
    microfone.classList.add("selecionado");
    reconhecimento.onresult = e => { caixa.value = `${caixa.value} ${e.results[0][0].transcript}`.trim(); caixa.dispatchEvent(new Event("input")); };
    reconhecimento.onerror = () => alert("Não foi possível reconhecer a voz. Verifica a permissão do microfone.");
    reconhecimento.onend = () => microfone.classList.remove("selecionado"); reconhecimento.start();
  });
} else { microfone.hidden = true; }

// Funções que o menu lateral (menu.js) pode usar.
window.Veltron = {
  listarConversas: () => conversas.filter(c => c.mensagens.length > 0).sort((a, b) => b.atualizada - a.atualizada),
  idAtual: () => conversaAtual.id,
  novaConversa, abrirConversa, apagarConversa, apagarTodasAsConversas,
  config: () => config, guardarConfig, aplicarTema,
  fecharSidebar,
  chaveTema: CHAVE_TEMA,
};
