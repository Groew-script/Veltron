const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const os = require("os");
const path = require("path");
const {
  diagnosticarVozOffline,
  transcreverAudioLocal,
  sintetizarVozLocal,
} = require("../src/voz");

test("voz: diagnostica ausência e presença de modelos offline em voz/", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "veltron-voz-"));
  try {
    const vazio = diagnosticarVozOffline(dir);
    assert.equal(vazio.disponivel, false);
    assert.equal(vazio.stt, false);
    assert.equal(vazio.tts, false);
    assert.equal(vazio.wakeWord, false);

    fs.writeFileSync(path.join(dir, "whisper-cli.exe"), "");
    fs.writeFileSync(path.join(dir, "ggml-small.bin"), "");
    fs.writeFileSync(path.join(dir, "piper.exe"), "");
    fs.writeFileSync(path.join(dir, "pt_PT-tugao-medium.onnx"), "");
    fs.writeFileSync(path.join(dir, "veltron_pt.ppn"), "");

    const completo = diagnosticarVozOffline(dir);
    assert.equal(completo.disponivel, true);
    assert.equal(completo.stt, true);
    assert.equal(completo.tts, true);
    assert.equal(completo.wakeWord, true);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("voz: transcreverAudioLocal e sintetizarVozLocal validam entradas e modelos", async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "veltron-voz-run-"));
  try {
    const semWav = await transcreverAudioLocal(path.join(dir, "nao-existe.wav"), { diretorioBase: dir });
    assert.match(semWav.erro, /inexistente/i);

    const wavFalso = path.join(dir, "fala.wav");
    fs.writeFileSync(wavFalso, "RIFF");
    const semStt = await transcreverAudioLocal(wavFalso, { diretorioBase: dir });
    assert.match(semStt.erro, /não instalado/i);

    const semTts = await sintetizarVozLocal("Olá Veltron", path.join(dir, "out.wav"), { diretorioBase: dir });
    assert.match(semTts.erro, /não instalado/i);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
