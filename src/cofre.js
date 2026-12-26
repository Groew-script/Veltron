// src/cofre.js
// Cofre da chave API (GEMINI_API_KEY) para a versão Desktop via Electron safeStorage (DPAPI).
// Nunca é require-ado no processo Web.

const fs = require("fs");
const path = require("path");

function resolverElectron() {
  try {
    return require("electron");
  } catch {
    return null;
  }
}

function obterCaminhoChave(userDataDir) {
  if (userDataDir) {
    return path.join(userDataDir, "chave.bin");
  }
  const electron = resolverElectron();
  if (!electron?.app?.getPath) {
    throw new Error("Cofre safeStorage requer Electron ou userDataDir explícito.");
  }
  return path.join(electron.app.getPath("userData"), "chave.bin");
}

function obterSafeStorage(safeStorageInjetado) {
  if (safeStorageInjetado) return safeStorageInjetado;
  const electron = resolverElectron();
  return electron?.safeStorage || null;
}

function temChaveGuardada(userDataDir) {
  try {
    return fs.existsSync(obterCaminhoChave(userDataDir));
  } catch {
    return false;
  }
}

function guardarChave(chave, opcoes = {}) {
  const texto = typeof chave === "string" ? chave.trim() : "";
  if (!texto) {
    throw new Error("A chave API não pode estar vazia.");
  }
  const storage = obterSafeStorage(opcoes.safeStorage);
  if (!storage || !storage.isEncryptionAvailable?.()) {
    throw new Error("Encriptação segura (safeStorage) indisponível neste sistema.");
  }
  const ficheiro = obterCaminhoChave(opcoes.userDataDir);
  fs.mkdirSync(path.dirname(ficheiro), { recursive: true });
  const cifrada = storage.encryptString(texto);
  fs.writeFileSync(ficheiro, cifrada);
  return true;
}

function carregarChave(opcoes = {}) {
  try {
    const ficheiro = obterCaminhoChave(opcoes.userDataDir);
    if (!fs.existsSync(ficheiro)) return null;
    const storage = obterSafeStorage(opcoes.safeStorage);
    if (!storage || !storage.isEncryptionAvailable?.()) return null;
    const buf = fs.readFileSync(ficheiro);
    const decifrada = storage.decryptString(buf);
    return decifrada && decifrada.trim() ? decifrada.trim() : null;
  } catch {
    return null;
  }
}

function removerChave(userDataDir) {
  try {
    const ficheiro = obterCaminhoChave(userDataDir);
    if (fs.existsSync(ficheiro)) fs.unlinkSync(ficheiro);
    return true;
  } catch {
    return false;
  }
}

module.exports = {
  temChaveGuardada,
  guardarChave,
  carregarChave,
  removerChave,
};
