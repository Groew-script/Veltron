// electron/main.js
// Casca desktop do Veltron: janela, tray, atalho global, hardening e servidor embutido.

const fs = require("fs");
const path = require("path");
const {
  app,
  BrowserWindow,
  Tray,
  Menu,
  globalShortcut,
  ipcMain,
  session,
  nativeImage,
  dialog,
  shell,
} = require("electron");
const cofre = require("../src/cofre");
const { diagnosticarVozOffline } = require("../src/voz");

const CORES_TEMA = {
  escuro: { color: "#0A0A0A", symbolColor: "#F5F5F5" },
  claro: { color: "#FFFFFF", symbolColor: "#0A0A0A" },
};

function caminhoPreferencias() {
  return path.join(app.getPath("userData"), "veltron.json");
}

function lerPreferencias() {
  try {
    const raw = fs.readFileSync(caminhoPreferencias(), "utf8");
    const dados = JSON.parse(raw);
    return dados && typeof dados === "object" ? dados : {};
  } catch {
    return {};
  }
}

function guardarPreferencias(parcial) {
  try {
    const caminho = caminhoPreferencias();
    const dados = { ...lerPreferencias(), ...parcial };
    fs.writeFileSync(caminho, JSON.stringify(dados, null, 2), "utf8");
  } catch {}
}

function lerTemaGuardado() {
  return lerPreferencias().tema === "claro" ? "claro" : "escuro";
}

function guardarTema(tema) {
  guardarPreferencias({ tema: tema === "claro" ? "claro" : "escuro" });
}

function lerProjetos() {
  const lista = lerPreferencias().projetos;
  if (!Array.isArray(lista)) return [];
  return lista.filter((p) => p && typeof p.id === "string" && typeof p.nome === "string" && typeof p.caminho === "string");
}

function guardarProjetos(lista) {
  guardarPreferencias({ projetos: lista });
}

