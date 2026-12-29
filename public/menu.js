// menu.js
// Faz funcionar o menu lateral: Conversas, Lembretes, Anotações e Configurações.
// Tudo fica guardado no teu navegador (localStorage), sem passar pelo servidor.
// Este ficheiro depende do app.js, que cria o objeto "window.Veltron".

(function () {
  const Veltron = window.Veltron;
  if (!Veltron) return; // se o app.js falhou, não fazemos nada

  const CHAVE_LEMBRETES = "veltron:lembretes";
  const CHAVE_NOTAS = "veltron:notas";

  const fundo = document.getElementById("painelFundo");
  const titulo = document.getElementById("painelTitulo");
  const corpo = document.getElementById("painelCorpo");
  const avisos = document.getElementById("avisos");
  let painelAberto = null; // "conversas", "lembretes", "anotacoes" ou "configuracoes"

  // ——— Ajudas pequenas ———

  // Cria um elemento HTML. Usamos textContent (nunca innerHTML) para o texto do
  // utilizador não poder inserir código na página.
  function el(tag, propriedades = {}, filhos = []) {
    const e = document.createElement(tag);
    for (const [chave, valor] of Object.entries(propriedades)) {
      if (chave === "texto") e.textContent = valor;
      else if (chave === "classe") e.className = valor;
      else if (chave.startsWith("on")) e.addEventListener(chave.slice(2), valor);
      else e.setAttribute(chave, valor);
    }
    for (const f of [].concat(filhos)) if (f) e.append(f);
    return e;
  }

  function ler(chave) {
    try {
      const dados = JSON.parse(localStorage.getItem(chave) || "[]");
      return Array.isArray(dados) ? dados : [];
    } catch {
      return [];
    }
  }
  function guardar(chave, lista) {
    try { localStorage.setItem(chave, JSON.stringify(lista)); } catch {}
  }
  function novoId() {
    return Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  }
  function formatarData(ms) {
    return new Date(ms).toLocaleString("pt-PT", { dateStyle: "short", timeStyle: "short" });
  }

  function mostrarAviso(texto, tipo = "info") {
    if (Veltron.mostrarAviso) {
      Veltron.mostrarAviso(texto, tipo);
      return;
    }
    const botaoFechar = el("button", { type: "button", "aria-label": "Fechar aviso", texto: "×" });
    const aviso = el("div", { classe: "aviso" }, [el("span", { texto }), botaoFechar]);
    botaoFechar.addEventListener("click", () => aviso.remove());
    avisos.appendChild(aviso);
    setTimeout(() => aviso.remove(), 6000);
  }

  // ——— Abrir e fechar o painel ———

  function marcarItemAtivo(nome) {
    document.querySelectorAll(".menu-item").forEach((b) => {
      const ativo = nome ? b.dataset.acao === nome : b.id === "botaoNova";
      b.classList.toggle("active", ativo);
    });
  }

  function fecharPainel() {
    fundo.hidden = true;
    painelAberto = null;
    marcarItemAtivo(null);
  }

  function abrirPainel(nome) {
    painelAberto = nome;
    marcarItemAtivo(nome);
    fundo.hidden = false;
    desenharPainel();
  }

  function desenharPainel() {
    corpo.innerHTML = "";
    if (painelAberto === "conversas") desenharConversas();
    else if (painelAberto === "lembretes") desenharLembretes();
    else if (painelAberto === "anotacoes") desenharNotas();
    else if (painelAberto === "auditoria") desenharAuditoria();
    else if (painelAberto === "configuracoes") desenharConfiguracoes();
  }

  // ——— Conversas ———

  function desenharConversas() {
    titulo.textContent = "Conversas";
    const lista = Veltron.listarConversas();

    corpo.append(
      el("div", { classe: "painel__acoes" }, [
        el("button", {
          classe: "btn-primario", type: "button", texto: "＋ Nova conversa",
          onclick: () => { Veltron.novaConversa(); fecharPainel(); },
        }),
      ])
    );

    if (lista.length === 0) {
      corpo.append(el("p", { classe: "painel__vazio", texto: "Ainda não tens conversas guardadas. Escreve uma mensagem ao Veltron para começar." }));
      return;
    }

    for (const c of lista) {
      const atual = c.id === Veltron.idAtual();
      const abrir = el("button", { classe: "item-lista__texto", type: "button" }, [
        el("span", { classe: "item-lista__titulo", texto: c.titulo }),
        el("span", { classe: "item-lista__sub", texto: c.mensagens.length + " mensagens · " + formatarData(c.atualizada) }),
      ]);
      abrir.addEventListener("click", () => {
        if (Veltron.abrirConversa(c.id)) fecharPainel();
        else mostrarAviso("Espera o Veltron acabar de responder.");
      });
      const apagar = el("button", {
        classe: "btn-perigo", type: "button", texto: "Apagar",
        onclick: async () => {
          const ok = await Veltron.confirmar("Apagar conversa", `Queres apagar "${c.titulo}"?`, { textoConfirmar: "Apagar", perigo: true });
          if (!ok) return;
          if (!Veltron.apagarConversa(c.id)) mostrarAviso("Espera o Veltron acabar de responder.", "erro");
          desenharPainel();
        },
      });
      corpo.append(el("div", { classe: "item-lista" + (atual ? " item-lista--atual" : "") }, [abrir, apagar]));
    }
  }

  // ——— Lembretes ———

  function pedirPermissaoDeNotificacoes() {
    // O navegador só deixa pedir isto depois de um clique do utilizador.
    if ("Notification" in window && Notification.permission === "default") {
      Notification.requestPermission().catch(() => {});
    }
  }

  function desenharLembretes() {
    titulo.textContent = "Lembretes";

    const campoTexto = el("input", { type: "text", placeholder: "Do que te queres lembrar?", maxlength: "200", "aria-label": "Texto do lembrete" });
    const campoData = el("input", { type: "datetime-local", "aria-label": "Data e hora (opcional)" });

    function adicionar() {
      const texto = campoTexto.value.trim();
      if (!texto) { campoTexto.focus(); return; }
      let quando = null;
      if (campoData.value) {
        quando = new Date(campoData.value).getTime();
        if (Number.isNaN(quando)) quando = null;
      }
      const lista = ler(CHAVE_LEMBRETES);
      lista.push({ id: novoId(), texto, quando, feito: false, avisado: false });
      guardar(CHAVE_LEMBRETES, lista);
      if (quando) pedirPermissaoDeNotificacoes();
      desenharPainel();
    }
    campoTexto.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); adicionar(); } });

    corpo.append(
      el("div", { classe: "painel__linha" }, [campoTexto]),
      el("div", { classe: "painel__linha" }, [
        campoData,
        el("button", { classe: "btn-primario", type: "button", texto: "Adicionar", onclick: adicionar }),
      ]),
      el("small", { classe: "item-lista__sub", texto: "A data é opcional. Com data, o aviso aparece enquanto o Veltron estiver aberto no navegador." })
    );

    // Primeiro os por fazer (os mais próximos primeiro), depois os feitos.
    const lista = ler(CHAVE_LEMBRETES).sort((a, b) => {
      if (a.feito !== b.feito) return a.feito ? 1 : -1;
      return (a.quando ?? Infinity) - (b.quando ?? Infinity);
    });

    if (lista.length === 0) {
      corpo.append(el("p", { classe: "painel__vazio", texto: "Sem lembretes por agora." }));
      return;
    }

    for (const l of lista) {
      const atrasado = !l.feito && l.quando && l.quando < Date.now();
      const caixa = el("input", { type: "checkbox", "aria-label": "Marcar como feito" });
      caixa.checked = l.feito;
      caixa.addEventListener("change", () => {
        const todos = ler(CHAVE_LEMBRETES);
        const alvo = todos.find((x) => x.id === l.id);
        if (alvo) { alvo.feito = caixa.checked; guardar(CHAVE_LEMBRETES, todos); }
        desenharPainel();
      });
      const apagar = el("button", {
        classe: "btn-perigo", type: "button", texto: "Apagar",
        onclick: () => {
          guardar(CHAVE_LEMBRETES, ler(CHAVE_LEMBRETES).filter((x) => x.id !== l.id));
          desenharPainel();
        },
      });
      const textos = el("div", { classe: "item-lista__texto" }, [
        el("span", { classe: "item-lista__titulo", texto: l.texto }),
        l.quando ? el("span", { classe: "item-lista__sub", texto: (atrasado ? "Atrasado · " : "") + formatarData(l.quando) }) : null,
      ]);
      const classes = "item-lista" + (l.feito ? " item-lista--feito" : "") + (atrasado ? " item-lista--atrasado" : "");
      corpo.append(el("div", { classe: classes }, [caixa, textos, apagar]));
    }
  }

  // De 15 em 15 segundos vê se algum lembrete chegou à hora.
  function verificarLembretes() {
    const lista = ler(CHAVE_LEMBRETES);
    let mudou = false;
    for (const l of lista) {
      if (l.feito || l.avisado || !l.quando || l.quando > Date.now()) continue;
      l.avisado = true;
      mudou = true;
      mostrarAviso("⏰ Lembrete: " + l.texto);
      try {
        if ("Notification" in window && Notification.permission === "granted") {
          new Notification("Veltron · Lembrete", { body: l.texto });
        }
      } catch {}
    }
    if (mudou) {
      guardar(CHAVE_LEMBRETES, lista);
      if (painelAberto === "lembretes") desenharPainel();
    }
  }

  // ——— Anotações ———

  function desenharNotas() {
    titulo.textContent = "Anotações";
    const notas = ler(CHAVE_NOTAS).sort((a, b) => b.atualizada - a.atualizada);

    corpo.append(
      el("div", { classe: "painel__acoes" }, [
        el("button", { classe: "btn-primario", type: "button", texto: "＋ Nova anotação", onclick: () => editarNota(null) }),
      ])
    );

    if (notas.length === 0) {
      corpo.append(el("p", { classe: "painel__vazio", texto: "Ainda não tens anotações." }));
      return;
    }

    for (const n of notas) {
      const abrir = el("button", { classe: "item-lista__texto", type: "button", onclick: () => editarNota(n.id) }, [
        el("span", { classe: "item-lista__titulo", texto: n.titulo || "Sem título" }),
        el("span", { classe: "item-lista__sub", texto: formatarData(n.atualizada) }),
      ]);
      const apagar = el("button", {
        classe: "btn-perigo", type: "button", texto: "Apagar",
        onclick: async () => {
          const ok = await Veltron.confirmar("Apagar anotação", `Queres apagar "${n.titulo || "Sem título"}"?`, { textoConfirmar: "Apagar", perigo: true });
          if (!ok) return;
          guardar(CHAVE_NOTAS, ler(CHAVE_NOTAS).filter((x) => x.id !== n.id));
          desenharPainel();
        },
      });
      corpo.append(el("div", { classe: "item-lista" }, [abrir, apagar]));
    }
  }

  // Ecrã para escrever ou editar uma anotação (id = null cria uma nova).
  function editarNota(id) {
    corpo.innerHTML = "";
    titulo.textContent = id ? "Editar anotação" : "Nova anotação";
    const existente = id ? ler(CHAVE_NOTAS).find((n) => n.id === id) : null;

    const campoTitulo = el("input", { type: "text", placeholder: "Título", maxlength: "80", "aria-label": "Título" });
    const campoTexto = el("textarea", { placeholder: "Escreve aqui a tua anotação...", maxlength: "20000", "aria-label": "Texto da anotação" });
    campoTitulo.value = existente?.titulo ?? "";
    campoTexto.value = existente?.texto ?? "";

    function gravar() {
      const tituloNota = campoTitulo.value.trim();
      const texto = campoTexto.value.trim();
      if (!tituloNota && !texto) { desenharPainel(); return; } // nota vazia: não guardamos
      const lista = ler(CHAVE_NOTAS);
      const alvo = existente ? lista.find((n) => n.id === existente.id) : null;
      const dados = {
        titulo: tituloNota || texto.split("\n")[0].slice(0, 40),
        texto,
        atualizada: Date.now(),
      };
      if (alvo) Object.assign(alvo, dados);
      else lista.push({ id: novoId(), ...dados });
      guardar(CHAVE_NOTAS, lista);
      mostrarAviso("Anotação guardada.");
      desenharPainel();
    }

    corpo.append(
      el("div", { classe: "painel__linha" }, [campoTitulo]),
      campoTexto,
      el("div", { classe: "painel__acoes" }, [
        el("button", { classe: "btn-primario", type: "button", texto: "Guardar", onclick: gravar }),
        el("button", { classe: "btn-ghost", type: "button", texto: "Voltar", onclick: desenharPainel }),
      ])
    );
    campoTitulo.focus();
  }

  // ——— Auditoria ———

  async function desenharAuditoria() {
    titulo.textContent = "Auditoria";
    corpo.append(
      el("div", { classe: "painel__acoes" }, [
        el("button", { classe: "btn-primario", type: "button", texto: "Atualizar", onclick: desenharPainel }),
      ]),
      el("p", { classe: "painel__vazio", texto: "A carregar registos..." })
    );

    try {
      const res = await fetch("/api/auditoria");
      const dados = await res.json();
      if (painelAberto !== "auditoria") return;
      corpo.innerHTML = "";
      corpo.append(
        el("div", { classe: "painel__acoes" }, [
          el("button", { classe: "btn-primario", type: "button", texto: "Atualizar", onclick: desenharPainel }),
        ])
      );
      const registos = Array.isArray(dados.registos) ? dados.registos : [];
      if (registos.length === 0) {
        corpo.append(el("p", { classe: "painel__vazio", texto: "Sem registos de auditoria por agora." }));
        return;
      }
      for (const r of registos) {
        const alvo = r.binario || r.scriptId || r.titulo || r.url || r.tipo || "ação";
        const estado = r.bloqueado ? "BLOQUEADO" : (typeof r.codigo === "number" ? `código ${r.codigo}` : "registado");
        const subPartes = [r.tipo || "evento", estado];
        if (r.quando) subPartes.push(formatarData(r.quando));
        if (r.hash) subPartes.push("sha256:" + String(r.hash).slice(0, 12));
        const item = el("div", { classe: "item-lista" + (r.bloqueado ? " item-lista--atrasado" : "") }, [
          el("div", { classe: "item-lista__texto" }, [
            el("span", { classe: "item-lista__titulo", texto: alvo }),
            el("span", { classe: "item-lista__sub", texto: subPartes.join(" · ") }),
          ]),
        ]);
        corpo.append(item);
      }
    } catch {
      if (painelAberto === "auditoria") {
        corpo.append(el("p", { classe: "painel__vazio", texto: "Não foi possível carregar a auditoria." }));
      }
    }
  }

  // ——— Configurações ———

  function criarSegmento(opcoes, valorAtual, aoEscolher) {
    const grupo = el("div", { classe: "segmento", role: "group" });
    for (const [valor, rotulo] of opcoes) {
      const b = el("button", { type: "button", texto: rotulo, classe: valor === valorAtual ? "ativo" : "" });
      b.addEventListener("click", () => {
        grupo.querySelectorAll("button").forEach((x) => x.classList.remove("ativo"));
        b.classList.add("ativo");
        aoEscolher(valor);
      });
      grupo.append(b);
    }
    return grupo;
  }

  function desenharConfiguracoes() {
    titulo.textContent = "Configurações";
    const config = Veltron.config();

    const temaAtual = document.documentElement.dataset.tema === "claro" ? "claro" : "escuro";
    const caixaEnter = el("input", { type: "checkbox", "aria-label": "Enviar com Enter" });
    caixaEnter.checked = config.enterEnvia;
    caixaEnter.addEventListener("change", () => {
      config.enterEnvia = caixaEnter.checked;
      Veltron.guardarConfig();
    });

    corpo.append(
      el("section", { classe: "config-secao" }, [
        el("p", { classe: "painel__titulo-secao", texto: "Aparência" }),
        el("div", { classe: "config-card" }, [
          el("div", { classe: "opcao-config" }, [
            el("span", {}, [
              "Tema",
              el("small", { texto: "Escolhe entre o modo escuro ou claro." }),
            ]),
            criarSegmento([["escuro", "Escuro"], ["claro", "Claro"]], temaAtual, (v) => Veltron.aplicarTema(v)),
          ]),
          el("div", { classe: "opcao-config" }, [
            el("span", {}, [
              "Tamanho do texto",
              el("small", { texto: "Ajusta o tamanho das mensagens no chat." }),
            ]),
            criarSegmento([["pequeno", "Pequeno"], ["medio", "Médio"], ["grande", "Grande"]], config.tamanhoTexto, (v) => {
              config.tamanhoTexto = v;
              Veltron.guardarConfig();
            }),
          ]),
        ]),
      ]),

      el("section", { classe: "config-secao" }, [
        el("p", { classe: "painel__titulo-secao", texto: "Escrita" }),
        el("div", { classe: "config-card" }, [
          el("label", { classe: "opcao-config opcao-config--interativa" }, [
            el("span", {}, [
              "Enviar com Enter",
              el("small", { texto: "Desligado: Enter muda de linha e envias com Ctrl + Enter." }),
            ]),
            caixaEnter,
          ]),
        ]),
      ]),

      el("section", { classe: "config-secao" }, [
        el("p", { classe: "painel__titulo-secao", texto: "Dados deste navegador" }),
        el("div", { classe: "config-card config-card--perigo" }, [
          el("div", { classe: "config-card__corpo" }, [
            el("div", { classe: "painel__acoes" }, [
              el("button", {
                classe: "btn-perigo", type: "button", texto: "Apagar todas as conversas",
                onclick: async () => {
                  const ok = await Veltron.confirmar("Apagar todas as conversas", "Esta ação remove todo o histórico guardado neste navegador.", { textoConfirmar: "Apagar tudo", perigo: true });
                  if (!ok) return;
                  if (Veltron.apagarTodasAsConversas()) mostrarAviso("Conversas apagadas.");
                  else mostrarAviso("Espera o Veltron acabar de responder.", "erro");
                },
              }),
              el("button", {
                classe: "btn-perigo", type: "button", texto: "Apagar lembretes e anotações",
                onclick: async () => {
                  const ok = await Veltron.confirmar("Apagar lembretes e anotações", "Todos os lembretes e notas guardados neste navegador serão removidos.", { textoConfirmar: "Apagar tudo", perigo: true });
                  if (!ok) return;
                  guardar(CHAVE_LEMBRETES, []);
                  guardar(CHAVE_NOTAS, []);
                  mostrarAviso("Lembretes e anotações apagados.");
                },
              }),
            ]),
            el("small", { classe: "item-lista__sub", texto: "Tudo fica guardado localmente neste navegador. Se limpares os dados do navegador, perdes este histórico." }),
          ]),
        ]),
      ])
    );

    if (window.veltron?.isDesktop) {
      // Secção Modos (movida do rodapé da sidebar para Configurações)
      const modoAtual = Veltron.modoAtual ? Veltron.modoAtual() : "assistente";
      const escopoAtual = Veltron.obterEscopoTexto ? Veltron.obterEscopoTexto() : "";
      const periciaAtual = Veltron.obterPericia ? Veltron.obterPericia() : false;

      const inputEscopo = el("input", {
        type: "text",
        placeholder: "Escopo autorizado (ex.: exemplo.com, 10.0.0.5)",
        "aria-label": "Escopo autorizado",
      });
      inputEscopo.value = escopoAtual;
      inputEscopo.addEventListener("input", () => Veltron.definirEscopoTexto?.(inputEscopo.value));

      const checkPericia = el("input", { type: "checkbox", "aria-label": "Ativar perícia e sistema local" });
      checkPericia.checked = periciaAtual;
      checkPericia.addEventListener("change", () => Veltron.definirPericia?.(checkPericia.checked));

      const extraOperador = el("div", { classe: "config-operador-extra" }, [
        el("div", { classe: "opcao-config" }, [
          el("span", {}, [
            "Escopo autorizado",
            el("small", { texto: "Domínios ou IPs permitidos separados por vírgula." }),
          ]),
        ]),
        el("div", { classe: "config-card__corpo config-card__corpo--compacto" }, [inputEscopo]),
        el("label", { classe: "opcao-config opcao-config--interativa" }, [
          el("span", {}, [
            "Perícia / sistema local",
            el("small", { texto: "Autoriza diagnósticos e ações locais com confirmação." }),
          ]),
          checkPericia,
        ]),
      ]);
      extraOperador.hidden = modoAtual !== "operador";

      const secaoModos = el("section", { classe: "config-secao" }, [
        el("p", { classe: "painel__titulo-secao", texto: "Modo de operação (Desktop)" }),
        el("div", { classe: "config-card" }, [
          el("div", { classe: "opcao-config" }, [
            el("span", {}, [
              "Modo ativo",
              el("small", { texto: "Assistente para conversa diária ou Operador para auditoria." }),
            ]),
            criarSegmento([["assistente", "Conversa"], ["engenheiro", "Engenheiro"], ["operador", "Operador"]], modoAtual, (v) => {
              Veltron.definirModo?.(v);
              extraOperador.hidden = v !== "operador";
              if (Veltron.obterPericia) checkPericia.checked = Boolean(Veltron.obterPericia());
            }),
          ]),
          extraOperador,
        ]),
      ]);

      const firstSecao = corpo.querySelector(".config-secao");
      if (firstSecao && firstSecao.nextSibling) corpo.insertBefore(secaoModos, firstSecao.nextSibling);
      else corpo.append(secaoModos);
    }

    if (window.veltron?.isDesktop && window.veltron?.atualizarChave) {
      const statusBadge = el("span", { classe: "config-chave-status", texto: "A verificar..." });
      const ilustracao = el("div", { classe: "config-chave-ilustracao", "aria-hidden": "true" });
      ilustracao.innerHTML =
        '<svg viewBox="0 0 360 76" width="100%" height="76" fill="none" xmlns="http://www.w3.org/2000/svg">' +
          '<rect x="4" y="10" width="96" height="56" rx="10" fill="var(--bg-elevated)" stroke="var(--border-strong)"/>' +
          '<text x="52" y="34" text-anchor="middle" fill="var(--text)" font-size="11" font-family="var(--font)" font-weight="600">Google AI</text>' +
          '<text x="52" y="50" text-anchor="middle" fill="var(--text-tertiary)" font-size="9.5" font-family="var(--mono)">aistudio.google</text>' +
          '<path d="M106 38H132" stroke="var(--accent)" stroke-width="1.8" stroke-dasharray="3 3"/>' +
          '<path d="M128 33l5 5-5 5" stroke="var(--accent)" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>' +
          '<rect x="138" y="14" width="86" height="48" rx="10" fill="var(--accent-muted)" stroke="var(--accent)"/>' +
          '<text x="181" y="34" text-anchor="middle" fill="var(--accent)" font-size="10.5" font-family="var(--mono)" font-weight="700">AIza...</text>' +
          '<text x="181" y="49" text-anchor="middle" fill="var(--text-secondary)" font-size="9" font-family="var(--font)">Colar abaixo</text>' +
          '<path d="M230 38H254" stroke="var(--accent)" stroke-width="1.8" stroke-dasharray="3 3"/>' +
          '<path d="M250 33l5 5-5 5" stroke="var(--accent)" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>' +
          '<rect x="260" y="10" width="96" height="56" rx="10" fill="var(--bg-elevated)" stroke="var(--border-strong)"/>' +
          '<text x="308" y="34" text-anchor="middle" fill="var(--text)" font-size="11" font-family="var(--font)" font-weight="600">Veltron</text>' +
          '<text x="308" y="50" text-anchor="middle" fill="var(--text-tertiary)" font-size="9.5" font-family="var(--mono)">Cofre DPAPI</text>' +
        '</svg>';

      const inputChave = el("input", {
        type: "password",
        placeholder: "Nova GEMINI_API_KEY (AIza...)",
        autocomplete: "off",
        "aria-label": "Nova chave API do Gemini",
      });
      const toggleVis = el("button", {
        type: "button",
        classe: "config-input-toggle",
        "aria-label": "Mostrar chave",
        title: "Mostrar chave",
        texto: "Mostrar",
        onclick: () => {
          const vis = inputChave.type === "text";
          inputChave.type = vis ? "password" : "text";
          toggleVis.textContent = vis ? "Mostrar" : "Ocultar";
        },
      });
      const inputWrap = el("div", { classe: "config-input-wrap" }, [inputChave, toggleVis]);

      const atualizarEstadoChave = async () => {
        if (!window.veltron?.chaveEstado) { statusBadge.textContent = "Cofre local"; return; }
        try {
          const est = await window.veltron.chaveEstado();
          statusBadge.textContent = est?.configurada ? "Configurada" : "Necessária";
          statusBadge.className = "config-chave-status " + (est?.configurada ? "config-chave-status--ok" : "config-chave-status--aviso");
        } catch {}
      };
      atualizarEstadoChave();

      const formChave = el("form", {
        classe: "config-chave-form",
        onsubmit: async (e) => {
          e.preventDefault();
          const valor = inputChave.value.trim();
          if (!valor) return;
          const res = await window.veltron.atualizarChave(valor);
          if (res?.ok) {
            inputChave.value = "";
            mostrarAviso("Chave API atualizada no cofre seguro.");
            atualizarEstadoChave();
          } else {
            mostrarAviso(res?.erro || "Não foi possível guardar a chave.", "erro");
          }
        },
      }, [
        inputWrap,
        el("div", { classe: "painel__acoes" }, [
          el("button", { classe: "btn-primario", type: "submit", texto: "Guardar chave" }),
          el("button", {
            classe: "btn-perigo",
            type: "button",
            texto: "Remover chave",
            onclick: async () => {
              const ok = await Veltron.confirmar(
                "Remover chave do cofre",
                "A chave cifrada (chave.bin) será apagada e será pedida novamente ao reiniciar o Veltron.",
                { textoConfirmar: "Remover", perigo: true }
              );
              if (!ok) return;
              await window.veltron.removerChave();
              mostrarAviso("Chave removida do cofre.");
              atualizarEstadoChave();
            },
          }),
        ]),
      ]);

      const secaoChave = el("section", { classe: "config-secao" }, [
        el("div", { classe: "config-secao__head" }, [
          el("p", { classe: "painel__titulo-secao", texto: "Chave da API Gemini (Desktop)" }),
          statusBadge,
        ]),
        el("div", { classe: "config-card" }, [
          el("div", { classe: "config-card__corpo" }, [
            ilustracao,
            el("small", { classe: "item-lista__sub", texto: "Sem uma GEMINI_API_KEY válida o Veltron não consegue responder. A chave é cifrada localmente com DPAPI." }),
            formChave,
          ]),
        ]),
      ]);

      const secaoPerigo = corpo.querySelector(".config-card--perigo")?.closest(".config-secao");
      if (secaoPerigo) corpo.insertBefore(secaoChave, secaoPerigo);
      else corpo.append(secaoChave);

      if (window.veltron?.verificarAtualizacao) {
        const versaoTexto = el("small", { texto: "A obter versão..." });
        window.veltron.versao?.().then((v) => {
          versaoTexto.textContent = `Versão instalada: v${v || "2.2.0"}`;
        }).catch(() => { versaoTexto.textContent = "Versão instalada: desconhecida"; });

        let faseBtn = "verificar"; // "verificar" | "baixar" | "instalar" | "abrir"
        let urlFallback = null;

        const btnCheck = el("button", {
          classe: "btn-ghost",
          type: "button",
          texto: "Verificar atualizações",
          onclick: async () => {
            if (faseBtn === "instalar" && window.veltron?.instalarAtualizacao) {
              await window.veltron.instalarAtualizacao();
              return;
            }
            if (faseBtn === "baixar" && window.veltron?.baixarAtualizacao) {
              btnCheck.disabled = true;
              btnCheck.textContent = "A baixar · 0%";
              const r = await window.veltron.baixarAtualizacao();
              if (r?.fallback) {
                btnCheck.disabled = false;
                window.veltron.abrirAtualizacao?.(r.url || urlFallback);
              }
              return;
            }
            if (faseBtn === "abrir") {
              window.veltron.abrirAtualizacao?.(urlFallback);
              return;
            }

            btnCheck.disabled = true;
            btnCheck.textContent = "A verificar...";
            try {
              const res = await window.veltron.verificarAtualizacao();
              if (res?.disponivel && res.versao) {
                urlFallback = res.url || null;
                if (res.automatico && window.veltron?.baixarAtualizacao) {
                  faseBtn = "baixar";
                  btnCheck.disabled = false;
                  btnCheck.textContent = `Atualizar para v${res.versao}`;
                  mostrarAviso(`Nova versão v${res.versao} disponível! Clica para descarregar e instalar.`);
                } else {
                  faseBtn = "abrir";
                  btnCheck.disabled = false;
                  btnCheck.textContent = `Abrir download v${res.versao}`;
                  mostrarAviso(`Nova versão v${res.versao} disponível!`);
                  window.veltron.abrirAtualizacao?.(res.url);
                }
              } else if (res?.offline) {
                mostrarAviso("Sem ligação para verificar atualizações.", "erro");
                btnCheck.disabled = false;
                btnCheck.textContent = "Verificar atualizações";
              } else {
                mostrarAviso(`Já estás na versão mais recente (v${res?.versaoAtual || "2.2.0"}).`);
                btnCheck.disabled = false;
                btnCheck.textContent = "Verificar atualizações";
              }
            } catch {
              mostrarAviso("Não foi possível verificar atualizações.", "erro");
              btnCheck.disabled = false;
              btnCheck.textContent = "Verificar atualizações";
            }
          },
        });

        window.veltron.aoEstadoAtualizacao?.((dados) => {
          if (!dados) return;
          if (dados.estado === "descarregando") {
            btnCheck.disabled = true;
            btnCheck.textContent = `A baixar · ${dados.progresso || 0}%`;
          } else if (dados.estado === "pronto") {
            faseBtn = "instalar";
            btnCheck.disabled = false;
            btnCheck.textContent = "Reiniciar e instalar";
          } else if (dados.estado === "erro") {
            faseBtn = "baixar";
            btnCheck.disabled = false;
            btnCheck.textContent = "Tentar novamente";
          }
        });

        const secaoAtualizacoes = el("section", { classe: "config-secao" }, [
          el("p", { classe: "painel__titulo-secao", texto: "Atualizações (Desktop)" }),
          el("div", { classe: "config-card" }, [
            el("div", { classe: "opcao-config" }, [
              el("span", {}, ["Veltron Desktop", versaoTexto]),
              btnCheck,
            ]),
          ]),
        ]);
        if (secaoPerigo) corpo.insertBefore(secaoAtualizacoes, secaoPerigo);
        else corpo.append(secaoAtualizacoes);
      }
    }
  }

  // ——— Ligações ———

  document.querySelectorAll(".menu-item[data-acao]").forEach((botao) => {
    botao.addEventListener("click", () => {
      Veltron.fecharSidebar();
      abrirPainel(botao.dataset.acao);
    });
  });
  document.getElementById("painelFechar").addEventListener("click", fecharPainel);
  fundo.addEventListener("click", (e) => { if (e.target === fundo) fecharPainel(); }); // clique fora fecha
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && painelAberto) fecharPainel(); });

  Veltron.fecharPainel = fecharPainel;

  verificarLembretes();
  setInterval(verificarLembretes, 15000);
})();
