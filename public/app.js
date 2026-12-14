// app.js
// Código que roda no navegador: lê o que escreves, envia ao servidor
// e mostra a resposta da Veltron no ecrã.

const listaDeMensagens = document.getElementById("mensagens");
const formulario = document.getElementById("formulario");
const caixa = document.getElementById("caixa");
const botao = document.getElementById("botao");
const sugestoes = document.getElementById("sugestoes");
const contador = document.getElementById("contador");
const btnLimpar = document.getElementById("botaoNova");
const btnTema = document.getElementById("btn-tema");
const botaoNova = document.getElementById("botaoNova");

const CHAVE_HISTORICO = "assistente:conversa";
let MENSAGEM_INICIAL = "Olá! Sou o Veltron. Em que posso ajudar?";

// Carrega o nome do Veltron da API
async function carregarInfo() {
  try {
    const res = await fetch("/api/info");
    const dados = await res.json();
    const nome = dados.nome || "Veltron";
    document.title = nome;
    document.querySelector(".chat-header strong").textContent = nome;
    MENSAGEM_INICIAL = `Olá, William. Sou o ${nome}. Em que posso ajudar?`;
    if (historico.length === 0) {
      listaDeMensagens.innerHTML = "";
      adicionarMensagem(MENSAGEM_INICIAL, "assistente");
    }
  } catch (e) {}
}

let historico = [];
// Carrega o histórico ao abrir a página
try {
  const guardado = localStorage.getItem(CHAVE_HISTORICO);
  if (guardado) {
    const parsed = JSON.parse(guardado);
    if (Array.isArray(parsed)) {
      historico = parsed.filter(
        (m) =>
          m &&
          typeof m.texto === "string" &&
          ["utilizador", "assistente"].includes(m.papel)
      );
    }
  }
} catch {
  historico = [];
}

function horaAtual() {
  return new Date().toLocaleTimeString("pt-PT", {
    hour: "2-digit",
    minute: "2-digit",
  });
}

function adicionarMensagem(texto, tipo) {
  const linha = document.createElement("div");
  linha.className = "mensagem-linha mensagem-linha--" + tipo;

  const avatar = document.createElement("div");
  avatar.className =
    "mensagem-avatar " +
    (tipo === "utilizador"
      ? "mensagem-avatar--utilizador"
      : "mensagem-avatar--assistente");
  avatar.textContent = tipo === "utilizador" ? "Tu" : "V";

  const conteudo = document.createElement("div");
  conteudo.className = "mensagem-conteudo";

  const balao = document.createElement("div");
  balao.className = "mensagem mensagem--" + tipo;
  balao.textContent = texto;

  const meta = document.createElement("div");
  meta.className = "mensagem-meta";
  meta.textContent = horaAtual();

  if (tipo === "assistente") {
    const btnCopiar = document.createElement("button");
    btnCopiar.type = "button";
    btnCopiar.className = "btn-copiar";
    btnCopiar.textContent = "Copiar";
    btnCopiar.addEventListener("click", async () => {
      await navigator.clipboard.writeText(balao.textContent);
      btnCopiar.textContent = "Copiado!";
      setTimeout(() => (btnCopiar.textContent = "Copiar"), 1600);
    });
    meta.appendChild(btnCopiar);
  }

  conteudo.appendChild(balao);
  conteudo.appendChild(meta);
  linha.appendChild(avatar);
  linha.appendChild(conteudo);
  listaDeMensagens.appendChild(linha);
  listaDeMensagens.scrollTop = listaDeMensagens.scrollHeight;
  return linha;
}

function adicionarIndicadorPensando() {
  const linha = document.createElement("div");
  linha.className = "mensagem-linha mensagem-linha--assistente";
  const avatar = document.createElement("div");
  avatar.className = "mensagem-avatar mensagem-avatar--assistente";
  avatar.textContent = "V";
  const balao = document.createElement("div");
  balao.className = "mensagem mensagem--assistente mensagem--pensando";
  for (let i = 0; i < 3; i++) {
    const ponto = document.createElement("span");
    ponto.className = "ponto-pensar";
    balao.appendChild(ponto);
  }
  linha.appendChild(avatar);
  linha.appendChild(balao);
  listaDeMensagens.appendChild(linha);
  listaDeMensagens.scrollTop = listaDeMensagens.scrollHeight;
  return linha;
}

