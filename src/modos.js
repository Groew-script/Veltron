// src/modos.js
// Definição dos modos de operação do Veltron (Assistente vs Operador).

const { montarInstrucoes } = require("./personalidade");
const { DECLARACOES_FERRAMENTAS } = require("./ferramentas");
const { DECLARACOES_EXECUTOR, DECLARACOES_SISTEMA } = require("./executor");

const PERFIS_OPERADOR = ["osint", "rede", "web", "forense", "dados"];

function obterModo(nome = "assistente", opcoes = {}) {
  if (nome === "operador") {
    const tools = [...DECLARACOES_FERRAMENTAS, ...DECLARACOES_EXECUTOR];
    if (opcoes.periciaAutorizada === true) {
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
