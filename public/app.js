// Interface do Veltron. A comunicação com o servidor e o histórico existente
// são preservados; este ficheiro também controla os novos elementos visuais.
const listaDeMensagens = document.getElementById("mensagens");
const formulario = document.getElementById("formulario");
const caixa = document.getElementById("caixa");
const botao = document.getElementById("botao");
const sugestoes = document.getElementById("sugestoes");
const contador = document.getElementById("contador");
const botaoNova = document.getElementById("botaoNova");
const listaConversasSidebar = document.getElementById("listaConversasSidebar");
const CHAVE_HISTORICO = "assistente:conversa";
const CHAVE_TEMA = "veltron:tema";
const CHAVE_CONVERSAS = "veltron:conversas";
const CHAVE_CONFIG = "veltron:config";
const TITULO_PADRAO = "Nova conversa";
const SESSAO_ID = Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
let modoAtual = "assistente";
const evidenceRail = document.getElementById("evidenceRail");
const evidenceRailLista = document.getElementById("evidenceRailLista");
const evidenceCount = document.getElementById("evidenceCount");
const exportarEvidenciasBtn = document.getElementById("exportarEvidenciasBtn");
let achadosSessao = [];

document.body.classList.toggle("is-desktop", Boolean(window.veltron?.isDesktop));

const ARRANQUES_POR_MODO = {
  assistente: {
    titulo: "Como posso ajudar hoje?",
  },
  engenheiro: {
    titulo: "Bancada Veltron — Engenheiro",
  },
  operador: {
    titulo: "Bancada Veltron — Operador",
  },
};

function atualizarArranquesPorModo() {
  if (!sugestoes) return;
  const conjunto = ARRANQUES_POR_MODO[modoAtual] || ARRANQUES_POR_MODO.assistente;
  const titulo = sugestoes.querySelector(".empty-state__titulo");
  if (titulo) titulo.textContent = conjunto.titulo;
}

const titlebarModoBtn = document.getElementById("titlebarModoBtn");
const titlebarModoLabel = document.getElementById("titlebarModoLabel");
const titlebarModoMenu = document.getElementById("titlebarModoMenu");
const composerContexto = document.getElementById("composerContexto");
const composerSkills = document.getElementById("composerSkills");
const listaProjetosSidebar = document.getElementById("listaProjetosSidebar");
const btnNovoProjeto = document.getElementById("btnNovoProjeto");
let escopoTexto = "";
let periciaAutorizada = false;
const skillsOperador = new Set();
let projetosLista = [];
let projetoAtivo = null;
let modosDisponiveis = {
  engenheiro: true,
  operador: Boolean(window.veltron?.isDesktop),
};

const ROTULOS_MODO = {
  assistente: "Conversa",
  engenheiro: "Engenheiro",
  operador: "Operador",
};

function atualizarContextoComposer() {
  if (!composerContexto) return;
  const sufixoModo = modoAtual === "operador"
    ? (periciaAutorizada ? "operador + perícia" : "operador")
    : (modoAtual === "engenheiro" ? "engenheiro" : "conversa");
  if (projetoAtivo) {
    composerContexto.textContent = `Projeto · ${projetoAtivo.nome} · ${sufixoModo}`;
    return;
  }
  if (modoAtual === "operador") {
    const escopo = obterEscopoLista();
    composerContexto.textContent = escopo.length
      ? `Escopo · ${escopo.join(", ")} · ${sufixoModo}`
      : `Local · ${sufixoModo}`;
  } else {
    composerContexto.textContent = `Local · ${sufixoModo}`;
  }
}

function definirModo(novoModo) {
  if (novoModo === "operador" && !modosDisponiveis.operador) return;
  if (novoModo === "engenheiro" && !modosDisponiveis.engenheiro) return;
  const anterior = modoAtual;
  modoAtual = (novoModo === "operador" || novoModo === "engenheiro") ? novoModo : "assistente";
  if (modoAtual === "operador" && anterior !== "operador" && window.veltron?.isDesktop) {
    periciaAutorizada = true;
  }
  sincronizarUIModo();
}

function sincronizarUIModo() {
  document.body.classList.toggle("modo-operador", modoAtual === "operador");
  document.body.classList.toggle("modo-engenheiro", modoAtual === "engenheiro");
  if (titlebarModoLabel) titlebarModoLabel.textContent = ROTULOS_MODO[modoAtual] || "Conversa";
  titlebarModoMenu?.querySelectorAll("button[data-titlebar-modo]").forEach((b) => {
    const m = b.dataset.titlebarModo;
    b.classList.toggle("ativo", m === modoAtual);
    if (m === "operador") b.disabled = !modosDisponiveis.operador;
    if (m === "engenheiro") b.disabled = !modosDisponiveis.engenheiro;
  });
  if (composerSkills) {
    composerSkills.hidden = modoAtual !== "operador";
  }
  atualizarContextoComposer();
  atualizarArranquesPorModo();
}

composerSkills?.querySelectorAll("button[data-skill]").forEach((btn) => {
  btn.addEventListener("click", () => {
    const id = btn.dataset.skill;
    if (!id) return;
    if (skillsOperador.has(id)) {
      skillsOperador.delete(id);
      btn.classList.remove("ativo");
      btn.setAttribute("aria-pressed", "false");
    } else {
      skillsOperador.add(id);
      btn.classList.add("ativo");
      btn.setAttribute("aria-pressed", "true");
    }
  });
});

function renderizarProjetosSidebar() {
  if (!listaProjetosSidebar) return;
  listaProjetosSidebar.innerHTML = "";

  if (!projetosLista.length) {
    const vazio = document.createElement("p");
    vazio.className = "sidebar__projetos-vazio";
    vazio.textContent = "Nenhum projeto aberto.";
    listaProjetosSidebar.appendChild(vazio);
    return;
  }

  projetosLista.forEach((proj) => {
    const item = document.createElement("div");
    item.className = "sidebar-conversa sidebar-projeto";
    if (projetoAtivo && projetoAtivo.id === proj.id) item.classList.add("active");

    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "sidebar-conversa__titulo sidebar-projeto__btn";
    btn.title = proj.caminho;
    btn.innerHTML = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 20h16a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.93a2 2 0 0 1-1.66-.9l-.82-1.2A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13c0 1.1.9 2 2 2Z"/></svg>';
    const nomeSpan = document.createElement("span");
    nomeSpan.className = "sidebar-projeto__nome";
    nomeSpan.textContent = proj.nome;
    btn.appendChild(nomeSpan);
    btn.addEventListener("click", () => {
      projetoAtivo = projetoAtivo && projetoAtivo.id === proj.id ? null : proj;
      renderizarProjetosSidebar();
      atualizarContextoComposer();
    });

    const opcoes = document.createElement("button");
    opcoes.type = "button";
    opcoes.className = "sidebar-conversa__novo";
    opcoes.innerHTML = '<svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><circle cx="5" cy="12" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="19" cy="12" r="2"/></svg>';
    opcoes.title = "Remover projeto da lista";
    opcoes.setAttribute("aria-label", `Remover projeto ${proj.nome}`);
    opcoes.addEventListener("click", async (e) => {
      e.stopPropagation();
      const ok = await confirmarAcao(
        "Remover projeto",
        `Queres remover "${proj.nome}" da lista? A pasta no computador não será apagada.`,
        { textoConfirmar: "Remover", perigo: true }
      );
      if (!ok || !window.veltron?.removerProjeto) return;
      const res = await window.veltron.removerProjeto(proj.id);
      if (res?.ok) {
        projetosLista = res.projetos || [];
        if (projetoAtivo && projetoAtivo.id === proj.id) projetoAtivo = null;
        renderizarProjetosSidebar();
        atualizarContextoComposer();
        mostrarAviso("Projeto removido da lista.");
      }
    });

    item.append(btn, opcoes);
    listaProjetosSidebar.appendChild(item);
  });
}

