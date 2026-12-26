// src/modos.js
// Definição dos modos de operação do Veltron (recebe capacidades por argumento).

const { montarInstrucoes } = require("./personalidade");
const { DECLARACOES_FERRAMENTAS } = require("./ferramentas");

const PERFIS_OPERADOR = ["osint", "rede", "web", "forense", "dados"];

const CAPACIDADES_PADRAO_MODOS = {
  modos: ["assistente", "operador"],
  execucao: true,
  pericia: true,
};

function obterModo(nome = "assistente", opcoes = {}) {
  const capacidades = opcoes.capacidades || CAPACIDADES_PADRAO_MODOS;
  const modosPermitidos = Array.isArray(capacidades.modos) ? capacidades.modos : ["assistente"];

  if (nome === "operador" && modosPermitidos.includes("operador") && capacidades.execucao) {
    const { DECLARACOES_EXECUTOR, DECLARACOES_SISTEMA } = require("./executor");
    const tools = [...DECLARACOES_FERRAMENTAS, ...DECLARACOES_EXECUTOR];
    if (opcoes.periciaAutorizada === true && capacidades.pericia !== false) {
      tools.push(...DECLARACOES_SISTEMA);
    }
    return {
      nome: "operador",
      instrucoes: montarInstrucoes("operador"),
      tools,
      perfisAtivos: PERFIS_OPERADOR,
      maxPassos: 12,
    };
  }

  return {
    nome: "assistente",
    instrucoes: montarInstrucoes("assistente"),
    tools: [...DECLARACOES_FERRAMENTAS],
    perfisAtivos: [],
    maxPassos: 5,
  };
}

module.exports = { obterModo, PERFIS_OPERADOR };
