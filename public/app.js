// Interface do Veltron. A comunicação com o servidor e o histórico existente
// são preservados; este ficheiro também controla os novos elementos visuais.
const listaDeMensagens = document.getElementById("mensagens");
const formulario = document.getElementById("formulario");
const caixa = document.getElementById("caixa");
const botao = document.getElementById("botao");
const sugestoes = document.getElementById("sugestoes");
const contador = document.getElementById("contador");
const botaoNova = document.getElementById("botaoNova");
const toggleTema = document.getElementById("toggle-tema");
const btnTema = document.getElementById("btn-tema");
const CHAVE_HISTORICO = "assistente:conversa";
const CHAVE_TEMA = "veltron:tema";
let MENSAGEM_INICIAL = "Olá! Sou o Veltron. Em que posso ajudar?";
let historico = [];

try {
  const guardado = localStorage.getItem(CHAVE_HISTORICO);
  if (guardado) {
    const parsed = JSON.parse(guardado);
    if (Array.isArray(parsed)) historico = parsed.filter(m => m && typeof m.texto === "string" && ["utilizador", "assistente"].includes(m.papel));
  }
} catch { historico = []; }

function aplicarTema(tema) {
  const valido = tema === "claro" ? "claro" : "escuro";
  document.documentElement.setAttribute("data-tema", valido);
  toggleTema.checked = valido === "claro";
  try { localStorage.setItem(CHAVE_TEMA, valido); } catch {}
}
try { aplicarTema(localStorage.getItem(CHAVE_TEMA) || "escuro"); } catch { aplicarTema("escuro"); }
toggleTema.addEventListener("change", () => aplicarTema(toggleTema.checked ? "claro" : "escuro"));
btnTema.addEventListener("click", () => aplicarTema(document.documentElement.dataset.tema === "escuro" ? "claro" : "escuro"));

