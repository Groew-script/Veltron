// src/ferramentas.js
// Ferramentas seguras (somente leitura) para o Veltron inspecionar o projecto.
// Nunca sai da pasta do projecto e bloqueia ficheiros sensíveis (.env, node_modules, .git).

const fs = require("fs");
const path = require("path");
const { guardarNota } = require("./memoria");

const RAIZ_PROJETO = path.resolve(process.cwd());
const PASTAS_IGNORADAS = new Set(["node_modules", ".git"]);
const FICHEIROS_BLOQUEADOS = new Set([".env"]);

function resolverCaminhoSeguro(caminhoRelativo = ".", raiz = RAIZ_PROJETO) {
  const raizResolvida = path.resolve(raiz || RAIZ_PROJETO);
  const limpo = typeof caminhoRelativo === "string" ? caminhoRelativo.trim() : ".";
  const destino = path.resolve(raizResolvida, limpo || ".");

  const dentroDaRaiz =
    destino === raizResolvida || destino.startsWith(raizResolvida + path.sep);
  if (!dentroDaRaiz) {
    throw new Error("Acesso negado: caminho fora da pasta do projecto.");
  }

  const partes = path.relative(raizResolvida, destino).split(path.sep);
  if (partes.some((p) => PASTAS_IGNORADAS.has(p) || FICHEIROS_BLOQUEADOS.has(p))) {
    throw new Error("Acesso negado a pasta ou ficheiro protegido.");
  }

  return destino;
}

function listarFicheiros(pasta = ".", raiz = RAIZ_PROJETO) {
  const destino = resolverCaminhoSeguro(pasta, raiz);
  if (!fs.existsSync(destino)) {
    return [];
  }
  const entradas = fs.readdirSync(destino, { withFileTypes: true });

  return entradas
    .filter((e) => !PASTAS_IGNORADAS.has(e.name) && !FICHEIROS_BLOQUEADOS.has(e.name))
    .map((e) => (e.isDirectory() ? e.name + "/" : e.name))
    .sort();
}

function lerFicheiro(caminho, inicio = 1, fim = 200, raiz = RAIZ_PROJETO) {
  const destino = resolverCaminhoSeguro(caminho, raiz);
  const stat = fs.statSync(destino);
  if (!stat.isFile()) {
    throw new Error("O caminho indicado não é um ficheiro.");
  }

  const linhas = fs.readFileSync(destino, "utf8").split(/\r?\n/);
  const de = Math.max(1, Number(inicio) || 1);
  const ate = Math.min(linhas.length, Number(fim) || de + 199);

  return {
    caminho,
    totalLinhas: linhas.length,
    intervalo: `${de}-${ate}`,
    conteudo: linhas.slice(de - 1, ate).join("\n"),
  };
}

const DECLARACOES_FERRAMENTAS = [
  {
    name: "listar_ficheiros",
    description:
      "Lista os ficheiros e pastas dentro de um directório do projecto (somente leitura).",
    parameters: {
      type: "OBJECT",
      properties: {
        pasta: {
          type: "STRING",
          description: "Caminho relativo da pasta (ex.: '.' ou 'src'). Por defeito '.'.",
        },
      },
    },
  },
  {
    name: "ler_ficheiro",
    description:
      "Lê o conteúdo de um ficheiro do projecto (somente leitura), com intervalo de linhas opcional.",
    parameters: {
      type: "OBJECT",
      properties: {
        caminho: {
          type: "STRING",
          description: "Caminho relativo do ficheiro (ex.: 'src/provider.js').",
        },
        inicio: {
          type: "INTEGER",
          description: "Linha inicial (1-based). Por defeito 1.",
        },
        fim: {
          type: "INTEGER",
          description: "Linha final (inclusive). Por defeito 200.",
        },
      },
      required: ["caminho"],
    },
  },
  {
    name: "guardar_memoria",
    description:
      "Guarda uma nota curta e útil sobre preferências do utilizador ou decisões do projecto para lembrar em futuras conversas.",
    parameters: {
      type: "OBJECT",
      properties: {
        texto: {
          type: "STRING",
          description: "Facto curto a recordar (ex.: 'O William prefere respostas curtas em português').",
        },
      },
      required: ["texto"],
    },
  },
];

function executarFerramenta(nome, args = {}, contexto = {}) {
  try {
    const raiz = contexto.raizLeitura || contexto.capacidades?.leituraRaiz || RAIZ_PROJETO;

    if (nome === "listar_ficheiros") {
      return { resultado: listarFicheiros(args.pasta, raiz) };
    }
    if (nome === "ler_ficheiro") {
      return { resultado: lerFicheiro(args.caminho, args.inicio, args.fim, raiz) };
    }
    if (nome === "guardar_memoria") {
      return { resultado: guardarNota(args.texto) };
    }

    if (contexto.capacidades && !contexto.capacidades.execucao) {
      return { erro: "Execução disponível apenas na versão Desktop." };
    }

    const executor = require("./executor");

    if (nome === "executar_comando") {
      return executor.executarComando(args.binario, args.args, contexto);
    }
    if (nome === "ler_url") {
      return executor.lerUrl(args.url, contexto);
    }
    if (nome === "registrar_evidencia") {
      return executor.registrarEvidencia(args, contexto);
    }
    if (nome === "diagnosticar_sistema") {
      return executor.executarScriptSistema(args.script, {}, contexto);
    }
    if (nome === "limpar_sistema") {
      return executor.executarScriptSistema(args.script, { dryRun: args.dryRun !== false }, contexto);
    }
    return { erro: `Ferramenta desconhecida: ${nome}` };
  } catch (erro) {
    return { erro: erro.message };
  }
}

module.exports = {
  DECLARACOES_FERRAMENTAS,
  executarFerramenta,
  listarFicheiros,
  lerFicheiro,
};
