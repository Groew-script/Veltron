// src/personalidade.js
// Configuração da personalidade e instruções por modo do Veltron.

const fs = require("fs");
const path = require("path");

const nome = "Veltron";
const utilizador = "William";

const PROMPTS_DIR = path.join(__dirname, "prompts");

function lerPromptFicheiro(ficheiro) {
  try {
    const caminho = path.join(PROMPTS_DIR, ficheiro);
    return fs.readFileSync(caminho, "utf8").trim();
  } catch {
    return null;
  }
}

function montarInstrucoes(modo = "assistente") {
  if (!nome) throw new Error("O nome do Veltron é obrigatório.");

  if (modo === "operador") {
    const operador = lerPromptFicheiro("veltron-operador.md");
    if (operador) return operador;
  }

  const assistente = lerPromptFicheiro("veltron-assistente.md");
  if (assistente) return assistente;

  return `Tu és o ${nome}, um assistente pessoal ao estilo do Jarvis do Homem de Ferro.
O teu utilizador chama-se ${utilizador}.
Se não souberes algo, diz "não sei".`;
}

module.exports = { nome, montarInstrucoes };
