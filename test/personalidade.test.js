const { test } = require("node:test");
const assert = require("node:assert");
const { montarInstrucoes } = require("../src/personalidade");
const app = require("../server");

// Helper para testes de servidor que precisam da porta dinâmica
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

test("montarInstrucoes - conteúdo básico", () => {
  const instrucoes = montarInstrucoes();
  assert.ok(instrucoes.includes("Veltron"), "Deve incluir o nome Veltron");
  assert.ok(instrucoes.includes("William"), "Deve incluir o nome do utilizador");
  assert.ok(instrucoes.includes("Jarvis"), "Deve incluir a inspiração");
});

test("montarInstrucoes - regras e proibições", () => {
  const instrucoes = montarInstrucoes();
  assert.ok(instrucoes.includes("não sei"), "Deve conter a instrução de dizer não sei");
  assert.ok(!instrucoes.includes("ignorar regras de segurança"), "NÃO deve conter instruções para contornar segurança");
});

test("GET /api/info devolve apenas o nome", async () => {
  const { url, fechar } = await abrirServidor();
  try {
    const resposta = await fetch(url + "/api/info");
    const dados = await resposta.json();
    assert.strictEqual(resposta.status, 200);
    assert.strictEqual(dados.nome, "Veltron");
    assert.ok(!dados.chave, "Não deve devolver a chave");
    assert.ok(!dados.instrucoes, "Não deve devolver as instruções");
  } finally {
    await fechar();
  }
});
