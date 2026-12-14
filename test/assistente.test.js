// Testes automáticos. Correm com: npm test
// Eles NÃO usam a internet nem a tua chave: simulam as respostas do Gemini.

const test = require("node:test");
const assert = require("node:assert");

const { perguntar, perguntarEmStream, ErroDoAssistente } = require("../src/provider");
const app = require("../server");

// Cria uma resposta falsa, parecida com a do Gemini.
function respostaFalsa(status, corpo) {
  return Promise.resolve({
    ok: status >= 200 && status < 300,
    status,
    json: async () => corpo,
  });
}

function respostaStreamFalsa(eventosSse) {
  const codificador = new TextEncoder();
  const corpo = new ReadableStream({
    start(controlador) {
      for (const evento of eventosSse) {
        controlador.enqueue(codificador.encode("data: " + JSON.stringify(evento) + "\n\n"));
      }
      controlador.close();
    },
  });
  return Promise.resolve({
    ok: true,
    status: 200,
    body: corpo,
  });
}

// ---------- Testes do provider.js ----------

test("devolve o texto quando o Gemini responde bem", async () => {
  const fetchFalso = () =>
    respostaFalsa(200, {
      candidates: [{ content: { parts: [{ text: "Olá, " }, { text: "mundo!" }] } }],
    });

  const texto = await perguntar("oi", { chave: "chave-de-teste", fetch: fetchFalso });
  assert.strictEqual(texto, "Olá, mundo!");
});

test("envia a chave no cabeçalho e não no endereço", async () => {
  let urlUsada = "";
  let cabecalhos = {};
  const fetchFalso = (url, pedido) => {
    urlUsada = url;
    cabecalhos = pedido.headers;
    return respostaFalsa(200, {
      candidates: [{ content: { parts: [{ text: "ok" }] } }],
    });
  };

  await perguntar("oi", { chave: "segredo123", fetch: fetchFalso });
  assert.ok(!urlUsada.includes("segredo123"), "a chave não pode estar na URL");
  assert.strictEqual(cabecalhos["x-goog-api-key"], "segredo123");
});

test("avisa quando falta a chave", async () => {
  await assert.rejects(
    () => perguntar("oi", { chave: "", fetch: () => {} }),
    (erro) => erro instanceof ErroDoAssistente && /chave/i.test(erro.message)
  );
});

test("avisa quando o limite gratuito acaba (erro 429)", async () => {
  const fetchFalso = () => respostaFalsa(429, { error: { message: "quota" } });
  await assert.rejects(
    () => perguntar("oi", { chave: "x", fetch: fetchFalso }),
    (erro) => erro.status === 429 && /limite/i.test(erro.message)
  );
});

test("avisa quando o modelo não existe (erro 404)", async () => {
  const fetchFalso = () => respostaFalsa(404, { error: { message: "not found" } });
  await assert.rejects(
    () => perguntar("oi", { chave: "x", fetch: fetchFalso }),
    (erro) => /GEMINI_MODEL/.test(erro.message)
  );
});

test("avisa quando a chave é inválida (erro 400 com API key)", async () => {
  const fetchFalso = () =>
    respostaFalsa(400, { error: { message: "API key not valid." } });
  await assert.rejects(
    () => perguntar("oi", { chave: "x", fetch: fetchFalso }),
    (erro) => /chave da API é inválida/i.test(erro.message)
  );
});

test("avisa quando a pergunta é bloqueada", async () => {
  const fetchFalso = () =>
    respostaFalsa(200, { promptFeedback: { blockReason: "SAFETY" } });
  await assert.rejects(
    () => perguntar("oi", { chave: "x", fetch: fetchFalso }),
    (erro) => erro.status === 422
  );
});

test("avisa quando não há internet", async () => {
  const fetchFalso = () => Promise.reject(new Error("sem rede"));
  await assert.rejects(
    () => perguntar("oi", { chave: "x", fetch: fetchFalso }),
    (erro) => erro.status === 503
  );
});

test("repete uma resposta temporária 503 da IA", async () => {
  let chamadas = 0;
  const fetchFalso = () => {
    chamadas++;
    if (chamadas < 3) {
      return respostaFalsa(503, { error: { message: "overloaded" } });
    }
    return respostaFalsa(200, {
      candidates: [{ content: { parts: [{ text: "Resposta após nova tentativa" }] } }],
    });
  };

  const texto = await perguntar("oi", {
    chave: "x",
    fetch: fetchFalso,
    esperar: () => Promise.resolve(),
  });
  assert.strictEqual(chamadas, 3);
  assert.strictEqual(texto, "Resposta após nova tentativa");
});

test("ignora partes de pensamento interno (thought: true)", async () => {
  const fetchFalso = () =>
    respostaFalsa(200, {
      candidates: [
        {
          content: {
            parts: [
              { text: "pensamento secreto", thought: true },
              { text: "Resposta final" },
            ],
          },
        },
      ],
    });

  const texto = await perguntar("oi", { chave: "x", fetch: fetchFalso });
  assert.strictEqual(texto, "Resposta final");
});

test("avisa quando a resposta é bloqueada por finishReason SAFETY", async () => {
  const fetchFalso = () =>
    respostaFalsa(200, {
      candidates: [{ finishReason: "SAFETY" }],
    });

  await assert.rejects(
    () => perguntar("oi", { chave: "x", fetch: fetchFalso }),
    (erro) => erro instanceof ErroDoAssistente && erro.status === 422
  );
});

test("usa modelo padrão quando modelo vem vazio", async () => {
  let urlUsada = "";
  const fetchFalso = (url) => {
    urlUsada = url;
    return respostaFalsa(200, {
      candidates: [{ content: { parts: [{ text: "ok" }] } }],
    });
  };

  await perguntar("oi", { chave: "x", modelo: "   ", fetch: fetchFalso });
  assert.ok(urlUsada.includes("gemini-3.5-flash-lite"));
});

