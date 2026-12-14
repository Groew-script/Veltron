// src/historico.js
// Valida e prepara o histórico para o Gemini.
// A IA não tem memória, então reenviamos as últimas mensagens.

const MAXIMO_DE_MENSAGENS = 20;
const MAXIMO_POR_MENSAGEM = 8000;
const MAXIMO_TOTAL = 30000;

function prepararHistorico(entrada) {
  if (entrada == null) return { historico: [] };
  if (!Array.isArray(entrada)) return { erro: "Histórico inválido." };

  let historico = [];
  let tamanhoTotal = 0;

  // Valida cada mensagem e calcula o tamanho
  for (const item of entrada) {
    if (
      typeof item?.papel !== "string" ||
      !["utilizador", "assistente"].includes(item.papel) ||
      typeof item?.texto !== "string" ||
      item.texto.trim() === ""
    ) {
      return { erro: "Formato de mensagem inválido." };
    }

    if (item.texto.length > MAXIMO_POR_MENSAGEM) {
      return { erro: "Mensagem longa demais." };
    }

    historico.push({ papel: item.papel, texto: item.texto.trim() });
    tamanhoTotal += item.texto.length;
  }

  // Corta para as últimas 20 mensagens
  historico = historico.slice(-MAXIMO_DE_MENSAGENS);

  // Corta mensagens antigas se passar do limite de tamanho total
  while (historico.length > 0 && tamanhoTotal > MAXIMO_TOTAL) {
    const removida = historico.shift();
    tamanhoTotal -= removida.texto.length;
  }

  // A conversa deve começar pelo utilizador
  if (historico.length > 0 && historico[0].papel === "assistente") {
    historico.shift();
  }

  return { historico };
}

module.exports = {
  prepararHistorico,
  MAXIMO_DE_MENSAGENS,
  MAXIMO_POR_MENSAGEM,
  MAXIMO_TOTAL,
};
