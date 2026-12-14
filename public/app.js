// app.js
// Código que roda no navegador: lê o que escreves, envia ao servidor
// e mostra a resposta da Veltron no ecrã.

const listaDeMensagens = document.getElementById("mensagens");
const formulario = document.getElementById("formulario");
const caixa = document.getElementById("caixa");
const botao = document.getElementById("botao");
const sugestoes = document.getElementById("sugestoes");
const contador = document.getElementById("contador");
const btnLimpar = document.getElementById("btn-limpar");
const btnTema = document.getElementById("btn-tema");

const MENSAGEM_INICIAL =
  "Olá! Sou a Veltron, a tua assistente virtual. Em que posso ajudar hoje?";

function horaAtual() {
  return new Date().toLocaleTimeString("pt-PT", {
    hour: "2-digit",
    minute: "2-digit",
  });
}

// Cria um balão de mensagem e coloca-o no ecrã.
// Usamos "textContent" (e não innerHTML) de propósito: assim, se a IA
// devolver algo parecido com código HTML, ele aparece como texto e não executa.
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
  avatar.setAttribute("aria-hidden", "true");

  const conteudo = document.createElement("div");
  conteudo.className = "mensagem-conteudo";

  const balao = document.createElement("div");
  balao.className = "mensagem mensagem--" + tipo;
  balao.textContent = texto;

  const meta = document.createElement("div");
  meta.className = "mensagem-meta";

  const hora = document.createElement("span");
  hora.textContent = horaAtual();
  meta.appendChild(hora);

  if (tipo === "assistente") {
    const btnCopiar = document.createElement("button");
    btnCopiar.type = "button";
    btnCopiar.className = "btn-copiar";
    btnCopiar.textContent = "Copiar";
    btnCopiar.addEventListener("click", async () => {
      try {
        await navigator.clipboard.writeText(balao.textContent);
        btnCopiar.textContent = "Copiado!";
        btnCopiar.classList.add("copiado");
        setTimeout(() => {
          btnCopiar.textContent = "Copiar";
          btnCopiar.classList.remove("copiado");
        }, 1600);
      } catch {
        btnCopiar.textContent = "Erro ao copiar";
        setTimeout(() => {
          btnCopiar.textContent = "Copiar";
        }, 1600);
      }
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
  linha.setAttribute("aria-label", "A Veltron está a pensar");

  const avatar = document.createElement("div");
  avatar.className = "mensagem-avatar mensagem-avatar--assistente";
  avatar.textContent = "V";
  avatar.setAttribute("aria-hidden", "true");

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
  contador.classList.toggle("alerta", tamanho >= 1800);
}

// Bloqueia ou liberta a caixa enquanto esperamos a resposta.
function definirOcupado(ocupado) {
  caixa.disabled = ocupado;
  botao.disabled = ocupado;
  if (!ocupado) caixa.focus();
}

let controladorAtual = null;

async function enviarMensagem(textoOpcional) {
  const texto = (textoOpcional ?? caixa.value).trim();
  if (texto === "" || controladorAtual) return;

  sugestoes.classList.add("oculto");
  adicionarMensagem(texto, "utilizador");
  caixa.value = "";
  caixa.style.height = "auto";
  atualizarContador();
  definirOcupado(true);

  const controlador = new AbortController();
  controladorAtual = controlador;
  const aviso = adicionarIndicadorPensando();
  let balaoResposta = null;
  let linhaResposta = null;
  let textoAcumulado = "";

  try {
    const resposta = await fetch("/api/chat/stream", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ mensagem: texto }),
      signal: controlador.signal,
    });

    if (!resposta.ok) {
      const dados = await resposta.json().catch(() => ({}));
      aviso.remove();
      adicionarMensagem(dados.erro || "Algo correu mal.", "erro");
      return;
    }

    if (!resposta.body) {
      aviso.remove();
      adicionarMensagem("O servidor não devolveu resposta.", "erro");
      return;
    }

    const leitor = resposta.body.getReader();
    const descodificador = new TextDecoder();
    let buffer = "";
    let erroDoStream = null;

    const processarLinha = (linha) => {
      const limpa = linha.trim();
      if (!limpa.startsWith("data:")) return;

      let evento;
      try {
        evento = JSON.parse(limpa.slice(5).trim());
      } catch {
        return;
      }

      if (evento.erro) {
        erroDoStream = evento.erro;
        return;
      }

      if (evento.pedaco) {
        textoAcumulado += evento.pedaco;
        if (!balaoResposta && textoAcumulado.trim()) {
          aviso.remove();
          linhaResposta = adicionarMensagem("", "assistente");
          balaoResposta = linhaResposta.querySelector(".mensagem");
        }
        if (balaoResposta) {
          balaoResposta.textContent = textoAcumulado.trimStart();
          listaDeMensagens.scrollTop = listaDeMensagens.scrollHeight;
        }
      }
    };

    while (true) {
      const { done, value } = await leitor.read();
      if (done) break;
      buffer += descodificador.decode(value, { stream: true });
      const linhas = buffer.split(/\r?\n/);
      buffer = linhas.pop() ?? "";
      for (const linha of linhas) {
        processarLinha(linha);
      }
    }

    if (buffer) {
      processarLinha(buffer);
    }

    if (erroDoStream) {
      aviso.remove();
      if (linhaResposta && !balaoResposta?.textContent.trim()) {
        linhaResposta.remove();
      }
      adicionarMensagem(erroDoStream, "erro");
    } else if (!balaoResposta || !balaoResposta.textContent.trim()) {
      aviso.remove();
      linhaResposta?.remove();
      adicionarMensagem("A IA não devolveu nenhuma resposta.", "erro");
    } else {
      balaoResposta.textContent = balaoResposta.textContent.trim();
    }
  } catch (erro) {
    aviso.remove();
    if (erro?.name === "AbortError") return;
    if (linhaResposta && !balaoResposta?.textContent.trim()) {
      linhaResposta.remove();
    }
    adicionarMensagem(
      balaoResposta?.textContent.trim()
        ? "A ligação foi interrompida a meio da resposta."
        : "Não consegui falar com o servidor. Ele está ligado?",
      "erro"
    );
  } finally {
    if (controladorAtual === controlador) {
      controladorAtual = null;
      definirOcupado(false);
    }
  }
}

