const { test } = require("node:test");
const assert = require("node:assert");
const { prepararHistorico } = require("../src/historico");

test("prepararHistorico - básico", () => {
  assert.deepStrictEqual(prepararHistorico(null), { historico: [] });
  assert.deepStrictEqual(prepararHistorico([]), { historico: [] });
});

test("prepararHistorico - validação", () => {
  assert.ok(prepararHistorico("não é lista").erro);
  assert.ok(prepararHistorico([{ papel: "invalido", texto: "oi" }]).erro);
  assert.ok(prepararHistorico([{ papel: "utilizador", texto: "" }]).erro);
});

test("prepararHistorico - corte e ordem", () => {
  const longo = Array(25).fill({ papel: "utilizador", texto: "oi" });
  const resultado = prepararHistorico(longo);
  assert.strictEqual(resultado.historico.length, 20);

  const comAssistenteNoInicio = [{ papel: "assistente", texto: "olá" }, { papel: "utilizador", texto: "oi" }];
  const resultado2 = prepararHistorico(comAssistenteNoInicio);
  assert.strictEqual(resultado2.historico.length, 1);
  assert.strictEqual(resultado2.historico[0].papel, "utilizador");
});
