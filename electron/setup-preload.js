// electron/setup-preload.js
// Preload isolado para o ecrã inicial de configuração da chave API.
// Só permite enviar a chave (write-only); nunca lê nem devolve a chave.

const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("veltronSetup", {
  guardarChave: (chave) => ipcRenderer.invoke("veltron:guardar-chave", chave),
});