function aplicarTema(tema) {
  document.documentElement.setAttribute("data-tema", tema);
  try {
    localStorage.setItem("veltron-tema", tema);
  } catch {
    // Ignora se o navegador bloquear localStorage.
  }
}

// Carrega o tema guardado (escuro por defeito).
try {
  const temaGuardado = localStorage.getItem("veltron-tema");
  if (temaGuardado === "claro" || temaGuardado === "escuro") {
    aplicarTema(temaGuardado);
  }
} catch {
  // Ignora.
}

btnTema.addEventListener("click", () => {
  const atual = document.documentElement.getAttribute("data-tema") || "escuro";
  aplicarTema(atual === "escuro" ? "claro" : "escuro");
});

btnLimpar.addEventListener("click", () => {
  if (controladorAtual) {
    controladorAtual.abort();
    controladorAtual = null;
    definirOcupado(false);
  }
  listaDeMensagens.innerHTML = "";
  sugestoes.classList.remove("oculto");
  adicionarMensagem(MENSAGEM_INICIAL, "assistente");
  caixa.focus();
});

sugestoes.addEventListener("click", (evento) => {
  const chip = evento.target.closest(".sugestao-chip");
  if (!chip || caixa.disabled) return;
  const texto = chip.dataset.texto;
  if (texto) enviarMensagem(texto);
});

// Clicar em "Enviar" (ou carregar Enter no botão) envia a mensagem.
formulario.addEventListener("submit", (evento) => {
  evento.preventDefault(); // impede a página de recarregar
  enviarMensagem();
});

// Enter envia. Shift+Enter faz uma linha nova.
caixa.addEventListener("keydown", (evento) => {
  if (evento.key === "Enter" && !evento.shiftKey && !evento.isComposing) {
    evento.preventDefault();
    enviarMensagem();
  }
});

// A caixa cresce conforme escreves mais linhas.
caixa.addEventListener("input", () => {
  caixa.style.height = "auto";
  caixa.style.height = caixa.scrollHeight + "px";
  atualizarContador();
});

adicionarMensagem(MENSAGEM_INICIAL, "assistente");
