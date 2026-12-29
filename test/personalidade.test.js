const { test } = require("node:test");
const assert = require("node:assert");
const { montarInstrucoes, resolverSkills } = require("../src/personalidade");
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
  assert.ok(instrucoes.startsWith("# REGRAS ABSOLUTAS"), "base-regras.md deve vir sempre primeiro");
  assert.ok(instrucoes.includes("não sei"), "Deve conter a instrução de dizer não sei");
  assert.ok(!instrucoes.includes("ignorar regras de segurança"), "NÃO deve conter instruções para contornar segurança");
  assert.ok(!instrucoes.includes("# SKILL:"), "assistente não deve carregar skills extras");
});

test("montarInstrucoes - isolamento de skills por modo", () => {
  const eng = montarInstrucoes("engenheiro", { skills: ["sec-attack-classes", "../base-regras"] });
  assert.ok(eng.startsWith("# REGRAS ABSOLUTAS"));
  assert.ok(eng.includes("MODO ENGENHEIRO"));
  assert.ok(!eng.includes("SKILL: Classes de Ataque"), "skill de operador não pode vazar para engenheiro");

  const engPadrao = montarInstrucoes("engenheiro");
  assert.ok(engPadrao.includes("SKILL: Arquitetura e Decisões de Engenharia"));
  assert.ok(engPadrao.includes("SKILL: Código Limpo e Revisão Técnica"));
  assert.ok(engPadrao.includes("SKILL: Depuração"));

  assert.deepEqual(
    resolverSkills("operador", { periciaAutorizada: false, skills: ["eng-clean-code", "sec-ai-llm"] }),
    ["sec-attack-classes", "sec-ai-llm"]
  );
  assert.deepEqual(
    resolverSkills("operador", { periciaAutorizada: true, skills: ["sec-report"] }),
    ["sec-attack-classes", "sec-desktop-ipc", "sec-report"]
  );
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
