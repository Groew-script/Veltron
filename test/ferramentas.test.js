const test = require("node:test");
const assert = require("node:assert/strict");
const {
  executarFerramenta,
  listarFicheiros,
  lerFicheiro,
} = require("../src/ferramentas");

test("listarFicheiros lista ficheiros do projecto sem expor .env nem node_modules", () => {
  const lista = listarFicheiros(".");
  assert.ok(lista.includes("package.json"));
  assert.ok(lista.includes("src/"));
  assert.ok(!lista.includes(".env"));
  assert.ok(!lista.includes("node_modules/"));
  assert.ok(!lista.includes(".git/"));
});

test("lerFicheiro lê intervalo de linhas de um ficheiro válido", () => {
  const res = lerFicheiro("package.json", 1, 5);
  assert.equal(res.caminho, "package.json");
  assert.equal(res.intervalo, "1-5");
  assert.ok(res.conteudo.includes('"name"'));
});

test("bloqueia acesso fora da pasta do projecto", () => {
  const res = executarFerramenta("ler_ficheiro", { caminho: "../segredo.txt" });
  assert.ok(res.erro);
  assert.match(res.erro, /fora da pasta/i);
});

test("bloqueia leitura do ficheiro .env", () => {
  const res = executarFerramenta("ler_ficheiro", { caminho: ".env" });
  assert.ok(res.erro);
  assert.match(res.erro, /protegido/i);
});
