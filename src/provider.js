// provider.js
// Este é o ÚNICO ficheiro que fala com a IA.
// Se um dia quiseres trocar o Gemini por outra IA (Groq, Ollama...),
// mudas só este ficheiro. O resto do projecto continua igual.

const { montarInstrucoes } = require("./personalidade");
const { executarFerramenta } = require("./ferramentas");
const { formatarMemoriaParaPrompt } = require("./memoria");
const { obterModo } = require("./modos");

// Instruções que dizem à IA como ela deve se comportar.
const INSTRUCOES_DO_SISTEMA = montarInstrucoes();

// Um erro nosso, com uma mensagem que podemos mostrar ao utilizador.
// O "status" é o código HTTP que o servidor vai devolver.
class ErroDoAssistente extends Error {
  constructor(mensagem, status = 500) {
    super(mensagem);
    this.name = "ErroDoAssistente";
    this.status = status;
  }
}

// Transforma o erro técnico da API numa mensagem que uma pessoa entende.
function traduzirErroDaApi(statusHttp, corpo) {
  const detalhe = corpo?.error?.message || "";

  if (statusHttp === 400 && /api key/i.test(detalhe)) {
    return new ErroDoAssistente(
      "A chave da API é inválida. Confirma o GEMINI_API_KEY no ficheiro .env.",
      500
    );
  }
  if (statusHttp === 401 || statusHttp === 403) {
    return new ErroDoAssistente(
      "A chave da API não tem permissão. Confirma a chave no ficheiro .env.",
      500
    );
  }
  if (statusHttp === 404) {
    return new ErroDoAssistente(
      "O modelo não foi encontrado. Confirma o nome em GEMINI_MODEL no ficheiro .env.",
      500
    );
  }
  if (statusHttp === 429) {
    return new ErroDoAssistente(
      "Chegaste ao limite gratuito por agora. Espera um pouco e tenta de novo.",
      429
    );
  }
  if (statusHttp === 503) {
    return new ErroDoAssistente(
      "A IA está temporariamente indisponível. Tenta de novo daqui a pouco.",
      503
    );
  }
  return new ErroDoAssistente(
    "A IA devolveu um erro (" + statusHttp + "). Tenta de novo daqui a pouco.",
    502
  );
}

// Se o modelo principal estiver sobrecarregado (503), cheio (429) ou não existir (404),
// o Veltron tenta estes, por ordem. Assim não ficas parado por causa de um modelo só.
const MODELOS_DE_RESERVA = ["gemini-3.1-flash-lite", "gemini-2.5-flash-lite"];

function listaDeModelos(opcoes) {
  const bruto = opcoes.modelo ?? process.env.GEMINI_MODEL;
  const principal =
    (typeof bruto === "string" ? bruto.trim() : "") || "gemini-3.5-flash-lite";
  // Se alguém forçou um modelo por "opcoes" (nos testes), usamos só esse.
  if (opcoes.modelo) return [principal];
  return [...new Set([principal, ...MODELOS_DE_RESERVA])];
}

// Corre a função "executar" com cada modelo até um funcionar.
async function comModelosDeReserva(opcoes, executar) {
  const modelos = listaDeModelos(opcoes);
  let ultimoErro;
  for (const modelo of modelos) {
    try {
      return await executar({ ...opcoes, modelo });
    } catch (erro) {
      ultimoErro = erro;
      const podeTrocar =
        erro instanceof ErroDoAssistente &&
        [404, 429, 503].includes(erro.status) &&
        !erro.jaEnviouTexto &&
        !opcoes.signal?.aborted;
      if (!podeTrocar) throw erro;
      console.warn("Modelo " + modelo + " falhou (" + erro.status + "). A tentar o seguinte...");
    }
  }
  throw ultimoErro;
}

function esperar(milliseconds) {
  return new Promise((resolver) => setTimeout(resolver, milliseconds));
}

function extrairTextoDasPartes(dados) {
  const partes = dados?.candidates?.[0]?.content?.parts ?? [];
  return partes
    .filter((parte) => !parte.thought)
    .map((parte) => parte.text ?? "")
    .join("");
}

const MOTIVOS_BLOQUEIO = new Set([
  "SAFETY",
  "PROHIBITED_CONTENT",
  "BLOCKLIST",
  "SPII",
]);