async function carregarProjetos() {
  if (!window.veltron?.listarProjetos) return;
  try {
    projetosLista = (await window.veltron.listarProjetos()) || [];
    renderizarProjetosSidebar();
  } catch {}
}

function abrirDialogoProjeto() {
  const fundo = document.getElementById("painelFundo");
  const titulo = document.getElementById("painelTitulo");
  const corpo = document.getElementById("painelCorpo");
  if (!fundo || !titulo || !corpo) return;

  titulo.textContent = "Projetos";
  corpo.innerHTML = "";

  const secaoCriar = document.createElement("section");
  secaoCriar.className = "config-secao";
  const labelCriar = document.createElement("p");
  labelCriar.className = "painel__titulo-secao";
  labelCriar.textContent = "Criar novo projeto";
  const cardCriar = document.createElement("div");
  cardCriar.className = "config-card";
  const innerCriar = document.createElement("div");
  innerCriar.className = "config-card__corpo";
  const descCriar = document.createElement("p");
  descCriar.className = "config-card__desc";
  descCriar.textContent = "Indica o nome da pasta e escolhe onde criá-la no teu computador (Documentos, Downloads, etc.).";
  const form = document.createElement("form");
  form.className = "painel__linha";
  const inputNome = document.createElement("input");
  inputNome.type = "text";
  inputNome.placeholder = "Nome do projeto (ex.: meu-app)";
  inputNome.maxLength = 64;
  inputNome.required = true;
  const btnCriar = document.createElement("button");
  btnCriar.type = "submit";
  btnCriar.className = "btn-primario";
  btnCriar.textContent = "Escolher local e criar";
  form.append(inputNome, btnCriar);
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (!window.veltron?.criarProjeto) return;
    btnCriar.disabled = true;
    const res = await window.veltron.criarProjeto(inputNome.value);
    btnCriar.disabled = false;
    if (res?.erro) {
      mostrarAviso(res.erro, "erro");
      return;
    }
    if (res?.ok && res.projeto) {
      await carregarProjetos();
      projetoAtivo = res.projeto;
      renderizarProjetosSidebar();
      atualizarContextoComposer();
      fundo.hidden = true;
      mostrarAviso(`Projeto "${res.projeto.nome}" criado.`);
    }
  });
  innerCriar.append(descCriar, form);
  cardCriar.appendChild(innerCriar);
  secaoCriar.append(labelCriar, cardCriar);

  const secaoAbrir = document.createElement("section");
  secaoAbrir.className = "config-secao";
  const labelAbrir = document.createElement("p");
  labelAbrir.className = "painel__titulo-secao";
  labelAbrir.textContent = "Importar pasta existente";
  const cardAbrir = document.createElement("div");
  cardAbrir.className = "config-card";
  const rowAbrir = document.createElement("div");
  rowAbrir.className = "opcao-config";
  const txtAbrir = document.createElement("span");
  txtAbrir.textContent = "Abrir pasta do computador";
  const subAbrir = document.createElement("small");
  subAbrir.textContent = "Adiciona uma pasta já criada à lista de Projetos.";
  txtAbrir.appendChild(subAbrir);
  const btnAbrir = document.createElement("button");
  btnAbrir.type = "button";
  btnAbrir.className = "btn-ghost";
  btnAbrir.textContent = "Selecionar pasta";
  btnAbrir.addEventListener("click", async () => {
    if (!window.veltron?.abrirProjeto) return;
    const res = await window.veltron.abrirProjeto();
    if (res?.ok && res.projeto) {
      await carregarProjetos();
      projetoAtivo = res.projeto;
      renderizarProjetosSidebar();
      atualizarContextoComposer();
      fundo.hidden = true;
      mostrarAviso(`Projeto "${res.projeto.nome}" adicionado.`);
    }
  });
  rowAbrir.append(txtAbrir, btnAbrir);
  cardAbrir.appendChild(rowAbrir);
  secaoAbrir.append(labelAbrir, cardAbrir);

  corpo.append(secaoCriar, secaoAbrir);
  fundo.hidden = false;
  inputNome.focus();
}

btnNovoProjeto?.addEventListener("click", abrirDialogoProjeto);
carregarProjetos();

const btnAtualizar = document.getElementById("btnAtualizar");
const btnAtualizarTexto = document.getElementById("btnAtualizarTexto");
let urlAtualizacaoDisponivel = null;
let estadoAtualizacao = "idle"; // "idle" | "disponivel" | "descarregando" | "pronto" | "erro"
let versaoAtualizacaoDisponivel = null;
let autoUpdateDisponivel = false;

function aplicarEstadoBotaoAtualizar(dados) {
  if (!btnAtualizar || !dados) return;
  if (dados.estado === "disponivel" && dados.versao) {
    estadoAtualizacao = "disponivel";
    versaoAtualizacaoDisponivel = dados.versao;
    if (dados.url) urlAtualizacaoDisponivel = dados.url;
    if (typeof dados.automatico === "boolean") autoUpdateDisponivel = dados.automatico;
    btnAtualizar.disabled = false;
    if (btnAtualizarTexto) btnAtualizarTexto.textContent = `Atualizar · v${dados.versao}`;
    btnAtualizar.title = autoUpdateDisponivel
      ? `Clica para descarregar e instalar a v${dados.versao} dentro do Veltron`
      : `Nova versão v${dados.versao} disponível (abrir página de download)`;
    btnAtualizar.hidden = false;
  } else if (dados.estado === "descarregando") {
    estadoAtualizacao = "descarregando";
    const pct = Number.isFinite(dados.progresso) ? dados.progresso : 0;
    btnAtualizar.disabled = true;
    if (btnAtualizarTexto) btnAtualizarTexto.textContent = `A baixar · ${pct}%`;
    btnAtualizar.hidden = false;
  } else if (dados.estado === "pronto") {
    estadoAtualizacao = "pronto";
    const v = dados.versao || versaoAtualizacaoDisponivel || "";
    btnAtualizar.disabled = false;
    if (btnAtualizarTexto) btnAtualizarTexto.textContent = v ? `Reiniciar e instalar · v${v}` : "Reiniciar e instalar";
    btnAtualizar.title = "Atualização pronta. Clica para reiniciar e instalar.";
    btnAtualizar.hidden = false;
    mostrarAviso("Atualização descarregada! Clica em 'Reiniciar e instalar'.");
  } else if (dados.estado === "erro") {
    estadoAtualizacao = "erro";
    btnAtualizar.disabled = false;
    if (btnAtualizarTexto) {
      btnAtualizarTexto.textContent = versaoAtualizacaoDisponivel
        ? `Tentar novamente · v${versaoAtualizacaoDisponivel}`
        : "Tentar novamente";
    }
    btnAtualizar.hidden = false;
    if (dados.erro) mostrarAviso(dados.erro, "erro");
  }
}

