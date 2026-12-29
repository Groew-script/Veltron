// server.js
// O servidor serve a página e faz a ponte entre a página e a IA.
// A chave secreta fica AQUI, no servidor. A página nunca a vê.

require("dotenv").config(); // lê o ficheiro .env e carrega as variáveis

const fs = require("fs");
const path = require("path");
const express = require("express");
const { perguntar, perguntarEmStream, ErroDoAssistente } = require("./src/provider");
const { prepararHistorico } = require("./src/historico");
const { PERFIS_OPERADOR } = require("./src/modos");
const { obterCapacidades } = require("./src/capacidades");

const CAPACIDADES = obterCapacidades();

const sessoesOperador = new Map(); // sessaoId -> { escopo: string[], atualizada: number }

const app = express();
const PORTA = process.env.PORT || 3000;

// Tamanho máximo da pergunta (em letras). Protege a tua cota gratuita.
const MAXIMO_DE_LETRAS = 2000;

// Limite simples: cada visitante pode fazer até 20 perguntas por minuto.
const PEDIDOS_POR_MINUTO = 20;
const pedidosPorVisitante = new Map(); // guarda { contagem, inicio } de cada IP

function passouDoLimite(ip) {
  const agora = Date.now();
  const registo = pedidosPorVisitante.get(ip);

  // Primeira vez, ou já passou mais de 1 minuto: recomeça a contagem.
  if (!registo || agora - registo.inicio > 60000) {
    pedidosPorVisitante.set(ip, { contagem: 1, inicio: agora });
    return false;
  }

  registo.contagem += 1;
  return registo.contagem > PEDIDOS_POR_MINUTO;
}

// Limpa a lista de visitantes antigos de vez em quando, para não crescer sem fim.
setInterval(() => {
  const agora = Date.now();
  for (const [ip, registo] of pedidosPorVisitante) {
    if (agora - registo.inicio > 60000) pedidosPorVisitante.delete(ip);
  }
}, 60000).unref();

// Aceita pedidos com JSON, até 200 KB para suportar histórico.
app.use(express.json({ limit: "2mb" }));

// Serve os ficheiros da pasta "public" (index.html, style.css, app.js).
app.use(express.static(path.join(__dirname, "public")));

function validarPedidoDeChat(req, res) {
  if (passouDoLimite(req.ip)) {
    res
      .status(429)
      .json({ erro: "Muitas perguntas seguidas. Espera um minuto." });
    return null;
  }

  const mensagem = req.body?.mensagem;

  // Validamos sempre o que vem de fora: tem de ser texto e não pode estar vazio.
  if (typeof mensagem !== "string" || mensagem.trim() === "") {
    res.status(400).json({ erro: "Escreve uma mensagem primeiro." });
    return null;
  }
  if (mensagem.length > MAXIMO_DE_LETRAS) {
    res.status(400).json({
      erro: "A mensagem é muito grande (máximo " + MAXIMO_DE_LETRAS + " letras).",
    });
    return null;
  }

  const { historico, erro } = prepararHistorico(req.body?.historico);
  if (erro) {
    res.status(400).json({ erro });
    return null;
  }

  const anexos = typeof req.body?.anexos === "string" ? req.body.anexos.trim().slice(0, 150000) : "";
  const mensagemFinal = anexos ? `${anexos}\n\nPedido do utilizador:\n${mensagem.trim()}` : mensagem.trim();

  const modo =
    CAPACIDADES.modos.includes(req.body?.modo) ? req.body.modo : "assistente";
  const sessaoId =
    typeof req.body?.sessaoId === "string" && req.body.sessaoId.trim()
      ? req.body.sessaoId.trim().slice(0, 64)
      : req.ip;

  let escopo = [];
  if (CAPACIDADES.execucao) {
    escopo = sessoesOperador.get(sessaoId)?.escopo ?? [];
    if (Array.isArray(req.body?.escopo)) {
      escopo = req.body.escopo
        .filter((e) => typeof e === "string" && e.trim())
        .map((e) => e.trim().slice(0, 253))
        .slice(0, 50);
      if (sessoesOperador.size > 200) {
        const maisAntiga = sessoesOperador.keys().next().value;
        sessoesOperador.delete(maisAntiga);
      }
      sessoesOperador.set(sessaoId, { escopo, atualizada: Date.now() });
    }
  }

  const periciaAutorizada = CAPACIDADES.pericia && req.body?.periciaAutorizada === true;
  const confirmacaoLimpeza = CAPACIDADES.execucao && req.body?.confirmacaoLimpeza === true;
  const skills = Array.isArray(req.body?.skills)
    ? req.body.skills
        .filter((s) => typeof s === "string" && s.trim())
        .map((s) => s.trim().slice(0, 64))
        .slice(0, 10)
    : [];

  let raizLeitura = CAPACIDADES.leituraRaiz;
  let contextoProjeto = "";
  if (CAPACIDADES.desktop && typeof req.body?.projetoCaminho === "string") {
    const caminhoBruto = req.body.projetoCaminho.trim();
    if (caminhoBruto && path.isAbsolute(caminhoBruto)) {
      try {
        const resolvido = path.resolve(caminhoBruto);
        if (fs.existsSync(resolvido) && fs.statSync(resolvido).isDirectory()) {
          raizLeitura = resolvido;
          const nomeProjeto =
            typeof req.body?.projetoNome === "string" && req.body.projetoNome.trim()
              ? req.body.projetoNome.trim().slice(0, 64)
              : path.basename(resolvido);
          contextoProjeto = `[Contexto do projeto ativo: "${nomeProjeto}" (${resolvido}). Atua também como engenheiro de software sobre esta pasta usando listar_ficheiros e ler_ficheiro com caminhos relativos.]\n\n`;
        }
      } catch {
        // Caminho inacessível: mantém leituraRaiz padrão.
      }
    }
  }

  return {
    mensagem: contextoProjeto ? `${contextoProjeto}${mensagemFinal}` : mensagemFinal,
    historico,
    modo,
    skills,
    escopo,
    sessaoId,
    periciaAutorizada,
    confirmacaoLimpeza,
    raizLeitura,
  };
}

