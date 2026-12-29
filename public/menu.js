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

    if (window.veltron?.isDesktop && window.veltron?.atualizarChave) {
      const inputChave = el("input", {
        type: "password",
        placeholder: "Nova GEMINI_API_KEY (AIza...)",
        autocomplete: "off",
        "aria-label": "Nova chave API do Gemini",
      });
      const formChave = el("form", {
        classe: "form-painel",
        onsubmit: async (e) => {
          e.preventDefault();
          const valor = inputChave.value.trim();
          if (!valor) return;
          const res = await window.veltron.atualizarChave(valor);
          if (res?.ok) {
            inputChave.value = "";
            mostrarAviso("Chave API atualizada no cofre seguro.");
          } else {
            mostrarAviso(res?.erro || "Não foi possível guardar a chave.", "erro");
          }
        },
      }, [
        inputChave,
        el("button", { classe: "btn-primario", type: "submit", texto: "Guardar chave" }),
      ]);

      corpo.append(
        el("p", { classe: "painel__titulo-secao", texto: "Cofre de Chave API (Desktop)" }),
        formChave,
        el("div", { classe: "painel__acoes" }, [
          el("button", {
            classe: "btn-perigo",
            type: "button",
            texto: "Remover chave do cofre",
            onclick: async () => {
              const ok = await Veltron.confirmar(
                "Remover chave do cofre",
                "A chave cifrada (chave.bin) será apagada e será pedida novamente ao reiniciar o Veltron.",
                { textoConfirmar: "Remover", perigo: true }
              );
              if (!ok) return;
              await window.veltron.removerChave();
              mostrarAviso("Chave removida do cofre.");
            },
          }),
        ])
      );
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