function verificarBloqueio(dados) {
  const motivoPrompt = dados?.promptFeedback?.blockReason;
  const motivoResposta = dados?.candidates?.[0]?.finishReason;

  if (motivoPrompt || MOTIVOS_BLOQUEIO.has(motivoResposta)) {
    throw new ErroDoAssistente(
      "A IA não aceitou esta pergunta. Tenta escrever de outra forma.",
      422
    );
  }
}

function criarSinalComTimeout(timeoutMs, sinalExterno) {
  const sinalTimeout = AbortSignal.timeout(timeoutMs);
  if (!sinalExterno) return sinalTimeout;
  if (typeof AbortSignal.any === "function") {
    return AbortSignal.any([sinalExterno, sinalTimeout]);
  }
  const controlador = new AbortController();
  const abortar = () => controlador.abort(sinalExterno.reason ?? sinalTimeout.reason);
  if (sinalExterno.aborted) {
    controlador.abort(sinalExterno.reason);
  } else {
    sinalExterno.addEventListener("abort", abortar, { once: true });
    sinalTimeout.addEventListener("abort", abortar, { once: true });
  }
  return controlador.signal;
}

// Converte o histórico para o formato que o Gemini espera.
function montarConteudo(historico, textoNovo) {
  const conteudos = historico.map((m) => ({
    role: m.papel === "utilizador" ? "user" : "model",
    parts: [{ text: m.texto }],
  }));
  conteudos.push({ role: "user", parts: [{ text: textoNovo }] });
  return conteudos;
}

function prepararPedidoGemini(texto, opcoes = {}, stream = false) {
  const chaveBruta = opcoes.chave ?? process.env.GEMINI_API_KEY;
  const chave = typeof chaveBruta === "string" ? chaveBruta.trim() : "";
  const modeloBruto = opcoes.modelo ?? process.env.GEMINI_MODEL;
  const modelo =
    (typeof modeloBruto === "string" ? modeloBruto.trim() : "") ||
    "gemini-3.5-flash-lite";
  const buscar = opcoes.fetch ?? fetch;

  if (
    !chave ||
    chave === "cola_aqui_a_tua_chave" ||
    chave === "......"
  ) {
    throw new ErroDoAssistente(
      "Falta a chave da API. Preenche o GEMINI_API_KEY no ficheiro .env.",
      500
    );
  }

  const sufixo = stream ? ":streamGenerateContent?alt=sse" : ":generateContent";
  const url =
    "https://generativelanguage.googleapis.com/v1beta/models/" +
    encodeURIComponent(modelo) +
    sufixo;

  const configModo = obterModo(opcoes.modo, {
    periciaAutorizada: opcoes.periciaAutorizada === true,
    capacidades: opcoes.capacidades,
    skills: opcoes.skills,
  });
  const instrucoesBase = opcoes.instrucoes ?? configModo.instrucoes ?? INSTRUCOES_DO_SISTEMA;
  const ctx = opcoes.contextoFerramenta;
  let blocoSessao = "";
  if (ctx) {
    const escopoTxt =
      Array.isArray(ctx.escopo) && ctx.escopo.length > 0
        ? ctx.escopo.join(", ")
        : "(nenhum alvo externo definido)";
    const skillsTxt =
      Array.isArray(configModo.skillsAtivas) && configModo.skillsAtivas.length > 0
        ? configModo.skillsAtivas.join(", ")
        : "(nenhuma)";
    blocoSessao =
      `\n\n[ESTADO DA SESSÃO INFORMADO PELO SERVIDOR]\n` +
      `- modo: ${ctx.modo}\n` +
      `- skills_ativas: ${skillsTxt}\n` +
      `- escopo_autorizado: ${escopoTxt}\n` +
      `- pericia_local_autorizada: ${ctx.periciaAutorizada === true ? "SIM (ferramentas diagnosticar_sistema e limpar_sistema estão ativas e disponíveis para usar)" : "NÃO"}\n` +
      `- confirmacao_limpeza: ${ctx.confirmacaoLimpeza === true ? "SIM" : "NÃO"}\n`;
  }

  const instrucoesCompletas = opcoes.instrucoes
    ? instrucoesBase
    : instrucoesBase + blocoSessao + formatarMemoriaParaPrompt();

  const corpo = {
    systemInstruction: { parts: [{ text: instrucoesCompletas }] },
    contents: montarConteudo(opcoes.historico ?? [], texto),
  };

  if (opcoes.usarFerramentas !== false) {
    corpo.tools = [{ functionDeclarations: configModo.tools }];
  }

  const initBase = {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-goog-api-key": chave,
    },
    body: JSON.stringify(corpo),
  };

  return { url, initBase, buscar, corpo, maxPassos: configModo.maxPassos };
}