async function carregarInfo() {
  try {
    const res = await fetch("/api/info");
    if (!res.ok) return;
    const dados = await res.json();
    const nome = dados.nome || "Veltron";
    document.title = `${nome} — Assistente pessoal`;
    document.querySelector(".header-info strong").textContent = nome;
    document.querySelector(".perfil strong").textContent = nome;
    MENSAGEM_INICIAL = `Olá! Sou o ${nome}. Em que posso ajudar?`;
    if (historico.length === 0 && listaDeMensagens.children.length <= 1) {
      listaDeMensagens.innerHTML = "";
      adicionarMensagem(MENSAGEM_INICIAL, "assistente");
    }
  } catch { /* O chat continua disponível mesmo se a informação do servidor falhar. */ }
}
function horaAtual() {
  return new Date().toLocaleTimeString("pt-PT", { hour: "2-digit", minute: "2-digit" });
}
function criarFeedback(conteudo) {
  const feedback = document.createElement("div");
  feedback.className = "feedback";
  [["👍", "Gostei"], ["👎", "Não gostei"]].forEach(([icone, titulo]) => {
    const btn = document.createElement("button");
    btn.type = "button"; btn.className = "btn-feedback"; btn.textContent = icone;
    btn.title = titulo; btn.setAttribute("aria-label", titulo);
    btn.addEventListener("click", () => {
      feedback.querySelectorAll("button").forEach(b => b.classList.remove("selecionado"));
      btn.classList.add("selecionado");
    });
    feedback.appendChild(btn);
  });
  conteudo.appendChild(feedback);
}
function adicionarMensagem(texto, tipo) {
  const linha = document.createElement("div");
  linha.className = `mensagem-linha mensagem-linha--${tipo}`;
  const avatar = document.createElement("div");
  avatar.className = `mensagem-avatar mensagem-avatar--${tipo}`;
  avatar.textContent = tipo === "utilizador" ? "Tu" : "V";
  const conteudo = document.createElement("div"); conteudo.className = "mensagem-conteudo";
  const balao = document.createElement("div"); balao.className = `mensagem mensagem--${tipo}`; balao.textContent = texto;
  const meta = document.createElement("div"); meta.className = "mensagem-meta"; meta.textContent = horaAtual();
  conteudo.append(balao, meta);
  if (tipo === "assistente") {
    const copiar = document.createElement("button"); copiar.type = "button"; copiar.className = "btn-copiar"; copiar.textContent = "Copiar";
    copiar.addEventListener("click", async () => {
      try { await navigator.clipboard.writeText(balao.textContent); copiar.textContent = "Copiado!"; }
      catch { copiar.textContent = "Não foi possível copiar"; }
      setTimeout(() => { copiar.textContent = "Copiar"; }, 1600);
    });
    meta.appendChild(copiar);
    criarFeedback(conteudo);
  }
  linha.append(avatar, conteudo); listaDeMensagens.appendChild(linha);
  listaDeMensagens.scrollTop = listaDeMensagens.scrollHeight;
  return linha;
}
function adicionarIndicadorPensando() {
  const linha = document.createElement("div"); linha.className = "mensagem-linha mensagem-linha--assistente";
  const avatar = document.createElement("div"); avatar.className = "mensagem-avatar mensagem-avatar--assistente"; avatar.textContent = "V";
  const balao = document.createElement("div"); balao.className = "mensagem mensagem--assistente mensagem--pensando";
  for (let i = 0; i < 3; i++) { const ponto = document.createElement("span"); ponto.className = "ponto-pensar"; balao.appendChild(ponto); }
  linha.append(avatar, balao); listaDeMensagens.appendChild(linha); listaDeMensagens.scrollTop = listaDeMensagens.scrollHeight;
  return linha;
}
function atualizarContador() { contador.textContent = `${caixa.value.length} / 2000`; }
function definirOcupado(ocupado) { caixa.disabled = ocupado; botao.disabled = ocupado; botaoNova.disabled = ocupado; if (!ocupado) caixa.focus(); }
async function enviarMensagem(textoOpcional) {
  const texto = (textoOpcional ?? caixa.value).trim();
  if (!texto || caixa.disabled) return;
  sugestoes.classList.add("oculto");
  adicionarMensagem(texto, "utilizador");
  caixa.value = ""; caixa.style.height = "auto"; atualizarContador(); definirOcupado(true);
  const aviso = adicionarIndicadorPensando();
  let balaoResposta = null; let linhaResposta = null; let textoAcumulado = "";
  try {
    const resposta = await fetch("/api/chat/stream", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ mensagem: texto, historico: historico.slice(-20) }) });
    if (!resposta.ok) {
      const dados = await resposta.json().catch(() => ({})); aviso.remove(); adicionarMensagem(dados.erro || "Algo correu mal.", "erro"); return;
    }
    const leitor = resposta.body.getReader(); const descodificador = new TextDecoder(); let buffer = "";
    while (true) {
      const { done, value } = await leitor.read(); if (done) break;
      buffer += descodificador.decode(value, { stream: true });
      const linhas = buffer.split(/\r?\n/); buffer = linhas.pop() ?? "";
      for (const linha of linhas) {
        const limpa = linha.trim(); if (!limpa.startsWith("data:")) continue;
        const evento = JSON.parse(limpa.slice(5).trim()); if (evento.erro) throw new Error(evento.erro);
        if (evento.pedaco) {
          textoAcumulado += evento.pedaco;
          if (!balaoResposta) { aviso.remove(); linhaResposta = adicionarMensagem("", "assistente"); balaoResposta = linhaResposta.querySelector(".mensagem"); }
          balaoResposta.textContent = textoAcumulado.trimStart(); listaDeMensagens.scrollTop = listaDeMensagens.scrollHeight;
        }
      }
    }
    if (!balaoResposta && textoAcumulado) { aviso.remove(); adicionarMensagem(textoAcumulado.trim(), "assistente"); }
    historico.push({ papel: "utilizador", texto }, { papel: "assistente", texto: textoAcumulado.trim() });
    try { localStorage.setItem(CHAVE_HISTORICO, JSON.stringify(historico.slice(-100))); } catch {}
  } catch (erro) {
    aviso.remove(); adicionarMensagem(erro.message || "Erro na ligação.", "erro");
  } finally { definirOcupado(false); }
}

