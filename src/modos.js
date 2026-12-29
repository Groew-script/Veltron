// src/modos.js
// Definição dos modos de operação do Veltron (recebe capacidades por argumento).

const { montarInstrucoes, resolverSkills } = require("./personalidade");
const { DECLARACOES_FERRAMENTAS } = require("./ferramentas");

const PERFIS_OPERADOR = ["osint", "rede", "web", "forense", "dados"];

const CAPACIDADES_PADRAO_MODOS = {
  modos: ["assistente", "engenheiro", "operador"],
  execucao: true,
  pericia: true,
};

function obterModo(nome = "assistente", opcoes = {}) {
  const capacidades = opcoes.capacidades || CAPACIDADES_PADRAO_MODOS;
  const modosPermitidos = Array.isArray(capacidades.modos) ? capacidades.modos : ["assistente"];
  const skillsSolicitadas = Array.isArray(opcoes.skills) ? opcoes.skills : undefined;

  if (nome === "operador" && modosPermitidos.includes("operador") && capacidades.execucao) {
    const { DECLARACOES_EXECUTOR, DECLARACOES_SISTEMA } = require("./executor");
    const tools = [...DECLARACOES_FERRAMENTAS, ...DECLARACOES_EXECUTOR];
    const periciaAtiva = opcoes.periciaAutorizada === true && capacidades.pericia !== false;
    if (periciaAtiva) {
      tools.push(...DECLARACOES_SISTEMA);
    }
    const skillsAtivas = resolverSkills("operador", {
      skills: skillsSolicitadas,
      periciaAutorizada: periciaAtiva,
    });
    return {
      nome: "operador",
      instrucoes: montarInstrucoes("operador", {
        skills: skillsAtivas,
        periciaAutorizada: periciaAtiva,
      }),
      tools,
      perfisAtivos: PERFIS_OPERADOR,
      skillsAtivas,
      maxPassos: 12,
    };
  }

  if (nome === "engenheiro" && modosPermitidos.includes("engenheiro")) {
    const skillsAtivas = resolverSkills("engenheiro", { skills: skillsSolicitadas });
    return {
      nome: "engenheiro",
      instrucoes: montarInstrucoes("engenheiro", { skills: skillsAtivas }),
      tools: [...DECLARACOES_FERRAMENTAS],
      perfisAtivos: [],
      skillsAtivas,
      maxPassos: 6,
    };
  }

  return {
    nome: "assistente",
    instrucoes: montarInstrucoes("assistente"),
    tools: [...DECLARACOES_FERRAMENTAS],
    perfisAtivos: [],
    skillsAtivas: [],
    maxPassos: 5,
  };
}

module.exports = { obterModo, PERFIS_OPERADOR };