async function executarPedidoComTentativas(url, initBase, buscar, opcoes = {}) {
  const tentativas = opcoes.tentativas ?? 3;
  const esperarEntreTentativas = opcoes.esperar ?? esperar;
  const timeoutMs = opcoes.timeoutMs ?? 30000;

  for (let tentativa = 1; tentativa <= tentativas; tentativa++) {
    if (opcoes.signal?.aborted) {
      throw new ErroDoAssistente("Pedido cancelado.", 499);
    }

    const init = {
      ...initBase,
      // Cria um sinal novo por tentativa para um timeout anterior não abortar as seguintes.
      signal: criarSinalComTimeout(timeoutMs, opcoes.signal),
    };

    let resposta;
    try {
      resposta = await buscar(url, init);
    } catch (erro) {
      if (opcoes.signal?.aborted) {
        throw new ErroDoAssistente("Pedido cancelado.", 499);
      }
      // Chegamos aqui quando não há internet ou o tempo acabou.
      if (tentativa < tentativas) {
        await esperarEntreTentativas(500 * tentativa);
        continue;
      }
      throw new ErroDoAssistente(
        "Não consegui falar com a IA. Verifica a tua internet e tenta de novo.",
        503
      );
    }

    if (resposta.ok) return resposta;

    const dadosTemporarios = await resposta.json().catch(() => ({}));
    const podeRepetir =
      resposta.status === 500 ||
      resposta.status === 502 ||
      resposta.status === 503 ||
      resposta.status === 504;

    if (podeRepetir && tentativa < tentativas) {
      await esperarEntreTentativas(500 * tentativa);
      continue;
    }

    throw traduzirErroDaApi(resposta.status, dadosTemporarios);
  }
}

// Envia a pergunta ao Gemini e devolve o texto da resposta.
// "opcoes" serve para os testes poderem trocar a chave e o "fetch".
async function perguntar(texto, opcoesOriginais = {}) {
  return comModelosDeReserva(opcoesOriginais, (opcoes) => perguntarUmModelo(texto, opcoes));
}

async function perguntarUmModelo(texto, opcoes) {
  const { url, initBase, buscar, corpo, maxPassos } = prepararPedidoGemini(texto, opcoes, false);

  for (let passo = 0; passo < maxPassos; passo++) {
    const initAtual =
      passo === 0 ? initBase : { ...initBase, body: JSON.stringify(corpo) };
    const resposta = await executarPedidoComTentativas(url, initAtual, buscar, opcoes);

    // Lemos o corpo como JSON. Se não for JSON, ficamos com um objecto vazio.
    const dados = await resposta.json().catch(() => ({}));

    if (!resposta.ok) {
      throw traduzirErroDaApi(resposta.status, dados);
    }

    // A IA pode recusar a pergunta por regras de segurança.
    verificarBloqueio(dados);

    const partes = dados?.candidates?.[0]?.content?.parts ?? [];
    const chamadas = partes.filter((p) => p.functionCall);

    if (chamadas.length > 0 && opcoes.usarFerramentas !== false) {
      corpo.contents.push(dados.candidates[0].content);
      const respostas = await Promise.all(
        chamadas.map(async (p) => ({
          functionResponse: {
            name: p.functionCall.name,
            response: await executarFerramenta(
              p.functionCall.name,
              p.functionCall.args,
              opcoes.contextoFerramenta
            ),
          },
        }))
      );
      corpo.contents.push({ role: "user", parts: respostas });
      continue;
    }

    const textoDaResposta = extrairTextoDasPartes(dados).trim();

    if (!textoDaResposta) {
      throw new ErroDoAssistente(
        "A IA não devolveu nenhuma resposta. Tenta de novo.",
        502
      );
    }

    return textoDaResposta;
  }

  throw new ErroDoAssistente(
    "A IA atingiu o limite de leituras seguidas. Tenta reformular a pergunta.",
    502
  );
}