carregarInfo();
historico.forEach(m => adicionarMensagem(m.texto, m.papel));
if (historico.length === 0) adicionarMensagem(MENSAGEM_INICIAL, "assistente");
botaoNova.addEventListener("click", () => {
  if (confirm("Apagar a conversa atual?")) {
    historico = []; localStorage.removeItem(CHAVE_HISTORICO); listaDeMensagens.innerHTML = "";
    sugestoes.classList.remove("oculto"); adicionarMensagem(MENSAGEM_INICIAL, "assistente"); caixa.focus();
  }
});
formulario.addEventListener("submit", e => { e.preventDefault(); enviarMensagem(); });
caixa.addEventListener("keydown", e => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); enviarMensagem(); } });
caixa.addEventListener("input", () => { caixa.style.height = "auto"; caixa.style.height = `${Math.min(caixa.scrollHeight, 180)}px`; atualizarContador(); });
sugestoes.querySelectorAll("[data-texto]").forEach(btn => btn.addEventListener("click", () => enviarMensagem(btn.dataset.texto)));
document.getElementById("atalhoBtn").addEventListener("click", () => { sugestoes.classList.toggle("oculto"); });
document.getElementById("anexarBtn").addEventListener("click", () => { alert("O envio de ficheiros ainda não está disponível nesta versão do Veltron."); });
document.getElementById("premiumInfo").addEventListener("click", () => { alert("As funcionalidades Premium estarão disponíveis numa atualização futura."); });
document.getElementById("maisOpcoes").addEventListener("click", () => { alert("Veltron · Assistente pessoal\nVersão atual"); });
document.querySelectorAll(".menu-item[data-acao]").forEach(btn => btn.addEventListener("click", () => {
  const nomes = { conversas: "O histórico atual fica guardado neste navegador. O gestor de várias conversas ainda não está disponível.", lembretes: "A área de lembretes será disponibilizada numa atualização futura.", anotacoes: "A área de anotações será disponibilizada numa atualização futura.", configuracoes: "As configurações disponíveis nesta versão incluem a alternância de tema." };
  alert(nomes[btn.dataset.acao]);
}));

const sidebar = document.getElementById("sidebar"); const overlay = document.getElementById("sidebarOverlay");
function fecharSidebar() { sidebar.classList.remove("aberta"); overlay.classList.remove("visivel"); }
document.getElementById("abrirMenu").addEventListener("click", () => { sidebar.classList.add("aberta"); overlay.classList.add("visivel"); });
document.getElementById("fecharMenu").addEventListener("click", fecharSidebar);
overlay.addEventListener("click", fecharSidebar);

const microfone = document.getElementById("microfoneBtn");
const ReconhecimentoVoz = window.SpeechRecognition || window.webkitSpeechRecognition;
if (ReconhecimentoVoz) {
  microfone.addEventListener("click", () => {
    const reconhecimento = new ReconhecimentoVoz(); reconhecimento.lang = "pt-PT"; reconhecimento.interimResults = false;
    microfone.classList.add("selecionado");
    reconhecimento.onresult = e => { caixa.value = `${caixa.value} ${e.results[0][0].transcript}`.trim(); caixa.dispatchEvent(new Event("input")); };
    reconhecimento.onerror = () => alert("Não foi possível reconhecer a voz. Verifica a permissão do microfone.");
    reconhecimento.onend = () => microfone.classList.remove("selecionado"); reconhecimento.start();
  });
} else { microfone.hidden = true; }