async function verificarAtualizacaoDesktop() {
  if (!window.veltron?.verificarAtualizacao || !btnAtualizar) return;
  try {
    const res = await window.veltron.verificarAtualizacao();
    if (res?.disponivel && res.versao) {
      aplicarEstadoBotaoAtualizar({
        estado: "disponivel",
        versao: res.versao,
        url: res.url || null,
        automatico: Boolean(res.automatico),
      });
    }
  } catch {}
}

btnAtualizar?.addEventListener("click", async () => {
  if (estadoAtualizacao === "pronto" && window.veltron?.instalarAtualizacao) {
    await window.veltron.instalarAtualizacao();
    return;
  }
  if (autoUpdateDisponivel && window.veltron?.baixarAtualizacao) {
    const res = await window.veltron.baixarAtualizacao();
    if (res?.fallback) {
      window.veltron?.abrirAtualizacao?.(res.url || urlAtualizacaoDisponivel);
    }
    return;
  }
  window.veltron?.abrirAtualizacao?.(urlAtualizacaoDisponivel);
});

if (window.veltron?.isDesktop) {
  window.veltron?.aoEstadoAtualizacao?.(aplicarEstadoBotaoAtualizar);
  verificarAtualizacaoDesktop();
}

function fecharMenuModoTitlebar() {
  if (!titlebarModoMenu || !titlebarModoBtn) return;
  titlebarModoMenu.hidden = true;
  titlebarModoBtn.setAttribute("aria-expanded", "false");
}

titlebarModoBtn?.addEventListener("click", (e) => {
  e.stopPropagation();
  if (!titlebarModoMenu) return;
  const abrir = titlebarModoMenu.hidden;
  titlebarModoMenu.hidden = !abrir;
  titlebarModoBtn.setAttribute("aria-expanded", abrir ? "true" : "false");
});

titlebarModoMenu?.querySelectorAll("button[data-titlebar-modo]").forEach((btn) => {
  btn.addEventListener("click", () => {
    if (btn.disabled) return;
    definirModo(btn.dataset.titlebarModo);
    fecharMenuModoTitlebar();
  });
});

document.addEventListener("click", (e) => {
  if (titlebarModoMenu && !titlebarModoMenu.hidden && !titlebarModoMenu.contains(e.target) && !titlebarModoBtn?.contains(e.target)) {
    fecharMenuModoTitlebar();
  }
});

document.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && titlebarModoMenu && !titlebarModoMenu.hidden) {
    fecharMenuModoTitlebar();
  }
});

function obterEscopoLista() {
  if (!escopoTexto || modoAtual !== "operador") return [];
  return escopoTexto
    .split(/[,\s]+/)
    .map((s) => s.trim())
    .filter(Boolean)
    .slice(0, 50);
}

// ——— Configurações simples (guardadas no navegador) ———
let config = { enterEnvia: true, tamanhoTexto: "medio" };
try {
  const guardada = JSON.parse(localStorage.getItem(CHAVE_CONFIG) || "{}");
  if (typeof guardada.enterEnvia === "boolean") config.enterEnvia = guardada.enterEnvia;
  if (["pequeno", "medio", "grande"].includes(guardada.tamanhoTexto)) config.tamanhoTexto = guardada.tamanhoTexto;
} catch {}
function guardarConfig() {
  try { localStorage.setItem(CHAVE_CONFIG, JSON.stringify(config)); } catch {}
  document.documentElement.setAttribute("data-texto", config.tamanhoTexto);
}
document.documentElement.setAttribute("data-texto", config.tamanhoTexto);

// ——— Conversas: cada conversa tem id, título, mensagens e data da última atividade ———
let conversas = [];
let conversaAtual = null;
let historico = []; // aponta sempre para as mensagens da conversa atual

function criarConversa() {
  return { id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6), titulo: TITULO_PADRAO, mensagens: [], atualizada: Date.now() };
}
function mensagensValidas(lista) {
  return Array.isArray(lista) ? lista.filter(m => m && typeof m.texto === "string" && ["utilizador", "assistente"].includes(m.papel)) : [];
}
try {
  const lidas = JSON.parse(localStorage.getItem(CHAVE_CONVERSAS) || "[]");
  if (Array.isArray(lidas)) {
    conversas = lidas
      .filter(c => c && typeof c.id === "string")
      .map(c => ({ id: c.id, titulo: String(c.titulo || TITULO_PADRAO), mensagens: mensagensValidas(c.mensagens), atualizada: Number(c.atualizada) || 0 }));
  }
} catch { conversas = []; }

// Se existir a conversa da versão antiga, passa a ser a primeira da lista.
try {
  const antiga = mensagensValidas(JSON.parse(localStorage.getItem(CHAVE_HISTORICO) || "[]"));
  if (conversas.length === 0 && antiga.length > 0) {
    const c = criarConversa();
    c.mensagens = antiga;
    c.titulo = antiga[0].texto.slice(0, 40); // o título é a primeira pergunta
    conversas.push(c);
  }
} catch {}

// Ao abrir a página, começamos numa conversa nova e vazia (as outras ficam em "Conversas").
conversaAtual = criarConversa();
historico = conversaAtual.mensagens;

function guardarConversas() {
  // Só entra na lista depois de ter pelo menos uma mensagem.
  if (conversaAtual.mensagens.length > 0 && !conversas.includes(conversaAtual)) conversas.push(conversaAtual);
  if (conversaAtual.titulo === TITULO_PADRAO && conversaAtual.mensagens[0]) {
    conversaAtual.titulo = conversaAtual.mensagens[0].texto.slice(0, 40);
  }
  conversaAtual.atualizada = Date.now();
  conversaAtual.mensagens = conversaAtual.mensagens.slice(-100);
  historico = conversaAtual.mensagens;
  // Guardamos só as 30 conversas mais recentes para não encher o navegador.
  conversas.sort((a, b) => b.atualizada - a.atualizada);
  conversas = conversas.slice(0, 30);
  try { localStorage.setItem(CHAVE_CONVERSAS, JSON.stringify(conversas)); localStorage.removeItem(CHAVE_HISTORICO); } catch {}
  renderizarListaConversasSidebar();
}

