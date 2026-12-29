const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("path");
const { obterCapacidades } = require("../src/capacidades");
const { obterModo } = require("../src/modos");
const { executarFerramenta } = require("../src/ferramentas");

test("capacidades: web restringe modos, leitura em estudo/ e bloqueia execução", () => {
  const web = obterCapacidades(false);
  assert.equal(web.desktop, false);
  assert.deepEqual(web.modos, ["assistente", "engenheiro"]);
  assert.equal(web.execucao, false);
  assert.equal(web.pericia, false);
  assert.equal(web.leituraRaiz, path.join(process.cwd(), "estudo"));

  const modo = obterModo("operador", { capacidades: web, periciaAutorizada: true });
  assert.equal(modo.nome, "assistente");
  assert.ok(!modo.tools.some((t) => t.name === "executar_comando"));
  assert.ok(!modo.tools.some((t) => t.name === "diagnosticar_sistema"));

  const modoEng = obterModo("engenheiro", { capacidades: web, skills: ["sec-ai-llm"] });
  assert.equal(modoEng.nome, "engenheiro");
  assert.deepEqual(modoEng.skillsAtivas, []);
  assert.ok(!modoEng.tools.some((t) => t.name === "executar_comando"));
  assert.ok(!modoEng.tools.some((t) => t.name === "diagnosticar_sistema"));
});

test("capacidades: desktop libera operador e execução", () => {
  const desktop = obterCapacidades(true);
  assert.equal(desktop.desktop, true);
  assert.deepEqual(desktop.modos, ["assistente", "engenheiro", "operador"]);
  assert.equal(desktop.execucao, true);
  assert.equal(desktop.pericia, true);

  const modo = obterModo("operador", {
    capacidades: desktop,
    periciaAutorizada: true,
    skills: ["sec-ai-llm", "sec-report"],
  });
  assert.equal(modo.nome, "operador");
  assert.ok(modo.tools.some((t) => t.name === "executar_comando"));
  assert.ok(modo.tools.some((t) => t.name === "diagnosticar_sistema"));
  assert.deepEqual(modo.skillsAtivas, [
    "sec-attack-classes",
    "sec-ai-llm",
    "sec-desktop-ipc",
    "sec-report",
  ]);
});

test("capacidades: leitura web lê apenas estudo/ e bloqueia execução", async () => {
  const web = obterCapacidades(false);
  const lista = await executarFerramenta("listar_ficheiros", {}, { capacidades: web });
  assert.ok(Array.isArray(lista.resultado));
  assert.ok(lista.resultado.includes("README.md"));
  assert.ok(!lista.resultado.includes("server.js"));

  const fora = await executarFerramenta(
    "ler_ficheiro",
    { caminho: "../server.js" },
    { capacidades: web }
  );
  assert.match(fora.erro, /Acesso negado/i);

  const exec = await executarFerramenta(
    "executar_comando",
    { binario: "whois", args: ["exemplo.com"] },
    { capacidades: web }
  );
  assert.match(exec.erro, /Desktop/i);
});

test("capacidades: processo web não carrega executor.js ao iniciar server.js", () => {
  const caminhoServer = require.resolve("../server");
  const caminhoExecutor = require.resolve("../src/executor");
  delete require.cache[caminhoServer];
  delete require.cache[caminhoExecutor];

  require("../server");
  assert.equal(require.cache[caminhoExecutor], undefined);
});