function sanitizarNomePasta(nome) {
  return String(nome || "")
    .trim()
    .replace(/[<>:"/\\|?*\x00-\x1f]/g, "")
    .replace(/\.+$/g, "")
    .slice(0, 64);
}

let janelaPrincipal = null;
let janelaSetup = null;
let tray = null;
let servidor = null;
let portaServidor = null;
let estaASair = false;

// Garante instância única da aplicação
const instanciaUnica = app.requestSingleInstanceLock();
if (!instanciaUnica) {
  app.quit();
} else {
  app.on("second-instance", () => {
    mostrarJanela();
  });
}

function mostrarJanela() {
  if (!janelaPrincipal || janelaPrincipal.isDestroyed()) return;
  if (janelaPrincipal.isMinimized()) janelaPrincipal.restore();
  janelaPrincipal.show();
  janelaPrincipal.focus();
}

function alternarJanela() {
  if (!janelaPrincipal || janelaPrincipal.isDestroyed()) return;
  if (janelaPrincipal.isVisible() && janelaPrincipal.isFocused()) {
    janelaPrincipal.hide();
  } else {
    mostrarJanela();
  }
}

function carregarIcone() {
  const caminhoIcone = path.join(__dirname, "icon.png");
  const img = nativeImage.createFromPath(caminhoIcone);
  return img.isEmpty() ? undefined : img;
}

function configurarSegurancaSessao(origemLocal) {
  session.defaultSession.setPermissionRequestHandler((_wc, permission, callback) => {
    // Permissões negadas por defeito; apenas "media" permitida (ditado/voz)
    callback(permission === "media");
  });

  session.defaultSession.webRequest.onHeadersReceived((details, callback) => {
    const csp = [
      "default-src 'self'",
      `connect-src 'self' ${origemLocal}`,
      "script-src 'self' 'unsafe-inline'",
      "style-src 'self' 'unsafe-inline'",
      "font-src 'self'",
      "img-src 'self' data:",
      "object-src 'none'",
      "base-uri 'self'",
      "frame-ancestors 'none'",
    ].join("; ");

    callback({
      responseHeaders: {
        ...details.responseHeaders,
        "Content-Security-Policy": [csp],
      },
    });
  });
}

function iniciarServidorEmbutido() {
  return new Promise((resolve, reject) => {
    const expressApp = require("../server");
    servidor = expressApp.listen(0, "127.0.0.1", () => {
      const addr = servidor.address();
      portaServidor = addr && typeof addr === "object" ? addr.port : null;
      if (!portaServidor) {
        return reject(new Error("Não foi possível obter a porta do servidor local."));
      }
      resolve(portaServidor);
    });
    servidor.on("error", reject);
  });
}

function criarJanela(porta) {
  const origemLocal = `http://127.0.0.1:${porta}`;
  const icone = carregarIcone();
  const temaInicial = lerTemaGuardado();
  const paleta = CORES_TEMA[temaInicial] || CORES_TEMA.escuro;

  janelaPrincipal = new BrowserWindow({
    width: 1200,
    height: 800,
    minWidth: 820,
    minHeight: 560,
    show: false,
    title: "Veltron",
    icon: icone,
    backgroundColor: paleta.color,
    titleBarStyle: "hidden",
    titleBarOverlay: {
      color: paleta.color,
      symbolColor: paleta.symbolColor,
      height: 40,
    },
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  janelaPrincipal.once("ready-to-show", () => {
    janelaPrincipal.show();
  });

  // Fechar (X) esconde para o tray em vez de encerrar o processo
  janelaPrincipal.on("close", (evento) => {
    if (!estaASair) {
      evento.preventDefault();
      janelaPrincipal.hide();
    }
  });

  // Bloqueia navegação externa e abertura de novas janelas
  janelaPrincipal.webContents.on("will-navigate", (evento, url) => {
    try {
      const destino = new URL(url);
      if (destino.origin !== origemLocal) {
        evento.preventDefault();
      }
    } catch {
      evento.preventDefault();
    }
  });

  janelaPrincipal.webContents.setWindowOpenHandler(() => ({ action: "deny" }));

  janelaPrincipal.loadURL(origemLocal);
}

function criarTray() {
  const icone = carregarIcone();
  if (!icone) return;

  tray = new Tray(icone.resize({ width: 16, height: 16 }));
  tray.setToolTip("Veltron");

  const atualizarMenu = () => {
    const { openAtLogin } = app.getLoginItemSettings();
    const menu = Menu.buildFromTemplate([
      { label: "Abrir Veltron", click: () => mostrarJanela() },
      {
        label: "Iniciar com o Windows",
        type: "checkbox",
        checked: openAtLogin,
        click: (item) => {
          app.setLoginItemSettings({ openAtLogin: item.checked });
          atualizarMenu();
        },
      },
      { type: "separator" },
      {
        label: "Sair",
        click: () => {
          estaASair = true;
          app.quit();
        },
      },
    ]);
    tray.setContextMenu(menu);
  };

  atualizarMenu();
  tray.on("click", () => mostrarJanela());
}

ipcMain.on("veltron:tema", (_evento, tema) => {
  const paleta = CORES_TEMA[tema];
  if (!paleta) return;
  guardarTema(tema);
  if (!janelaPrincipal || janelaPrincipal.isDestroyed()) return;
  janelaPrincipal.setBackgroundColor(paleta.color);
  if (typeof janelaPrincipal.setTitleBarOverlay === "function") {
    janelaPrincipal.setTitleBarOverlay({
      color: paleta.color,
      symbolColor: paleta.symbolColor,
      height: 40,
    });
  }
});

ipcMain.handle("veltron:versao", () => app.getVersion());
ipcMain.handle("veltron:voz-estado", () => diagnosticarVozOffline());

ipcMain.handle("veltron:atualizar-chave", (_evento, chaveBruta) => {
  try {
    const chave = typeof chaveBruta === "string" ? chaveBruta.trim() : "";
    if (!chave) return { erro: "Insere uma chave válida." };
    cofre.guardarChave(chave);
    process.env.GEMINI_API_KEY = chave;
    return { ok: true };
  } catch (erro) {
    return { erro: erro.message || "Falha ao guardar chave." };
  }
});

ipcMain.handle("veltron:remover-chave", () => {
  const ok = cofre.removerChave();
  delete process.env.GEMINI_API_KEY;
  return { ok };
});

ipcMain.handle("veltron:chave-estado", () => ({
  configurada: Boolean(process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY.trim()),
}));

ipcMain.handle("veltron:projetos-listar", () => lerProjetos());

ipcMain.handle("veltron:projeto-criar", async (_evento, nomeBruto) => {
  const nome = sanitizarNomePasta(nomeBruto);
  if (!nome) return { erro: "Indica um nome válido para a pasta do projeto." };

  const res = await dialog.showOpenDialog(janelaPrincipal || undefined, {
    title: "Escolher onde criar a pasta do projeto",
    buttonLabel: "Criar aqui",
    properties: ["openDirectory", "createDirectory"],
  });
  if (res.canceled || !res.filePaths?.length) return { cancelado: true };

  const destino = path.join(res.filePaths[0], nome);
  try {
    fs.mkdirSync(destino, { recursive: true });
    const projetos = lerProjetos();
    const existente = projetos.find((p) => p.caminho.toLowerCase() === destino.toLowerCase());
    if (existente) return { ok: true, projeto: existente };
    const projeto = {
      id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
      nome,
      caminho: destino,
      criadoEm: Date.now(),
    };
    projetos.unshift(projeto);
    guardarProjetos(projetos.slice(0, 30));
    return { ok: true, projeto };
  } catch (erro) {
    return { erro: erro.message || "Não foi possível criar a pasta do projeto." };
  }
});

ipcMain.handle("veltron:projeto-abrir", async () => {
  const res = await dialog.showOpenDialog(janelaPrincipal || undefined, {
    title: "Selecionar pasta de projeto existente",
    buttonLabel: "Abrir projeto",
    properties: ["openDirectory"],
  });
  if (res.canceled || !res.filePaths?.length) return { cancelado: true };

  const caminho = res.filePaths[0];
  const nome = path.basename(caminho) || caminho;
  const projetos = lerProjetos();
  const existente = projetos.find((p) => p.caminho.toLowerCase() === caminho.toLowerCase());
  if (existente) return { ok: true, projeto: existente };

  const projeto = {
    id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
    nome,
    caminho,
    criadoEm: Date.now(),
  };
  projetos.unshift(projeto);
  guardarProjetos(projetos.slice(0, 30));
  return { ok: true, projeto };
});

ipcMain.handle("veltron:projeto-remover", (_evento, id) => {
  const projetos = lerProjetos().filter((p) => p.id !== id);
  guardarProjetos(projetos);
  return { ok: true, projetos };
});

const REPO_ATUALIZACOES = "Groew-script/Veltron";
const PREFIXO_RELEASE_SEGURA = `https://github.com/${REPO_ATUALIZACOES}/`;

let autoUpdater = null;
let autoUpdateAtivo = false;
let atualizacaoBaixada = false;

function enviarEstadoAtualizacao(dados) {
  if (janelaPrincipal && !janelaPrincipal.isDestroyed()) {
    janelaPrincipal.webContents.send("veltron:atualizacao-estado", dados);
  }
}

function podeAutoAtualizar() {
  return Boolean(app.isPackaged && !process.env.PORTABLE_EXECUTABLE_DIR);
}

function configurarAutoUpdater() {
  if (!podeAutoAtualizar()) return;
  try {
    ({ autoUpdater } = require("electron-updater"));
    autoUpdater.autoDownload = false;
    autoUpdater.autoInstallOnAppQuit = true;
    autoUpdateAtivo = true;

    autoUpdater.on("checking-for-update", () => {
      enviarEstadoAtualizacao({ estado: "verificando" });
    });

    autoUpdater.on("update-available", (info) => {
      const versao = String(info?.version || "").replace(/^v/i, "");
      const url = versao
        ? `${PREFIXO_RELEASE_SEGURA}releases/tag/v${versao}`
        : `${PREFIXO_RELEASE_SEGURA}releases/latest`;
      enviarEstadoAtualizacao({
        estado: "disponivel",
        versao,
        versaoAtual: app.getVersion(),
        url,
        automatico: true,
      });
    });

    autoUpdater.on("update-not-available", () => {
      enviarEstadoAtualizacao({
        estado: "atualizado",
        versaoAtual: app.getVersion(),
      });
    });

    autoUpdater.on("download-progress", (p) => {
      enviarEstadoAtualizacao({
        estado: "descarregando",
        progresso: Math.max(0, Math.min(100, Math.round(p?.percent || 0))),
      });
    });

    autoUpdater.on("update-downloaded", (info) => {
      atualizacaoBaixada = true;
      enviarEstadoAtualizacao({
        estado: "pronto",
        versao: String(info?.version || "").replace(/^v/i, ""),
      });
    });

    autoUpdater.on("error", (erro) => {
      enviarEstadoAtualizacao({
        estado: "erro",
        erro: erro?.message || "Falha ao verificar ou descarregar atualização.",
      });
    });
  } catch (erro) {
    console.warn("autoUpdater indisponível:", erro?.message || erro);
    autoUpdater = null;
    autoUpdateAtivo = false;
  }
}

function compararVersoes(a, b) {
  const pa = String(a || "").replace(/^v/i, "").split(".").map((n) => parseInt(n, 10) || 0);
  const pb = String(b || "").replace(/^v/i, "").split(".").map((n) => parseInt(n, 10) || 0);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const na = pa[i] || 0;
    const nb = pb[i] || 0;
    if (na > nb) return 1;
    if (na < nb) return -1;
  }
  return 0;
}

ipcMain.handle("veltron:verificar-atualizacao", async () => {
  const versaoAtual = app.getVersion();
  if (autoUpdateAtivo && autoUpdater) {
    try {
      const resultado = await autoUpdater.checkForUpdates();
      const remota = String(resultado?.updateInfo?.version || "").replace(/^v/i, "");
      if (remota && compararVersoes(remota, versaoAtual) > 0) {
        return {
          disponivel: true,
          versao: remota,
          versaoAtual,
          automatico: true,
          url: `${PREFIXO_RELEASE_SEGURA}releases/tag/v${remota}`,
        };
      }
      return { disponivel: false, versaoAtual, automatico: true };
    } catch {
      return { disponivel: false, versaoAtual, offline: true, automatico: true };
    }
  }

  try {
    const res = await fetch(`https://api.github.com/repos/${REPO_ATUALIZACOES}/releases/latest`, {
      headers: { Accept: "application/vnd.github+json", "User-Agent": `Veltron/${versaoAtual}` },
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) return { disponivel: false, versaoAtual, automatico: false };
    const dados = await res.json();
    const remota = String(dados.tag_name || "").replace(/^v/i, "");
    const url = typeof dados.html_url === "string" && dados.html_url.startsWith(PREFIXO_RELEASE_SEGURA)
      ? dados.html_url
      : `${PREFIXO_RELEASE_SEGURA}releases/latest`;
    if (remota && compararVersoes(remota, versaoAtual) > 0) {
      return { disponivel: true, versao: remota, versaoAtual, url, automatico: false };
    }
    return { disponivel: false, versaoAtual, automatico: false };
  } catch {
    return { disponivel: false, versaoAtual, offline: true, automatico: false };
  }
});

ipcMain.handle("veltron:baixar-atualizacao", async () => {
  if (!autoUpdateAtivo || !autoUpdater) {
    return { ok: false, fallback: true, url: `${PREFIXO_RELEASE_SEGURA}releases/latest` };
  }
  try {
    enviarEstadoAtualizacao({ estado: "descarregando", progresso: 0 });
    await autoUpdater.downloadUpdate();
    return { ok: true };
  } catch (erro) {
    enviarEstadoAtualizacao({
      estado: "erro",
      erro: erro?.message || "Falha ao descarregar atualização.",
    });
    return { ok: false, erro: erro?.message || "Falha ao descarregar atualização." };
  }
});

ipcMain.handle("veltron:instalar-atualizacao", () => {
  if (!autoUpdateAtivo || !autoUpdater || !atualizacaoBaixada) {
    return { ok: false, erro: "Nenhuma atualização descarregada para instalar." };
  }
  estaASair = true;
  autoUpdater.quitAndInstall(false, true);
  return { ok: true };
});

ipcMain.handle("veltron:abrir-atualizacao", async (_evento, url) => {
  const alvo = typeof url === "string" && url.startsWith(PREFIXO_RELEASE_SEGURA)
    ? url
    : `${PREFIXO_RELEASE_SEGURA}releases/latest`;
  await shell.openExternal(alvo);
  return { ok: true };
});

function pedirChaveInicial() {
  return new Promise((resolve, reject) => {
    const icone = carregarIcone();
    let concluido = false;

    janelaSetup = new BrowserWindow({
      width: 480,
      height: 495,
      resizable: false,
      minimizable: false,
      maximizable: false,
      title: "Veltron — Configuração Inicial",
      icon: icone,
      backgroundColor: CORES_TEMA.escuro.color,
      titleBarStyle: "hidden",
      titleBarOverlay: {
        color: CORES_TEMA.escuro.color,
        symbolColor: CORES_TEMA.escuro.symbolColor,
        height: 38,
      },
      webPreferences: {
        preload: path.join(__dirname, "setup-preload.js"),
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: true,
      },
    });

    janelaSetup.setMenuBarVisibility(false);
    janelaSetup.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
    janelaSetup.webContents.on("will-navigate", (evento) => evento.preventDefault());

    ipcMain.removeHandler("veltron:guardar-chave");
    ipcMain.handle("veltron:guardar-chave", (_evento, chaveBruta) => {
      try {
        const chave = typeof chaveBruta === "string" ? chaveBruta.trim() : "";
        if (!chave) return { erro: "Insere uma chave válida." };
        cofre.guardarChave(chave);
        process.env.GEMINI_API_KEY = chave;
        concluido = true;
        if (janelaSetup && !janelaSetup.isDestroyed()) janelaSetup.close();
        resolve(true);
        return { ok: true };
      } catch (erro) {
        return { erro: erro.message || "Falha ao cifrar chave." };
      }
    });

    janelaSetup.on("closed", () => {
      janelaSetup = null;
      if (!concluido) {
        reject(new Error("Configuração da chave cancelada pelo utilizador."));
      }
    });

    janelaSetup.loadFile(path.join(__dirname, "setup.html"));
  });
}

app.whenReady().then(async () => {
  if (!instanciaUnica) return;

  try {
    // Carrega chave do cofre (DPAPI) antes de importar o servidor Express
    if (!process.env.GEMINI_API_KEY) {
      const chaveSalva = cofre.carregarChave();
      if (chaveSalva) {
        process.env.GEMINI_API_KEY = chaveSalva;
      }
    }
    if (!process.env.GEMINI_API_KEY) {
      await pedirChaveInicial();
    }

    const porta = await iniciarServidorEmbutido();
    configurarSegurancaSessao(`http://127.0.0.1:${porta}`);
    configurarAutoUpdater();
    criarJanela(porta);
    criarTray();

    globalShortcut.register("Alt+Space", () => {
      alternarJanela();
    });
  } catch (erro) {
    console.error("Falha ao iniciar Veltron Desktop:", erro);
    estaASair = true;
    app.quit();
  }
});

app.on("before-quit", () => {
  estaASair = true;
});

app.on("will-quit", () => {
  globalShortcut.unregisterAll();
  if (servidor) {
    servidor.close();
    servidor = null;
  }
});

app.on("window-all-closed", () => {
  // Mantém residente no tray no Windows/Linux; só sai explicitamente pelo menu Sair
});