function aplicarTema(tema) {
  const valido = tema === "claro" ? "claro" : "escuro";
  document.documentElement.dataset.tema = valido;
  try { localStorage.setItem(CHAVE_TEMA, valido); } catch {}
  window.veltron?.tema?.(valido);
}

(function inicializarTema() {
  const raiz = document.documentElement;
  let salvo = null;
  try { salvo = localStorage.getItem(CHAVE_TEMA); } catch {}
  const prefereClaro = window.matchMedia && window.matchMedia("(prefers-color-scheme: light)").matches;
  const tema = salvo === "claro" || salvo === "escuro" ? salvo : (prefereClaro ? "claro" : "escuro");
  raiz.dataset.tema = tema;
  aplicarTema(tema);
})();

async function carregarInfo() {
  try {
    const res = await fetch("/api/info");
    if (!res.ok) return;
    const dados = await res.json();
    const nome = dados.nome || "Veltron";
    if (Array.isArray(dados.modos)) {
      modosDisponiveis.engenheiro = dados.modos.includes("engenheiro");
      modosDisponiveis.operador = dados.modos.includes("operador");
      if (modoAtual === "operador" && !modosDisponiveis.operador) modoAtual = "assistente";
      if (modoAtual === "engenheiro" && !modosDisponiveis.engenheiro) modoAtual = "assistente";
      sincronizarUIModo();
    }
    document.title = `${nome} — Assistente pessoal`;
    const headerStrong = document.querySelector(".header-info strong");
    if (headerStrong) headerStrong.textContent = nome;
  } catch { /* O chat continua disponível mesmo se a informação do servidor falhar. */ }
}
function horaAtual() {
  return new Date().toLocaleTimeString("pt-PT", { hour: "2-digit", minute: "2-digit" });
}
function criarFeedback(conteudo) {
  const feedback = document.createElement("div");
  feedback.className = "feedback";
  const icones = [
    ['<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 10v12"/><path d="M15 5.88 14 10h5.83a2 2 0 0 1 1.92 2.56l-2.33 8A2 2 0 0 1 17.5 22H4a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2h2.76a2 2 0 0 0 1.79-1.11L12 2a3.13 3.13 0 0 1 3 3.88Z"/></svg>', "Gostei"],
    ['<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M17 14V2"/><path d="M9 18.12 10 14H4.17a2 2 0 0 1-1.92-2.56l2.33-8A2 2 0 0 1 6.5 2H20a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2h-2.76a2 2 0 0 0-1.79 1.11L12 22a3.13 3.13 0 0 1-3-3.88Z"/></svg>', "Não gostei"]
  ];
  icones.forEach(([svg, titulo]) => {
    const btn = document.createElement("button");
    btn.type = "button"; btn.className = "btn-feedback"; btn.innerHTML = svg;
    btn.title = titulo; btn.setAttribute("aria-label", titulo);
    btn.addEventListener("click", () => {
      feedback.querySelectorAll("button").forEach(b => b.classList.remove("selecionado"));
      btn.classList.add("selecionado");
    });
    feedback.appendChild(btn);
  });
  conteudo.appendChild(feedback);
}
function formatarMarkdown(texto) {
  const seguro = texto
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
  return seguro
    .replace(/^#{1,3}\s+(.+)$/gm, "<strong>$1</strong>")
    .replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>")
    .replace(/\*([^*\n]+?)\*/g, "<em>$1</em>")
    .replace(/`([^`\n]+?)`/g, '<code class="inline-code">$1</code>')
    .replace(/\n/g, "<br>");
}
function adicionarMensagem(texto, tipo) {
  const linha = document.createElement("div");
  linha.className = `mensagem-linha mensagem-linha--${tipo}`;
  const avatar = document.createElement("div");
  avatar.className = `mensagem-avatar mensagem-avatar--${tipo}`;
  avatar.textContent = tipo === "utilizador" ? "Tu" : "V";
  const conteudo = document.createElement("div"); conteudo.className = "mensagem-conteudo";
  const balao = document.createElement("div"); balao.className = `mensagem mensagem--${tipo}`;
  if (tipo === "assistente") balao.innerHTML = formatarMarkdown(texto);
  else balao.textContent = texto;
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
  sugestoes.classList.add("oculto");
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
function adicionarFindingCard(dados, referencia) {
  const sev = ["critical", "high", "medium", "low", "info"].includes(dados.severidade) ? dados.severidade : "info";
  const rotulosSev = { critical: "Crítica", high: "Alta", medium: "Média", low: "Baixa", info: "Info" };
  const rotulosEstado = { confirmado: "Confirmado", hipotese: "Hipótese", informativo: "Informativo" };

  const card = document.createElement("article");
  card.className = "finding-card";
  card.dataset.sev = sev;

  const bar = document.createElement("div");
  bar.className = "finding-card__bar";
  bar.setAttribute("aria-hidden", "true");

  const head = document.createElement("header");
  head.className = "finding-card__head";
  const h3 = document.createElement("h3");
  h3.textContent = dados.titulo || "Achado";
  const badge = document.createElement("span");
  badge.className = `sev-badge sev-badge--${sev}`;
  badge.textContent = dados.cvss ? `${rotulosSev[sev]} · ${dados.cvss}` : rotulosSev[sev];
  head.append(h3, badge);

  const meta = document.createElement("p");
  meta.className = "finding-card__meta";
  meta.append("Fonte: ");
  const codeFonte = document.createElement("code");
  codeFonte.textContent = dados.fonte || "local";
  meta.appendChild(codeFonte);

  const ev = document.createElement("pre");
  ev.className = "finding-card__ev";
  ev.textContent = dados.evidencia || "";

  const foot = document.createElement("footer");
  foot.className = "finding-card__foot";
  const dataCurta = dados.quando ? dados.quando.slice(0, 19).replace("T", " ") : "";
  const hashCurto = dados.hash ? dados.hash.slice(0, 12) : "";
  foot.textContent = `${rotulosEstado[dados.estado] || "Informativo"}${dataCurta ? " · " + dataCurta : ""}${hashCurto ? " · sha256:" + hashCurto : ""}`;

  card.append(bar, head, meta, ev, foot);

  const wrap = document.createElement("div");
  wrap.className = "mensagem-linha mensagem-linha--tool";
  wrap.appendChild(card);
  if (referencia && referencia.parentNode === listaDeMensagens) {
    listaDeMensagens.insertBefore(wrap, referencia);
  } else {
    listaDeMensagens.appendChild(wrap);
  }
  listaDeMensagens.scrollTop = listaDeMensagens.scrollHeight;
  achadosSessao.push(dados);
  if (evidenceRailLista) {
    evidenceRailLista.appendChild(card.cloneNode(true));
    if (evidenceCount) evidenceCount.textContent = String(evidenceRailLista.children.length);
    if (evidenceRail) evidenceRail.hidden = false;
    document.body.classList.add("has-findings");
  }
}

function adicionarToolCard({ nome, args, resultado }, referencia) {
  if (nome === "registrar_evidencia" && resultado && !resultado.erro) {
    adicionarFindingCard(resultado, referencia);
    return;
  }
  const temErro = Boolean(resultado?.erro);
  const card = document.createElement("article");
  card.className = `tool-card ${temErro ? "tool-card--failed" : "tool-card--ok"}`;

  const head = document.createElement("header");
  head.className = "tool-card__head";
  const state = document.createElement("span");
  state.className = "tool-card__state";
  state.setAttribute("aria-hidden", "true");
  const bin = document.createElement("code");
  bin.className = "tool-card__bin";
  bin.textContent = nome;
  const status = document.createElement("span");
  status.className = "tool-card__status";
  status.textContent = temErro ? "erro" : "concluído";
  head.append(state, bin, status);

  const cmd = document.createElement("div");
  cmd.className = "tool-card__cmd";
  const cmdCode = document.createElement("code");
  cmdCode.textContent = JSON.stringify(args || {});
  cmd.appendChild(cmdCode);

  const out = document.createElement("pre");
  out.className = "tool-card__out";
  out.textContent = JSON.stringify(resultado, null, 2);

  card.append(head, cmd, out);

  if (
    nome === "limpar_sistema" &&
    args?.script &&
    (resultado?.requerConfirmacao || (resultado?.dryRun === true && !temErro))
  ) {
    const acoes = document.createElement("div");
    acoes.className = "tool-card__acoes";
    const btnConfirmar = document.createElement("button");
    btnConfirmar.type = "button";
    btnConfirmar.className = "btn-confirmar-limpeza";
    btnConfirmar.textContent = `Confirmar e limpar (${args.script})`;
    btnConfirmar.addEventListener("click", async () => {
      btnConfirmar.disabled = true;
      btnConfirmar.textContent = "A limpar...";
      try {
        const res = await fetch("/api/sistema/limpar", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            script: args.script,
            sessaoId: SESSAO_ID,
            periciaAutorizada: true,
          }),
        });
        const dados = await res.json();
        if (!res.ok || dados.erro) {
          card.className = "tool-card tool-card--failed";
          status.textContent = "erro";
          out.textContent = JSON.stringify(dados, null, 2);
          btnConfirmar.textContent = "Falhou";
        } else {
          card.className = "tool-card tool-card--ok";
          status.textContent = "limpeza concluída";
          out.textContent = JSON.stringify(dados, null, 2);
          acoes.remove();
        }
      } catch (e) {
        btnConfirmar.disabled = false;
        btnConfirmar.textContent = `Confirmar e limpar (${args.script})`;
        out.textContent = `Erro na ligação: ${e.message}`;
      }
    });
    acoes.appendChild(btnConfirmar);
    card.appendChild(acoes);
  }

  const wrap = document.createElement("div");
  wrap.className = "mensagem-linha mensagem-linha--tool";
  wrap.appendChild(card);
  if (referencia && referencia.parentNode === listaDeMensagens) {
    listaDeMensagens.insertBefore(wrap, referencia);
  } else {
    listaDeMensagens.appendChild(wrap);
  }
  listaDeMensagens.scrollTop = listaDeMensagens.scrollHeight;
  if (evidenceRailLista) {
    evidenceRailLista.appendChild(card.cloneNode(true));
    if (evidenceCount) evidenceCount.textContent = String(evidenceRailLista.children.length);
    if (evidenceRail) evidenceRail.hidden = false;
    document.body.classList.add("has-findings");
  }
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
  const anexosParaEnviar = anexosContexto;
  anexosContexto = "";
  if (typeof anexosBarra !== "undefined") { anexosBarra.innerHTML = ""; anexosBarra.hidden = true; }
  try {
    const resposta = await fetch("/api/chat/stream", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        mensagem: texto,
        anexos: anexosParaEnviar,
        historico: historico.slice(-20),
        modo: modoAtual,
        skills: modoAtual === "operador" ? Array.from(skillsOperador) : [],
        escopo: obterEscopoLista(),
        sessaoId: SESSAO_ID,
        periciaAutorizada: modoAtual === "operador" && periciaAutorizada,
        projetoCaminho: projetoAtivo?.caminho || "",
        projetoNome: projetoAtivo?.nome || "",
      }),
    });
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
        if (evento.ferramenta) {
          adicionarToolCard(evento.ferramenta, aviso);
        }
        if (evento.pedaco) {
          textoAcumulado += evento.pedaco;
          if (!balaoResposta) { aviso.remove(); linhaResposta = adicionarMensagem("", "assistente"); balaoResposta = linhaResposta.querySelector(".mensagem"); }
          balaoResposta.innerHTML = formatarMarkdown(textoAcumulado.trimStart()); listaDeMensagens.scrollTop = listaDeMensagens.scrollHeight;
        }
      }
    }
    if (!balaoResposta && textoAcumulado) { aviso.remove(); adicionarMensagem(textoAcumulado.trim(), "assistente"); }
    historico.push({ papel: "utilizador", texto }, { papel: "assistente", texto: textoAcumulado.trim() });
    guardarConversas();
  } catch (erro) {
    aviso.remove(); adicionarMensagem(erro.message || "Erro na ligação.", "erro");
  } finally { definirOcupado(false); }
}

// Desenha no ecrã a conversa que está aberta.
function mostrarConversaAtual() {
  listaDeMensagens.innerHTML = "";
  if (historico.length === 0) {
    sugestoes.classList.remove("oculto");
  } else {
    historico.forEach(m => adicionarMensagem(m.texto, m.papel));
    sugestoes.classList.add("oculto");
  }
  renderizarListaConversasSidebar();
}

function renderizarListaConversasSidebar() {
  if (!listaConversasSidebar) return;
  listaConversasSidebar.innerHTML = "";

  const lista = conversas
    .filter(c => c.mensagens.length > 0)
    .sort((a, b) => b.atualizada - a.atualizada);

  lista.forEach((conversa) => {
    const item = document.createElement("div");
    item.className = "sidebar-conversa";
    if (conversa.id === conversaAtual.id) item.classList.add("active");

    const titulo = document.createElement("button");
    titulo.type = "button";
    titulo.className = "sidebar-conversa__titulo";
    titulo.textContent = conversa.titulo;
    titulo.title = conversa.titulo;
    titulo.setAttribute("aria-label", `Abrir conversa: ${conversa.titulo}`);
    titulo.addEventListener("click", () => abrirConversa(conversa.id));

    const opcoes = document.createElement("button");
    opcoes.type = "button";
    opcoes.className = "sidebar-conversa__novo";
    opcoes.innerHTML = '<svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><circle cx="5" cy="12" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="19" cy="12" r="2"/></svg>';
    opcoes.title = "Opções da conversa";
    opcoes.setAttribute("aria-label", `Opções da conversa: ${conversa.titulo}`);
    opcoes.addEventListener("click", async (e) => {
      e.stopPropagation();
      const ok = await confirmarAcao(
        "Eliminar conversa",
        `Queres eliminar "${conversa.titulo}"? Esta ação não pode ser desfeita.`,
        { textoConfirmar: "Eliminar", perigo: true }
      );
      if (!ok) return;
      if (!apagarConversa(conversa.id)) {
        mostrarAviso("Espera o Veltron acabar de responder.", "erro");
      } else {
        mostrarAviso("Conversa eliminada.");
      }
    });

    item.append(titulo, opcoes);
    listaConversasSidebar.appendChild(item);
  });
}
function novaConversa() {
  if (caixa.disabled) return false; // está a responder, espera
  if (conversaAtual.mensagens.length > 0) {
    conversaAtual = criarConversa();
    historico = conversaAtual.mensagens;
  }
  mostrarConversaAtual();
  achadosSessao = [];
  if (evidenceRailLista) evidenceRailLista.innerHTML = "";
  if (evidenceCount) evidenceCount.textContent = "0";
  if (evidenceRail) evidenceRail.hidden = true;
  document.body.classList.remove("has-findings");
  caixa.focus();
  return true;
}
function abrirConversa(id) {
  if (caixa.disabled) return false;
  const alvo = conversas.find(c => c.id === id);
  if (!alvo) return false;
  conversaAtual = alvo;
  historico = alvo.mensagens;
  mostrarConversaAtual();
  return true;
}
function apagarConversa(id) {
  if (caixa.disabled) return false;
  conversas = conversas.filter(c => c.id !== id);
  if (conversaAtual.id === id) { conversaAtual = criarConversa(); historico = conversaAtual.mensagens; mostrarConversaAtual(); }
  try { localStorage.setItem(CHAVE_CONVERSAS, JSON.stringify(conversas)); } catch {}
  return true;
}
function apagarTodasAsConversas() {
  if (caixa.disabled) return false;
  conversas = [];
  conversaAtual = criarConversa(); historico = conversaAtual.mensagens;
  try { localStorage.removeItem(CHAVE_CONVERSAS); localStorage.removeItem(CHAVE_HISTORICO); } catch {}
  mostrarConversaAtual();
  return true;
}

carregarInfo();
mostrarConversaAtual();
exportarEvidenciasBtn?.addEventListener("click", () => {
  if (achadosSessao.length === 0) return;
  const escopo = obterEscopoLista();
  const linhas = [
    "# Relatório de Evidências — Veltron",
    "",
    `- **Data:** ${new Date().toISOString()}`,
    `- **Escopo:** ${escopo.length ? escopo.join(", ") : "(não definido)"}`,
    `- **Total de achados:** ${achadosSessao.length}`,
    "",
  ];
  achadosSessao.forEach((a, i) => {
    linhas.push(`## ${i + 1}. ${a.titulo || "Achado"}`);
    linhas.push(`- **Severidade:** ${a.severidade || "info"}${a.cvss ? ` (CVSS ${a.cvss})` : ""}`);
    linhas.push(`- **Estado:** ${a.estado || "informativo"}`);
    linhas.push(`- **Fonte:** \`${a.fonte || "local"}\``);
    if (a.hash) linhas.push(`- **SHA-256:** \`${a.hash}\``);
    if (a.quando) linhas.push(`- **Registado em:** ${a.quando}`);
    linhas.push("", "```", a.evidencia || "", "```", "");
  });

  const blob = new Blob([linhas.join("\n")], { type: "text/markdown;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `veltron-relatorio-${Date.now()}.md`;
  a.click();
  URL.revokeObjectURL(url);
});

