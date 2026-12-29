// electron/preload.js
// Ponte mínima e segura entre o renderer e o processo principal do Electron.
// Mantém contextIsolation: true, nodeIntegration: false, sandbox: true.

const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("veltron", {
  isDesktop: true,
  tema: (tema) => {
    if (tema === "claro" || tema === "escuro") {
      ipcRenderer.send("veltron:tema", tema);
    }
  },
  versao: () => ipcRenderer.invoke("veltron:versao"),
  vozEstado: () => ipcRenderer.invoke("veltron:voz-estado"),
  atualizarChave: (chave) => ipcRenderer.invoke("veltron:atualizar-chave", chave),
  removerChave: () => ipcRenderer.invoke("veltron:remover-chave"),
  chaveEstado: () => ipcRenderer.invoke("veltron:chave-estado"),
  listarProjetos: () => ipcRenderer.invoke("veltron:projetos-listar"),
  criarProjeto: (nome) => ipcRenderer.invoke("veltron:projeto-criar", nome),
  abrirProjeto: () => ipcRenderer.invoke("veltron:projeto-abrir"),
  removerProjeto: (id) => ipcRenderer.invoke("veltron:projeto-remover", id),
  verificarAtualizacao: () => ipcRenderer.invoke("veltron:verificar-atualizacao"),
  baixarAtualizacao: () => ipcRenderer.invoke("veltron:baixar-atualizacao"),
  instalarAtualizacao: () => ipcRenderer.invoke("veltron:instalar-atualizacao"),
  abrirAtualizacao: (url) => ipcRenderer.invoke("veltron:abrir-atualizacao", url),
  aoEstadoAtualizacao: (callback) => {
    if (typeof callback !== "function") return () => {};
    const listener = (_evento, dados) => callback(dados);
    ipcRenderer.on("veltron:atualizacao-estado", listener);
    return () => ipcRenderer.removeListener("veltron:atualizacao-estado", listener);
  },
});