// Envia a pergunta em streaming (SSE) e chama aoReceberPedaco à medida que o texto chega.
async function perguntarEmStream(texto, aoReceberPedaco, opcoesOriginais = {}) {
  // Se já mostrámos texto ao utilizador, não podemos trocar de modelo a meio da frase.
  let jaEnviouTexto = false;
  const aoReceber = (pedaco) => {
    jaEnviouTexto = true;
    aoReceberPedaco(pedaco);
  };
  return comModelosDeReserva(opcoesOriginais, async (opcoes) => {
    try {
      return await perguntarEmStreamUmModelo(texto, aoReceber, opcoes);
    } catch (erro) {
      if (erro instanceof ErroDoAssistente && jaEnviouTexto) erro.jaEnviouTexto = true;
      throw erro;
    }
  });
}

async function perguntarEmStreamUmModelo(texto, aoReceberPedaco, opcoes) {
  const { url, initBase, buscar, corpo, maxPassos } = prepararPedidoGemini(texto, opcoes, true);
  let textoCompleto = "";

  for (let passo = 0; passo < maxPassos; passo++) {
    const init = { ...initBase, body: JSON.stringify(corpo) };
    const resposta = await executarPedidoComTentativas(url, init, buscar, opcoes);

    if (!resposta.body) {
      throw new ErroDoAssistente(
        "A IA não devolveu nenhuma resposta. Tenta de novo.",
        502
      );
    }

    const leitor = resposta.body.getReader();
    const descodificador = new TextDecoder();
    let buffer = "";
    const chamadas = [];
    const partesModelo = [];

    const processarLinha = (linha) => {
      const limpa = linha.trim();
      if (!limpa.startsWith("data:")) return;
      const jsonTexto = limpa.slice(5).trim();
      if (!jsonTexto || jsonTexto === "[DONE]") return;

      let dados;
      try {
        dados = JSON.parse(jsonTexto);
      } catch {
        return;
      }

      if (dados.error) {
        throw traduzirErroDaApi(dados.error.code || 502, dados);
      }

      verificarBloqueio(dados);

      const partes = dados?.candidates?.[0]?.content?.parts ?? [];
      for (const p of partes) {
        if (p.functionCall) {
          chamadas.push(p);
          partesModelo.push(p);
        }
      }

      const pedaco = extrairTextoDasPartes(dados);
      if (pedaco) {
        textoCompleto += pedaco;
        aoReceberPedaco(pedaco);
      }
    };

    try {
      while (true) {
        const { done, value } = await leitor.read();
        if (done) break;
        buffer += descodificador.decode(value, { stream: true });
        const linhas = buffer.split(/\r?\n/);
        buffer = linhas.pop() ?? "";
        for (const linha of linhas) {
          processarLinha(linha);
        }
      }
    } finally {
      leitor.releaseLock?.();
    }

    if (buffer) {
      processarLinha(buffer);
    }

    if (chamadas.length > 0 && opcoes.usarFerramentas !== false) {
      corpo.contents.push({ role: "model", parts: partesModelo });
      const respostas = await Promise.all(
        chamadas.map(async (p) => {
          const resultado = await executarFerramenta(
            p.functionCall.name,
            p.functionCall.args,
            opcoes.contextoFerramenta
          );
          opcoes.aoExecutarFerramenta?.(p.functionCall.name, p.functionCall.args, resultado);
          return {
            functionResponse: {
              name: p.functionCall.name,
              response: resultado,
            },
          };
        })
      );
      corpo.contents.push({ role: "user", parts: respostas });
      continue;
    }

    if (!textoCompleto.trim()) {
      throw new ErroDoAssistente(
        "A IA não devolveu nenhuma resposta. Tenta de novo.",
        502
      );
    }

    return textoCompleto.trim();
  }

  throw new ErroDoAssistente(
    "A IA atingiu o limite de leituras seguidas. Tenta reformular a pergunta.",
    502
  );
}

module.exports = { perguntar, perguntarEmStream, ErroDoAssistente };