botaoNova.addEventListener("click", () => { novaConversa(); fecharSidebar(); window.Veltron?.fecharPainel?.(); });
formulario.addEventListener("submit", e => { e.preventDefault(); enviarMensagem(); });
caixa.addEventListener("keydown", e => { if (e.key === "Enter" && !e.shiftKey && (config.enterEnvia || e.ctrlKey)) { e.preventDefault(); enviarMensagem(); } });
caixa.addEventListener("input", () => { caixa.style.height = "auto"; caixa.style.height = `${Math.min(caixa.scrollHeight, 180)}px`; atualizarContador(); });
sugestoes.querySelectorAll("[data-texto]").forEach(btn => btn.addEventListener("click", () => enviarMensagem(btn.dataset.texto)));
document.getElementById("atalhoBtn").addEventListener("click", () => { sugestoes.classList.toggle("oculto"); });
const painelFundoEl = document.getElementById("painelFundo");
const painelFecharEl = document.getElementById("painelFechar");
function fecharPopup() {
  if (painelFundoEl) painelFundoEl.hidden = true;
}
painelFecharEl?.addEventListener("click", fecharPopup);
painelFundoEl?.addEventListener("click", (e) => {
  if (e.target === painelFundoEl) fecharPopup();
});
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && painelFundoEl && !painelFundoEl.hidden) fecharPopup();
});