function atualizarContador() {
  const tamanho = caixa.value.length;
  contador.textContent = tamanho + " / 2000";
}

function definirOcupado(ocupado) {
  caixa.disabled = ocupado;
  botao.disabled = ocupado;
  botaoNova.disabled = ocupado;
  if (!ocupado) caixa.focus();
}

async function enviarMensagem(textoOpcional) {
  const texto = (textoOpcional ?? caixa.value).trim();
  if (texto === "" || caixa.disabled) return;

  sugestoes.classList.add("oculto");
  adicionarMensagem(texto, "utilizador");
  caixa.value = "";
  caixa.style.height = "auto";
  atualizarContador();
  definirOcupado(true);

  const aviso = adicionarIndicadorPensando();
  let balaoResposta = null;
  let linhaResposta = null;
  let textoAcumulado = "";

  try {
    const resposta = await fetch("/api/chat/stream", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ mensagem: texto, historico: historico.slice(-20) }),
    });

    if (!resposta.ok) {
      const dados = await resposta.json().catch(() => ({}));
      aviso.remove();
      adicionarMensagem(dados.erro || "Algo correu mal.", "erro");
      definirOcupado(false);
      return;
    }

    const leitor = resposta.body.getReader();
    const descodificador = new TextDecoder();
    let buffer = "";

    while (true) {
      const { done, value } = await leitor.read();
      if (done) break;
      buffer += descodificador.decode(value, { stream: true });
      const linhas = buffer.split(/\r?\n/);
      buffer = linhas.pop() ?? "";
      for (const linha of linhas) {
        const limpa = linha.trim();
        if (!limpa.startsWith("data:")) continue;
        const evento = JSON.parse(limpa.slice(5).trim());
        if (evento.erro) throw new Error(evento.erro);
        if (evento.pedaco) {
          textoAcumulado += evento.pedaco;
          if (!balaoResposta) {
            aviso.remove();
            linhaResposta = adicionarMensagem("", "assistente");
            balaoResposta = linhaResposta.querySelector(".mensagem");
          }
          balaoResposta.textContent = textoAcumulado.trimStart();
          listaDeMensagens.scrollTop = listaDeMensagens.scrollHeight;
        }
      }
    }

    historico.push({ papel: "utilizador", texto });
    historico.push({ papel: "assistente", texto: textoAcumulado.trim() });
    try {
      localStorage.setItem(CHAVE_HISTORICO, JSON.stringify(historico.slice(-100)));
    } catch {}
  } catch (erro) {
    aviso.remove();
    adicionarMensagem(erro.message || "Erro na ligação.", "erro");
  } finally {
    definirOcupado(false);
  }
}

// Inicialização
carregarInfo();
historico.forEach((m) => adicionarMensagem(m.texto, m.papel));
if (historico.length === 0) adicionarMensagem(MENSAGEM_INICIAL, "assistente");

botaoNova.addEventListener("click", () => {
  if (confirm("Apagar a conversa atual?")) {
    historico = [];
    localStorage.removeItem(CHAVE_HISTORICO);
    listaDeMensagens.innerHTML = "";
    sugestoes.classList.remove("oculto");
    adicionarMensagem(MENSAGEM_INICIAL, "assistente");
  }
});

btnTema.addEventListener("click", () => {
  const tema = document.documentElement.getAttribute("data-tema") === "escuro" ? "claro" : "escuro";
  document.documentElement.setAttribute("data-tema", tema);
});
formulario.addEventListener("submit", (e) => { e.preventDefault(); enviarMensagem(); });
caixa.addEventListener("keydown", (e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); enviarMensagem(); } });
caixa.addEventListener("input", () => { caixa.style.height = "auto"; caixa.style.height = caixa.scrollHeight + "px"; atualizarContador(); });