// Rota de healthcheck para monitorização em produção
app.get("/health", (req, res) => {
  res.json({ ok: true, uptime: Math.floor(process.uptime()) });
});

// Rota para obter informações públicas sobre a assistente
app.get("/api/info", (req, res) => {
  res.json({
    nome: "Veltron",
    desktop: CAPACIDADES.desktop,
    modos: CAPACIDADES.modos,
  });
});

// A página chama esta rota quando o utilizador envia uma mensagem.
app.post("/api/chat", async (req, res) => {
  const validado = validarPedidoDeChat(req, res);
  if (!validado) return;
  const { mensagem, historico, modo, skills, escopo, sessaoId, periciaAutorizada, confirmacaoLimpeza, raizLeitura } = validado;
  const contextoFerramenta = {
    modo,
    skills,
    escopo,
    perfisAtivos: modo === "operador" ? PERFIS_OPERADOR : [],
    sessaoId,
    periciaAutorizada,
    confirmacaoLimpeza,
    capacidades: CAPACIDADES,
    raizLeitura,
  };

  try {
    const resposta = await perguntar(mensagem, {
      historico,
      modo,
      skills,
      periciaAutorizada,
      capacidades: CAPACIDADES,
      contextoFerramenta,
    });
    res.json({ resposta });
  } catch (erro) {
    if (erro instanceof ErroDoAssistente) {
      return res.status(erro.status).json({ erro: erro.message });
    }
    // Erro que não esperávamos: mostramos no terminal, mas não ao utilizador.
    console.error("Erro inesperado:", erro);
    res.status(500).json({ erro: "Algo correu mal no servidor." });
  }
});

// Versão em streaming (SSE) para mostrar a resposta palavra a palavra.
app.post("/api/chat/stream", async (req, res) => {
  const validado = validarPedidoDeChat(req, res);
  if (!validado) return;
  const { mensagem, historico, modo, skills, escopo, sessaoId, periciaAutorizada, confirmacaoLimpeza, raizLeitura } = validado;
  const contextoFerramenta = {
    modo,
    skills,
    escopo,
    perfisAtivos: modo === "operador" ? PERFIS_OPERADOR : [],
    sessaoId,
    periciaAutorizada,
    confirmacaoLimpeza,
    capacidades: CAPACIDADES,
    raizLeitura,
  };

  res.setHeader("Content-Type", "text/event-stream; charset=utf-8");
  res.setHeader("Cache-Control", "no-cache");
  res.setHeader("Connection", "keep-alive");
  res.setHeader("X-Accel-Buffering", "no");
  res.flushHeaders?.();

  const controlador = new AbortController();
  const aoFechar = () => {
    if (!res.writableFinished) {
      controlador.abort();
    }
  };
  res.on("close", aoFechar);

  const enviarEvento = (dados) => {
    if (!res.writableEnded) {
      res.write("data: " + JSON.stringify(dados) + "\n\n");
    }
  };

  try {
    await perguntarEmStream(
      mensagem,
      (pedaco) => {
        enviarEvento({ pedaco });
      },
      {
        signal: controlador.signal,
        historico,
        modo,
        skills,
        periciaAutorizada,
        capacidades: CAPACIDADES,
        contextoFerramenta,
        aoExecutarFerramenta: (nome, args, resultado) => {
          enviarEvento({ ferramenta: { nome, args, resultado } });
        },
      }
    );
    enviarEvento({ fim: true });
  } catch (erro) {
    if (!controlador.signal.aborted) {
      const textoErro =
        erro instanceof ErroDoAssistente
          ? erro.message
          : "Algo correu mal no servidor.";
      if (!(erro instanceof ErroDoAssistente)) {
        console.error("Erro inesperado no stream:", erro);
      }
      enviarEvento({ erro: textoErro });
    }
  } finally {
    res.off("close", aoFechar);
    if (!res.writableEnded) {
      res.end();
    }
  }
});