const inputFicheiros = document.createElement("input");
inputFicheiros.type = "file";
inputFicheiros.multiple = true;
inputFicheiros.hidden = true;
document.body.appendChild(inputFicheiros);

const inputPasta = document.createElement("input");
inputPasta.type = "file";
inputPasta.multiple = true;
inputPasta.setAttribute("webkitdirectory", "");
inputPasta.setAttribute("directory", "");
inputPasta.hidden = true;
document.body.appendChild(inputPasta);

const IGNORAR_PASTAS = ["node_modules/", ".git/", "dist/", "build/", ".next/"];
const EXT_BINARIAS = /\.(png|jpe?g|gif|webp|ico|bmp|svgz|mp3|wav|ogg|mp4|webm|avi|mov|woff2?|ttf|eot|otf|exe|dll|so|dylib|bin|class|pyc|o|a|7z|rar|tar|gz)$/i;
let anexosContexto = "";

function carregarScriptExterno(src) {
  return new Promise((resolve, reject) => {
    if (document.querySelector(`script[src="${src}"]`)) return resolve();
    const s = document.createElement("script");
    s.src = src;
    s.onload = resolve;
    s.onerror = () => reject(new Error(`Falha ao carregar ${src}`));
    document.head.appendChild(s);
  });
}

async function extrairTextoPdf(arrayBuffer) {
  await carregarScriptExterno("https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js");
  const pdfjsLib = window.pdfjsLib;
  pdfjsLib.GlobalWorkerOptions.workerSrc = "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js";
  const pdf = await pdfjsLib.getDocument({ data: arrayBuffer }).promise;
  const paginas = [];
  const maxPaginas = Math.min(pdf.numPages, 1000);
  let total = 0;
  for (let i = 1; i <= maxPaginas; i++) {
    const pagina = await pdf.getPage(i);
    const conteudo = await pagina.getTextContent();
    const txt = conteudo.items.map(item => item.str).join(" ");
    paginas.push(txt);
    total += txt.length;
    if (total >= 150000) break;
  }
  return paginas.join("\n");
}

