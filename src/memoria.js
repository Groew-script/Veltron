// src/memoria.js
// Memória persistente simples em JSON para o Veltron lembrar preferências e contexto entre sessões.

const fs = require("fs");
const path = require("path");

const CAMINHO_MEMORIA = path.resolve(process.cwd(), "memoria.json");
const MAX_NOTAS = 50;

function lerMemoria(caminho = CAMINHO_MEMORIA) {
  try {
    if (!fs.existsSync(caminho)) return [];
    const bruto = fs.readFileSync(caminho, "utf8");
    const dados = JSON.parse(bruto);
    return Array.isArray(dados) ? dados : [];
  } catch {
    return [];
  }
}

function guardarNota(texto, caminho = CAMINHO_MEMORIA) {
  const limpo = typeof texto === "string" ? texto.trim() : "";
  if (!limpo) throw new Error("A nota de memória não pode estar vazia.");

  const notas = lerMemoria(caminho).filter((n) => n.texto !== limpo);
  notas.push({ texto: limpo, data: new Date().toISOString() });

  const recortadas = notas.slice(-MAX_NOTAS);
  fs.writeFileSync(caminho, JSON.stringify(recortadas, null, 2), "utf8");
  return { guardada: limpo, total: recortadas.length };
}

function formatarMemoriaParaPrompt(caminho = CAMINHO_MEMORIA) {
  const notas = lerMemoria(caminho);
  if (notas.length === 0) return "";
  const linhas = notas.map((n) => `- ${n.texto}`).join("\n");
  return `\n\nMemória persistente sobre o utilizador e projectos:\n${linhas}`;
}

module.exports = {
  lerMemoria,
  guardarNota,
  formatarMemoriaParaPrompt,
};