test("cria um AbortSignal novo em cada tentativa", async () => {
  const sinais = [];
  const fetchFalso = (_url, pedido) => {
    sinais.push(pedido.signal);
    if (sinais.length === 1) {
      return Promise.reject(new Error("timeout simulado"));
    }
    return respostaFalsa(200, {
      candidates: [{ content: { parts: [{ text: "ok" }] } }],
    });
  };

  const texto = await perguntar("oi", {
    chave: "x",
    fetch: fetchFalso,
    esperar: () => Promise.resolve(),
  });
  assert.strictEqual(texto, "ok");
  assert.strictEqual(sinais.length, 2);
  assert.notStrictEqual(sinais[0], sinais[1]);
});

test("perguntarEmStream devolve pedaços e trata erro SSE", async () => {
  const fetchStreamOk = () =>
    respostaStreamFalsa([
      { candidates: [{ content: { parts: [{ text: "Olá" }] } }] },
      { candidates: [{ content: { parts: [{ text: " mundo" }] } }] },
    ]);

  const pedacos = [];
  const completo = await perguntarEmStream(
    "oi",
    (p) => pedacos.push(p),
    { chave: "x", fetch: fetchStreamOk }
  );
  assert.deepStrictEqual(pedacos, ["Olá", " mundo"]);
  assert.strictEqual(completo, "Olá mundo");

  const fetchStreamErro = () =>
    respostaStreamFalsa([{ error: { code: 429, message: "quota" } }]);

  await assert.rejects(
    () => perguntarEmStream("oi", () => {}, { chave: "x", fetch: fetchStreamErro }),
    (erro) => erro instanceof ErroDoAssistente && erro.status === 429
  );
});

// ---------- Testes do servidor ----------

// Abre o servidor numa porta livre e devolve uma função para fechar.
function abrirServidor() {
  return new Promise((resolver) => {
    const servidor = app.listen(0, "127.0.0.1", () => {
      resolver({
        url: "http://127.0.0.1:" + servidor.address().port,
        fechar: () => new Promise((ok) => servidor.close(ok)),
      });
    });
  });
}

async function enviarAoServidor(url, corpo) {
  return fetch(url + "/api/chat", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(corpo),
  });
}

test("servidor: rejeita mensagem vazia", async () => {
  const { url, fechar } = await abrirServidor();
  try {
    const resposta = await enviarAoServidor(url, { mensagem: "   " });
    assert.strictEqual(resposta.status, 400);
  } finally {
    await fechar();
  }
});

test("servidor: rejeita mensagem que não é texto", async () => {
  const { url, fechar } = await abrirServidor();
  try {
    const resposta = await enviarAoServidor(url, { mensagem: 123 });
    assert.strictEqual(resposta.status, 400);
  } finally {
    await fechar();
  }
});

test("servidor: rejeita mensagem grande demais", async () => {
  const { url, fechar } = await abrirServidor();
  try {
    const resposta = await enviarAoServidor(url, { mensagem: "a".repeat(2001) });
    assert.strictEqual(resposta.status, 400);
  } finally {
    await fechar();
  }
});

test("servidor: devolve a resposta da IA (com Gemini simulado)", async () => {
  const fetchOriginal = globalThis.fetch;
  process.env.GEMINI_API_KEY = "chave-de-teste";

  // Só simulamos as chamadas ao Google; as chamadas ao nosso servidor passam normalmente.
  globalThis.fetch = (url, pedido) => {
    if (String(url).includes("googleapis.com")) {
      return respostaFalsa(200, {
        candidates: [{ content: { parts: [{ text: "Resposta simulada" }] } }],
      });
    }
    return fetchOriginal(url, pedido);
  };

  const { url, fechar } = await abrirServidor();
  try {
    const resposta = await enviarAoServidor(url, { mensagem: "olá" });
    const dados = await resposta.json();
    assert.strictEqual(resposta.status, 200);
    assert.strictEqual(dados.resposta, "Resposta simulada");
  } finally {
    globalThis.fetch = fetchOriginal;
    await fechar();
  }
});

test("servidor: envia resposta em stream SSE (com Gemini simulado)", async () => {
  const fetchOriginal = globalThis.fetch;
  process.env.GEMINI_API_KEY = "chave-de-teste";

  globalThis.fetch = (url, pedido) => {
    if (String(url).includes("googleapis.com")) {
      return respostaStreamFalsa([
        { candidates: [{ content: { parts: [{ text: "Parte 1 " }] } }] },
        { candidates: [{ content: { parts: [{ text: "Parte 2" }] } }] },
      ]);
    }
    return fetchOriginal(url, pedido);
  };

  const { url, fechar } = await abrirServidor();
  try {
    const resposta = await fetch(url + "/api/chat/stream", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ mensagem: "olá" }),
    });
    const textoSse = await resposta.text();
    assert.strictEqual(resposta.status, 200);
    assert.ok(textoSse.includes('"pedaco":"Parte 1 "'));
    assert.ok(textoSse.includes('"pedaco":"Parte 2"'));
    assert.ok(textoSse.includes('"fim":true'));
  } finally {
    globalThis.fetch = fetchOriginal;
    await fechar();
  }
});

test("servidor: serve a página inicial", async () => {
  const { url, fechar } = await abrirServidor();
  try {
    const resposta = await fetch(url + "/");
    const html = await resposta.text();
    assert.strictEqual(resposta.status, 200);
    assert.ok(html.includes("Veltron"), "A página deve conter o nome Veltron");
  } finally {
    await fechar();
  }
});