async function extrairTextoZip(arrayBuffer, nomeZip, limiteRestante) {
  await carregarScriptExterno("https://cdnjs.cloudflare.com/ajax/libs/jszip/3.10.1/jszip.min.js");
  const zip = await window.JSZip.loadAsync(arrayBuffer);
  const partesZip = [];
  let chars = 0;

  for (const [caminho, entrada] of Object.entries(zip.files)) {
    if (entrada.dir || IGNORAR_PASTAS.some(p => caminho.includes(p))) continue;
    if (chars >= limiteRestante) break;
    try {
      if (/\.pdf$/i.test(caminho)) {
        const buf = await entrada.async("arraybuffer");
        const txt = (await extrairTextoPdf(buf)).slice(0, 150000);
        if (txt.trim()) {
          chars += txt.length;
          partesZip.push(`--- ${nomeZip}/${caminho} ---\n${txt}`);
        }
      } else if (!EXT_BINARIAS.test(caminho)) {
        const txt = await entrada.async("string");
        if (!txt.includes("\0")) {
          const trecho = txt.slice(0, 150000);
          chars += trecho.length;
          partesZip.push(`--- ${nomeZip}/${caminho} ---\n${trecho}`);
        }
      }
    } catch {}
  }
  return { texto: partesZip.join("\n\n"), chars };
}

const anexarMenu = document.createElement("div");
anexarMenu.className = "anexar-menu";
anexarMenu.hidden = true;
anexarMenu.innerHTML = `
  <button id="btnEscolherFicheiros" class="anexar-menu__item" type="button">
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14.5 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7.5L14.5 2z"/><polyline points="14 2 14 8 20 8"/></svg>
    Selecionar ficheiros
  </button>
  <button id="btnEscolherPasta" class="anexar-menu__item" type="button">
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 20h16a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.93a2 2 0 0 1-1.66-.9l-.82-1.2A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13c0 1.1.9 2 2 2Z"/></svg>
    Selecionar pasta
  </button>
`;
document.body.appendChild(anexarMenu);

function abrirAnexarMenu() {
  const btn = document.getElementById("anexarBtn");
  const rect = btn.getBoundingClientRect();
  anexarMenu.hidden = false;
  anexarMenu.style.left = `${Math.max(12, rect.left)}px`;
  anexarMenu.style.bottom = `${window.innerHeight - rect.top + 8}px`;
  requestAnimationFrame(() => {
    anexarMenu.style.opacity = "1";
    anexarMenu.style.transform = "translateY(0) scale(1)";
  });
}
function fecharAnexarMenu() {
  if (anexarMenu.hidden) return;
  anexarMenu.style.opacity = "0";
  anexarMenu.style.transform = "translateY(6px) scale(0.97)";
  setTimeout(() => { anexarMenu.hidden = true; }, 160);
}

document.getElementById("btnEscolherFicheiros").addEventListener("click", () => { fecharAnexarMenu(); inputFicheiros.click(); });
document.getElementById("btnEscolherPasta").addEventListener("click", () => { fecharAnexarMenu(); inputPasta.click(); });
document.addEventListener("click", (e) => {
  if (!anexarMenu.hidden && !anexarMenu.contains(e.target) && e.target.id !== "anexarBtn" && !e.target.closest("#anexarBtn")) {
    fecharAnexarMenu();
  }
});

async function processarSelecaoArquivos(files) {
  const todos = Array.from(files || []).filter(f => {
    const caminho = f.webkitRelativePath || f.name;
    return !IGNORAR_PASTAS.some(p => caminho.includes(p));
  });
  if (!todos.length) return;

  const legiveis = todos.filter(f => /\.pdf$/i.test(f.name) || /\.zip$/i.test(f.name) || !EXT_BINARIAS.test(f.name)).slice(0, 10);
  const partes = [];
  let totalChars = 0;

  for (const f of legiveis) {
    if (totalChars >= 150000) break;
    const nome = f.webkitRelativePath || f.name;
    try {
      if (/\.pdf$/i.test(f.name)) {
        const texto = await extrairTextoPdf(await f.arrayBuffer());
        const trecho = texto.slice(0, 150000 - totalChars);
        if (trecho.trim()) {
          totalChars += trecho.length;
          partes.push(`--- ${nome} ---\n${trecho}`);
        }
      } else if (/\.zip$/i.test(f.name)) {
        const res = await extrairTextoZip(await f.arrayBuffer(), nome, 150000 - totalChars);
        if (res.texto) {
          totalChars += res.chars;
          partes.push(res.texto);
        }
      } else {
        const texto = await f.text();
        if (!texto.includes("\0")) {
          const trecho = texto.slice(0, 150000 - totalChars);
          totalChars += trecho.length;
          partes.push(`--- ${nome} ---\n${trecho}`);
        }
      }
    } catch {}
  }

  const listaNomes = todos.slice(0, 25).map(f => f.webkitRelativePath || f.name).join(", ");
  anexosContexto = `Contexto do projeto/ficheiros anexados (${todos.length} ficheiro(s): ${listaNomes}):\n\n${partes.join("\n\n")}`;

  const ehPasta = todos.some(f => f.webkitRelativePath && f.webkitRelativePath.includes("/"));
  const tituloChip = ehPasta
    ? `${todos[0].webkitRelativePath.split("/")[0]} (${todos.length} ficheiros)`
    : (todos.length === 1 ? todos[0].name : `${todos.length} ficheiros`);
  mostrarAnexoChip(tituloChip, ehPasta);
  caixa.focus();
}

const anexosBarra = document.createElement("div");
anexosBarra.id = "anexosBarra";
anexosBarra.hidden = true;
anexosBarra.style.cssText = "display:flex;flex-wrap:wrap;gap:8px;flex-basis:100%;width:100%;order:-1;padding:2px 0 8px;";
caixa.parentElement.style.flexWrap = "wrap";
caixa.parentElement.insertBefore(anexosBarra, caixa);
caixa.style.scrollbarWidth = "none";
caixa.style.overflowY = "hidden";

function mostrarAnexoChip(titulo, ehPasta) {
  const icone = ehPasta
    ? `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 20h16a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.93a2 2 0 0 1-1.66-.9l-.82-1.2A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13c0 1.1.9 2 2 2Z"/></svg>`
    : `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14.5 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7.5L14.5 2z"/><polyline points="14 2 14 8 20 8"/></svg>`;
  anexosBarra.innerHTML = `
    <span class="anexo-chip">
      ${icone}
      <span class="anexo-chip__nome">${titulo.replace(/</g, "&lt;")}</span>
      <button type="button" id="removerAnexoBtn" class="anexo-chip__remover" aria-label="Remover anexo">&times;</button>
    </span>`;
  anexosBarra.hidden = false;
  document.getElementById("removerAnexoBtn").addEventListener("click", () => {
    anexosContexto = "";
    anexosBarra.innerHTML = "";
    anexosBarra.hidden = true;
  });
}
inputFicheiros.addEventListener("change", () => { processarSelecaoArquivos(inputFicheiros.files); inputFicheiros.value = ""; });
inputPasta.addEventListener("change", () => { processarSelecaoArquivos(inputPasta.files); inputPasta.value = ""; });

