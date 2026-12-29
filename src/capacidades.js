// src/capacidades.js
// Base da decisão de capacidades (Desktop Electron vs Web local de estudo).
// Não usa heurísticas: deriva diretamente de process.versions.electron.

const path = require("path");

const DESKTOP = !!process.versions.electron;

function obterCapacidades(desktop = DESKTOP, raizProjeto = process.cwd()) {
  const raiz = path.resolve(raizProjeto);

  if (desktop) {
    return {
      desktop: true,
      modos: ["assistente", "engenheiro", "operador"],
      leituraRaiz: raiz,
      execucao: true,
      pericia: true,
    };
  }

  return {
    desktop: false,
    modos: ["assistente", "engenheiro"],
    leituraRaiz: path.join(raiz, "estudo"),
    execucao: false,
    pericia: false,
  };
}

module.exports = { DESKTOP, obterCapacidades };
