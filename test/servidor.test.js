const { test } = require("node:test");
const assert = require("node:assert");
const app = require("../server");

test("servidor: rejeita histórico inválido (400)", async () => {
  const servidor = app.listen(0);
  const { port } = servidor.address();
  try {
    const res = await fetch(`http://127.0.0.1:${port}/api/chat`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ mensagem: "oi", historico: "não é lista" }),
    });
    assert.strictEqual(res.status, 400);
    const dados = await res.json();
    assert.ok(dados.erro);
  } finally {
    servidor.close();
  }
});

test("servidor: GET /health devolve estado ok", async () => {
  const servidor = app.listen(0);
  const { port } = servidor.address();
  try {
    const res = await fetch(`http://127.0.0.1:${port}/health`);
    assert.strictEqual(res.status, 200);
    const dados = await res.json();
    assert.strictEqual(dados.ok, true);
    assert.strictEqual(typeof dados.uptime, "number");
  } finally {
    servidor.close();
  }
});
