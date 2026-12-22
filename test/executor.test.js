const test = require("node:test");
const assert = require("node:assert/strict");
const {
  PERFIS,
  SCRIPTS_SISTEMA,
  validarArgs,
  validarAlvo,
  ehIpPrivadoOuLocal,
  executarComando,
  lerUrl,
  registrarEvidencia,
  executarScriptSistema,
} = require("../src/executor");
const { obterModo } = require("../src/modos");

test("executor: validarArgs rejeita metacaracteres de shell", () => {
  assert.equal(validarArgs(["-sV", "10.0.0.5"]).ok, true);
  assert.equal(validarArgs(["10.0.0.5;whoami"]).ok, false);
  assert.equal(validarArgs(["10.0.0.5 | cat"]).ok, false);
  assert.equal(validarArgs(["$(id)"]).ok, false);
  assert.equal(validarArgs(["a\nb"]).ok, false);
  assert.equal(validarArgs("nao-e-lista").ok, false);
});

test("executor: validarAlvo aceita escopo autorizado e bloqueia fora do escopo", () => {
  const escopo = ["exemplo.com", "10.0.0.5"];
  assert.equal(validarAlvo("exemplo.com", escopo).ok, true);
  assert.equal(validarAlvo("api.exemplo.com", escopo).ok, true);
  assert.equal(validarAlvo("https://api.exemplo.com/login", escopo).ok, true);
  assert.equal(validarAlvo("10.0.0.5", escopo).ok, true);

  assert.equal(validarAlvo("outro.com", escopo).ok, false);
  assert.equal(validarAlvo("10.0.0.6", escopo).ok, false);
  assert.equal(validarAlvo("exemplo.com", []).ok, false);
});

test("executor: ehIpPrivadoOuLocal identifica endereços internos", () => {
  assert.equal(ehIpPrivadoOuLocal("127.0.0.1"), true);
  assert.equal(ehIpPrivadoOuLocal("169.254.169.254"), true);
  assert.equal(ehIpPrivadoOuLocal("192.168.1.1"), true);
  assert.equal(ehIpPrivadoOuLocal("10.0.0.5"), true);
  assert.equal(ehIpPrivadoOuLocal("localhost"), true);
  assert.equal(ehIpPrivadoOuLocal("8.8.8.8"), false);
});

test("executor: python3 não está na allowlist e comandos fora do modo operador são bloqueados", async () => {
  assert.ok(!PERFIS.osint.includes("python3"));

  const resModo = await executarComando("whois", ["exemplo.com"], {
    modo: "assistente",
    perfisAtivos: ["osint"],
    escopo: ["exemplo.com"],
  });
  assert.match(resModo.erro, /Modo Operador/i);

  const resAllow = await executarComando("python3", ["-c", "print(1)"], {
    modo: "operador",
    perfisAtivos: ["osint"],
    escopo: ["exemplo.com"],
  });
  assert.match(resAllow.erro, /allowlist/i);

  const resEscopo = await executarComando("whois", ["fora.com"], {
    modo: "operador",
    perfisAtivos: ["osint"],
    escopo: ["exemplo.com"],
  });
  assert.match(resEscopo.erro, /fora do escopo/i);
});

test("executor: lerUrl bloqueia fora do escopo", async () => {
  const res = await lerUrl("https://evil.example/test", {
    modo: "operador",
    escopo: ["exemplo.com"],
  });
  assert.match(res.erro, /fora do escopo/i);
});

test("sistema: scripts exigem permissão, allowlist e confirmação após dry-run", async () => {
  assert.ok(SCRIPTS_SISTEMA.disco);
  assert.ok(SCRIPTS_SISTEMA.limpar_temp);

  const semToken = await executarScriptSistema("disco", {}, {
    modo: "operador",
    periciaAutorizada: false,
  });
  assert.match(semToken.erro, /permissão/i);

  const desconhecido = await executarScriptSistema("apagar_tudo", {}, {
    modo: "operador",
    periciaAutorizada: true,
  });
  assert.match(desconhecido.erro, /allowlist/i);

  const semConfirmacao = await executarScriptSistema("limpar_temp", { dryRun: false }, {
    modo: "operador",
    periciaAutorizada: true,
    confirmacaoLimpeza: false,
  });
  assert.equal(semConfirmacao.requerConfirmacao, true);
  assert.match(semConfirmacao.erro, /confirmação/i);
});

test("modos: declara tools corretas por modo e permissão de perícia", () => {
  const assistente = obterModo("assistente");
  assert.equal(assistente.nome, "assistente");
  assert.equal(assistente.maxPassos, 5);
  assert.ok(!assistente.tools.some((t) => t.name === "executar_comando"));

  const operadorSemPericia = obterModo("operador", { periciaAutorizada: false });
  assert.equal(operadorSemPericia.nome, "operador");
  assert.equal(operadorSemPericia.maxPassos, 12);
  assert.ok(operadorSemPericia.tools.some((t) => t.name === "executar_comando"));
  assert.ok(!operadorSemPericia.tools.some((t) => t.name === "diagnosticar_sistema"));

  const operadorComPericia = obterModo("operador", { periciaAutorizada: true });
  assert.ok(operadorComPericia.tools.some((t) => t.name === "diagnosticar_sistema"));
  assert.ok(operadorComPericia.tools.some((t) => t.name === "limpar_sistema"));
});

test("executor: registrarEvidencia devolve hash, severidade e estado", () => {
  const res = registrarEvidencia({
    titulo: "TLS 1.0 ativo",
    fonte: "10.0.0.5:443",
    evidencia: "Protocolo TLSv1.0 aceite",
    severidade: "high",
    estado: "confirmado",
    cvss: "7.4",
  });
  assert.equal(res.registrado, true);
  assert.equal(res.severidade, "high");
  assert.equal(res.estado, "confirmado");
  assert.equal(res.cvss, "7.4");
  assert.match(res.hash, /^[a-f0-9]{64}$/);
});