document.getElementById("anexarBtn").addEventListener("click", () => {
  if (anexarMenu.hidden) abrirAnexarMenu();
  else fecharAnexarMenu();
});

function confirmarAcao(titulo, mensagem, opcoes = {}) {
  const fundo = document.getElementById("confirmFundo");
  const elTitulo = document.getElementById("confirmTitulo");
  const elTexto = document.getElementById("confirmTexto");
  const btnOk = document.getElementById("confirmOk");
  const btnCancelar = document.getElementById("confirmCancelar");
  if (!fundo || !elTitulo || !elTexto || !btnOk || !btnCancelar) {
    return Promise.resolve(false);
  }

  elTitulo.textContent = titulo || "Confirmar ação";
  elTexto.textContent = mensagem || "";
  btnOk.textContent = opcoes.textoConfirmar || "Confirmar";
  btnOk.className = opcoes.perigo ? "btn-perigo btn-perigo--solido" : "btn-primario";
  fundo.hidden = false;
  btnCancelar.focus();

  return new Promise((resolver) => {
    function fechar(valor) {
      fundo.hidden = true;
      btnOk.removeEventListener("click", aoOk);
      btnCancelar.removeEventListener("click", aoCancelar);
      fundo.removeEventListener("click", aoFundo);
      document.removeEventListener("keydown", aoEsc);
      resolver(valor);
    }
    function aoOk() { fechar(true); }
    function aoCancelar() { fechar(false); }
    function aoFundo(e) { if (e.target === fundo) fechar(false); }
    function aoEsc(e) { if (e.key === "Escape") fechar(false); }

    btnOk.addEventListener("click", aoOk);
    btnCancelar.addEventListener("click", aoCancelar);
    fundo.addEventListener("click", aoFundo);
    document.addEventListener("keydown", aoEsc);
  });
}

function mostrarAviso(texto, tipo = "info") {
  const avisos = document.getElementById("avisos");
  if (!avisos) return;
  const aviso = document.createElement("div");
  aviso.className = tipo === "erro" ? "aviso aviso--erro" : "aviso";

  const icone = document.createElement("span");
  icone.className = "aviso__icone";
  icone.setAttribute("aria-hidden", "true");
  icone.innerHTML = tipo === "erro"
    ? '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><line x1="12" x2="12" y1="8" y2="12"/><line x1="12" x2="12.01" y1="16" y2="16"/></svg>'
    : '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><path d="M12 16v-4"/><path d="M12 8h.01"/></svg>';

  const msg = document.createElement("span");
  msg.textContent = texto;

  const btnFechar = document.createElement("button");
  btnFechar.type = "button";
  btnFechar.setAttribute("aria-label", "Fechar aviso");
  btnFechar.innerHTML = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg>';
  btnFechar.addEventListener("click", () => aviso.remove());

  aviso.append(icone, msg, btnFechar);
  avisos.appendChild(aviso);
  setTimeout(() => aviso.remove(), 6000);
}

document.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && !anexarMenu.hidden) fecharAnexarMenu();
});

document.getElementById("maisOpcoes").addEventListener("click", () => {
  const fundo = document.getElementById("painelFundo");
  const titulo = document.getElementById("painelTitulo");
  const corpo = document.getElementById("painelCorpo");
  if (!fundo || !titulo || !corpo) return;

  titulo.textContent = "Sobre o Veltron";
  corpo.innerHTML = `
    <div class="sobre-hero">
      <div class="logo" aria-hidden="true">V</div>
      <p class="sobre-hero__desc"><strong>Veltron</strong> é o teu assistente técnico e operacional, com modo Assistente para o dia a dia e modo Operador para análise, auditoria e diagnóstico.</p>
    </div>
    <div class="sobre-meta">
      <span>Versão 2.0</span>
      <span>Ano 2026</span>
      <span>Equipa Veltron</span>
    </div>
    <div class="sobre-grid">
      <div class="sobre-item"><strong>Código & Arquitetura</strong>Lê ficheiros do projeto, explica módulos e revê alterações com segurança.</div>
      <div class="sobre-item"><strong>Modo Operador</strong>Execução controlada por allowlist, escopo no servidor e trilha de auditoria.</div>
      <div class="sobre-item"><strong>Diagnóstico Windows</strong>Verificação somente leitura e limpeza segura com simulação prévia.</div>
      <div class="sobre-item"><strong>Privacidade Local</strong>Conversas, lembretes e anotações guardados localmente no navegador.</div>
    </div>
  `;
  fundo.hidden = false;
});

const sidebar = document.getElementById("sidebar"); const overlay = document.getElementById("sidebarOverlay");
function fecharSidebar() { sidebar.classList.remove("aberta"); overlay.classList.remove("visivel"); }
document.getElementById("abrirMenu")?.addEventListener("click", () => { sidebar.classList.add("aberta"); overlay.classList.add("visivel"); });
document.getElementById("fecharMenu")?.addEventListener("click", fecharSidebar);
overlay.addEventListener("click", fecharSidebar);

const microfone = document.getElementById("microfoneBtn");
const ReconhecimentoVoz = window.SpeechRecognition || window.webkitSpeechRecognition;
if (ReconhecimentoVoz) {
  microfone.addEventListener("click", () => {
    const reconhecimento = new ReconhecimentoVoz(); reconhecimento.lang = "pt-PT"; reconhecimento.interimResults = false;
    microfone.classList.add("selecionado");
    reconhecimento.onresult = e => { caixa.value = `${caixa.value} ${e.results[0][0].transcript}`.trim(); caixa.dispatchEvent(new Event("input")); };
    reconhecimento.onerror = () => mostrarAviso("Não foi possível reconhecer a voz. Verifica a permissão do microfone.", "erro");
    reconhecimento.onend = () => microfone.classList.remove("selecionado"); reconhecimento.start();
  });
} else { microfone.hidden = true; }

// Funções que o menu lateral (menu.js) pode usar.
window.Veltron = {
  listarConversas: () => conversas.filter(c => c.mensagens.length > 0).sort((a, b) => b.atualizada - a.atualizada),
  idAtual: () => conversaAtual.id,
  novaConversa, abrirConversa, apagarConversa, apagarTodasAsConversas,
  config: () => config, guardarConfig, aplicarTema,
  modoAtual: () => modoAtual,
  definirModo,
  obterEscopoTexto: () => escopoTexto,
  definirEscopoTexto: (v) => { escopoTexto = String(v || ""); atualizarContextoComposer(); },
  obterPericia: () => periciaAutorizada,
  definirPericia: (v) => { periciaAutorizada = Boolean(v); atualizarContextoComposer(); },
  fecharSidebar,
  confirmar: confirmarAcao,
  mostrarAviso,
  chaveTema: CHAVE_TEMA,
};
