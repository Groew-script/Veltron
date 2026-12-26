const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const os = require("os");
const path = require("path");
const cofre = require("../src/cofre");
const { registrarEvidencia, lerInvestigacao } = require("../src/executor");

test("cofre: guarda, carrega e remove chave cifrada com safeStorage", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "veltron-cofre-"));
  const fakeSafeStorage = {
    isEncryptionAvailable: () => true,
    encryptString: (txt) => Buffer.from("ENC:" + txt, "utf8"),
    decryptString: (buf) => {
      const s = buf.toString("utf8");
      if (!s.startsWith("ENC:")) throw new Error("inválido");
      return s.slice(4);
    },
  };

  try {
    assert.equal(cofre.temChaveGuardada(dir), false);
    assert.throws(() => cofre.guardarChave("   ", { userDataDir: dir, safeStorage: fakeSafeStorage }));

    cofre.guardarChave("AIzaTeste123", { userDataDir: dir, safeStorage: fakeSafeStorage });
    assert.equal(cofre.temChaveGuardada(dir), true);

    const bruto = fs.readFileSync(path.join(dir, "chave.bin"), "utf8");
    assert.notEqual(bruto, "AIzaTeste123");

    const carregada = cofre.carregarChave({ userDataDir: dir, safeStorage: fakeSafeStorage });
    assert.equal(carregada, "AIzaTeste123");

    cofre.removerChave(dir);
    assert.equal(cofre.temChaveGuardada(dir), false);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("investigacao: estado é persistido pelo código ao registar evidência", () => {
  const sessaoId = "teste-inv-" + Date.now();
  const res = registrarEvidencia(
    {
      titulo: "Header CSP ausente",
      fonte: "https://exemplo.com",
      evidencia: "Resposta sem Content-Security-Policy",
      severidade: "low",
      estado: "confirmado",
    },
    { sessaoId, escopo: ["exemplo.com"] }
  );
  assert.equal(res.registrado, true);

  const estado = lerInvestigacao(sessaoId);
  assert.ok(estado);
  assert.equal(estado.sessaoId, sessaoId);
  assert.deepEqual(estado.escopo, ["exemplo.com"]);
  assert.equal(estado.achados.length, 1);
  assert.equal(estado.achados[0].hash, res.hash);

  const ficheiro = path.join(process.cwd(), "logs", "investigacoes", `${sessaoId}.json`);
  if (fs.existsSync(ficheiro)) fs.unlinkSync(ficheiro);
});