// Execução explícita de limpeza de sistema após confirmação do utilizador na UI.
app.post("/api/sistema/limpar", async (req, res) => {
  if (passouDoLimite(req.ip)) {
    return res.status(429).json({ erro: "Muitos pedidos seguidos. Espera um minuto." });
  }
  if (!CAPACIDADES.execucao) {
    return res.status(403).json({ erro: "Funcionalidade disponível apenas na versão Desktop." });
  }
  const script = typeof req.body?.script === "string" ? req.body.script.trim() : "";
  const sessaoId =
    typeof req.body?.sessaoId === "string" && req.body.sessaoId.trim()
      ? req.body.sessaoId.trim().slice(0, 64)
      : req.ip;
  const periciaAutorizada = req.body?.periciaAutorizada === true;

  if (!periciaAutorizada) {
    return res.status(403).json({ erro: "Perícia / sistema local não autorizada na sessão." });
  }

  const { executarScriptSistema } = require("./src/executor");
  const resultado = await executarScriptSistema(
    script,
    { dryRun: false },
    {
      modo: "operador",
      periciaAutorizada: true,
      confirmacaoLimpeza: true,
      sessaoId,
    }
  );
  if (resultado.erro) {
    return res.status(400).json(resultado);
  }
  res.json(resultado);
});

app.get("/api/auditoria", (req, res) => {
  if (!CAPACIDADES.execucao) {
    return res.json({ registos: [] });
  }
  const { lerAuditoria } = require("./src/executor");
  res.json({ registos: lerAuditoria(100) });
});

app.get("/api/investigacao/:sessaoId", (req, res) => {
  if (!CAPACIDADES.execucao) {
    return res.status(403).json({ erro: "Funcionalidade disponível apenas na versão Desktop." });
  }
  const { lerInvestigacao } = require("./src/executor");
  const estado = lerInvestigacao(req.params.sessaoId);
  if (!estado) {
    return res.status(404).json({ erro: "Investigação não encontrada." });
  }
  res.json(estado);
});

// Se o JSON vier quebrado ou grande demais, respondemos com uma mensagem simples.
app.use((erro, req, res, next) => {
  if (res.headersSent) {
    return next(erro);
  }
  if (erro.type === "entity.too.large") {
    return res.status(413).json({ erro: "A conversa é grande demais. Começa uma nova." });
  }
  if (erro instanceof SyntaxError) {
    return res.status(400).json({ erro: "Pedido inválido." });
  }
  console.error("Erro inesperado:", erro);
  res.status(500).json({ erro: "Algo correu mal no servidor." });
});

// Só abre o servidor quando corres "node server.js" (e não nos testes).
if (require.main === module) {
  // "127.0.0.1" significa: só este computador consegue aceder.
  const servidor = app.listen(PORTA, "127.0.0.1", () => {
    console.log("Assistente a funcionar em http://localhost:" + PORTA);
    if (!process.env.GEMINI_API_KEY) {
      console.warn("ATENCAO: falta o GEMINI_API_KEY no ficheiro .env");
    }
  });

  servidor.on("error", (erro) => {
    if (erro.code === "EADDRINUSE") {
      console.error(
        `A porta ${PORTA} já está em uso. Fecha o outro servidor que está a correr (ou muda PORT no .env).`
      );
      process.exit(1);
    }
    throw erro;
  });
}

module.exports = app;
