// src/personalidade.js
// Configuração da personalidade, regras base e skills modulares por modo do Veltron.

const fs = require("fs");
const path = require("path");

const nome = "Veltron";
const utilizador = "William";

const PROMPTS_DIR = path.join(__dirname, "prompts");
const SKILLS_DIR = path.join(PROMPTS_DIR, "skills");

// Allowlist estrita de skills por modo (uma skill de um modo nunca vaza para outro).
const SKILLS_POR_MODO = {
  assistente: [],
  engenheiro: ["eng-arquitetura", "eng-clean-code", "eng-debugger"],
  operador: [
    "sec-attack-classes",
    "sec-ai-llm",
    "sec-client-cloud-data",
    "sec-desktop-ipc",
    "sec-report",
  ],
};

function lerFicheiroSeguro(baseDir, ficheiro) {
  try {
    const caminho = path.resolve(baseDir, ficheiro);
    const base = path.resolve(baseDir);
    if (!caminho.startsWith(base + path.sep)) return null;
    return fs.readFileSync(caminho, "utf8").trim();
  } catch {
    return null;
  }
}

function resolverSkills(modo = "assistente", opcoes = {}) {
  const permitidas = SKILLS_POR_MODO[modo] || [];
  if (permitidas.length === 0) return [];

  if (modo === "engenheiro") {
    const solicitadas = Array.isArray(opcoes.skills) ? opcoes.skills : null;
    if (solicitadas === null) return [...permitidas];
    return [...new Set(solicitadas.filter((s) => typeof s === "string" && permitidas.includes(s)))];
  }

  if (modo === "operador") {
    const ativas = new Set(["sec-attack-classes"]);
    if (opcoes.periciaAutorizada === true) {
      ativas.add("sec-desktop-ipc");
    }
    if (Array.isArray(opcoes.skills)) {
      for (const s of opcoes.skills) {
        if (typeof s === "string" && permitidas.includes(s)) {
          ativas.add(s);
        }
      }
    }
    return permitidas.filter((s) => ativas.has(s));
  }

  return [];
}

function montarInstrucoes(modo = "assistente", opcoes = {}) {
  if (!nome) throw new Error("O nome do Veltron é obrigatório.");

  const baseRegras = lerFicheiroSeguro(PROMPTS_DIR, "base-regras.md");

  let promptModo = null;
  if (modo === "operador") {
    promptModo = lerFicheiroSeguro(PROMPTS_DIR, "veltron-operador.md");
  } else if (modo === "engenheiro") {
    promptModo = lerFicheiroSeguro(PROMPTS_DIR, "veltron-engenheiro.md");
  }
  if (!promptModo) {
    promptModo = lerFicheiroSeguro(PROMPTS_DIR, "veltron-assistente.md");
  }

  if (!promptModo) {
    return `Tu és o ${nome}, um assistente pessoal ao estilo do Jarvis do Homem de Ferro.
O teu utilizador chama-se ${utilizador}.
Se não souberes algo, diz "não sei".`;
  }

  const partes = [];
  if (baseRegras) partes.push(baseRegras);
  partes.push(promptModo);

  const skillsAtivas = resolverSkills(modo, opcoes);
  for (const skillId of skillsAtivas) {
    const conteudo = lerFicheiroSeguro(SKILLS_DIR, `${skillId}.md`);
    if (conteudo) partes.push(conteudo);
  }

  return partes.join("\n\n---\n\n");
}

module.exports = { nome, montarInstrucoes, SKILLS_POR_MODO, resolverSkills };
