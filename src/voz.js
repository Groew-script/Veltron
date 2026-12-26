// src/voz.js
// Gestor de voz offline (Fase 7) para a versão Desktop:
// Wake word (Porcupine), STT (whisper.cpp) e TTS (Piper) com suporte a barge-in.
// Usa execFile (nunca shell) e degrada graciosamente quando os modelos (~200MB) não estão presentes.

const { execFile } = require("child_process");
const fs = require("fs");
const path = require("path");

function resolverPastaVoz(diretorioBase) {
  if (diretorioBase) return path.resolve(diretorioBase);
  try {
    const electron = require("electron");
    if (electron?.app?.getPath) {
      const emUserData = path.join(electron.app.getPath("userData"), "voz");
      if (fs.existsSync(emUserData)) return emUserData;
    }
    if (process.resourcesPath) {
      const emResources = path.join(process.resourcesPath, "voz");
      if (fs.existsSync(emResources)) return emResources;
    }
  } catch { /* fora do Electron */ }
  return path.join(process.cwd(), "voz");
}

function encontrarPrimeiro(pasta, filtro) {
  try {
    if (!fs.existsSync(pasta)) return null;
    const itens = fs.readdirSync(pasta);
    const encontrado = itens.find(filtro);
    return encontrado ? path.join(pasta, encontrado) : null;
  } catch {
    return null;
  }
}

function diagnosticarVozOffline(diretorioBase) {
  const pasta = resolverPastaVoz(diretorioBase);
  const whisperBin =
    encontrarPrimeiro(pasta, (f) => /^whisper(-cli)?\.exe$/i.test(f)) ||
    encontrarPrimeiro(pasta, (f) => /^main\.exe$/i.test(f));
  const whisperModelo = encontrarPrimeiro(pasta, (f) => /^ggml-.*\.bin$/i.test(f));

  const piperBin = encontrarPrimeiro(pasta, (f) => /^piper\.exe$/i.test(f));
  const piperModelo = encontrarPrimeiro(pasta, (f) => /\.onnx$/i.test(f));

  const wakeWordModelo = encontrarPrimeiro(pasta, (f) => /\.ppn$/i.test(f));

  const stt = Boolean(whisperBin && whisperModelo);
  const tts = Boolean(piperBin && piperModelo);
  const wakeWord = Boolean(wakeWordModelo);

  return {
    disponivel: stt || tts || wakeWord,
    pasta,
    stt,
    tts,
    wakeWord,
    caminhos: {
      whisperBin,
      whisperModelo,
      piperBin,
      piperModelo,
      wakeWordModelo,
    },
  };
}

function transcreverAudioLocal(caminhoWav, opcoes = {}) {
  return new Promise((resolve) => {
    if (typeof caminhoWav !== "string" || !caminhoWav.trim() || !fs.existsSync(caminhoWav)) {
      return resolve({ erro: "Ficheiro de áudio WAV inválido ou inexistente." });
    }
    const diag = diagnosticarVozOffline(opcoes.diretorioBase);
    if (!diag.stt) {
      return resolve({ erro: "STT offline (whisper.cpp + modelo ggml) não instalado em voz/." });
    }

    const args = ["-m", diag.caminhos.whisperModelo, "-f", caminhoWav, "-l", opcoes.idioma || "pt", "-nt"];
    execFile(
      diag.caminhos.whisperBin,
      args,
      { timeout: opcoes.timeoutMs || 60000, maxBuffer: 512 * 1024, signal: opcoes.signal },
      (erro, stdout, stderr) => {
        if (erro) {
          return resolve({ erro: erro.name === "AbortError" ? "Transcrição interrompida (barge-in)." : (stderr || erro.message) });
        }
        resolve({ texto: String(stdout || "").trim() });
      }
    );
  });
}

function sintetizarVozLocal(texto, caminhoSaidaWav, opcoes = {}) {
  return new Promise((resolve) => {
    const conteudo = typeof texto === "string" ? texto.trim() : "";
    if (!conteudo) {
      return resolve({ erro: "Texto vazio para síntese de voz." });
    }
    const diag = diagnosticarVozOffline(opcoes.diretorioBase);
    if (!diag.tts) {
      return resolve({ erro: "TTS offline (piper.exe + modelo .onnx) não instalado em voz/." });
    }

    const child = execFile(
      diag.caminhos.piperBin,
      ["--model", diag.caminhos.piperModelo, "--output_file", caminhoSaidaWav],
      { timeout: opcoes.timeoutMs || 60000, maxBuffer: 512 * 1024, signal: opcoes.signal },
      (erro, _stdout, stderr) => {
        if (erro) {
          return resolve({ erro: erro.name === "AbortError" ? "Fala interrompida (barge-in)." : (stderr || erro.message) });
        }
        resolve({ ok: true, arquivo: caminhoSaidaWav });
      }
    );
    if (child.stdin) {
      child.stdin.write(conteudo + "\n");
      child.stdin.end();
    }
  });
}

module.exports = {
  diagnosticarVozOffline,
  transcreverAudioLocal,
  sintetizarVozLocal,
};
