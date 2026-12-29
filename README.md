# Veltron

> **Versão v2.2.0** — Assistente de segurança, engenharia e estudo estilo bancada de trabalho, com versão **Desktop (Electron)** e versão **Web local de estudo**.

---

## As duas versões

| | Web (Estudo) | Desktop (Electron) |
|---|---|---|
| **Como usar** | `git clone` → `cd veltron` → `npm start` → `http://localhost:3000` | `Veltron Setup.exe` (ou `npm run desktop`) |
| **Modos** | Apenas **Assistente** + leitura restrita à pasta `estudo/` | **Assistente** + **Operador** + **Perícia / Sistema Windows** |
| **Chave API** | Própria do utilizador no ficheiro `.env` | Cifrada localmente via `safeStorage` (DPAPI) |
| **Execução local** | Nunca (sem acesso a `executor.js` nem scripts `.ps1`) | Sim, com allowlist, escopo no servidor, confirmação e auditoria |

> **Aviso (Web):** Inicie sempre o servidor a partir da pasta raiz do projeto (`cd veltron && npm start`), pois `process.cwd()` define a raiz da pasta `estudo/`.

---

## 1. Para utilizadores finais (Desktop)

1. Aceda à secção **Releases** do repositório no GitHub e descarregue o instalador `Veltron Setup 2.2.0.exe` (ou o executável portable `Veltron 2.2.0.exe`).
2. Instale e abra o **Veltron**.
3. Na primeira execução, insira a sua chave da API do Google Gemini (`GEMINI_API_KEY`) no ecrã guiado com ilustração — ela é cifrada com o cofre do sistema operativo (`safeStorage` / DPAPI) e guardada localmente em `userData/chave.bin` (pode atualizá-la ou removê-la a qualquer momento em **Configurações**).
4. Use a secção **Projetos** na sidebar para criar uma nova pasta no computador ou importar uma pasta existente.
5. Quando houver uma nova release no GitHub (com `latest.yml`, `.blockmap` e `Veltron Setup *.exe`), aparecerá o botão **`Atualizar · vX.Y.Z`** na titlebar (e também pode verificar em **Configurações → Atualizações**). Na versão instalada (NSIS), o Veltron **descarrega a atualização dentro da própria app** (`electron-updater`), mostra o progresso em `%` e apresenta o botão **`Reiniciar e instalar`**; na versão portable ou em desenvolvimento, abre a página da release no navegador.
6. Atalho global no Windows: `Alt+Space` para mostrar/ocultar a janela; fechar no `X` minimiza para a bandeja do sistema (tray).

---

## 2. Para desenvolvedores (Web e Desktop em desenvolvimento)

### Pré-requisitos
- **Node.js** 18 ou superior
- Uma chave de API do **Google Gemini** (`GEMINI_API_KEY`)

### Passo a passo
1. Clone e entre na pasta do projeto:
   ```bash
   git clone https://github.com/Groew-script/Veltron.git
   cd veltron
   ```
2. Instale as dependências:
   ```bash
   npm install
   ```
3. (Para a versão Web ou desenvolvimento) Copie `.env.example` para `.env` e adicione a sua chave:
   ```env
   GEMINI_API_KEY=sua_chave_aqui
   ```
4. Execute:
   - **Web (Estudo):** `npm start` → abra `http://localhost:3000` (ou use `INICIAR.bat` no Windows).
   - **Desktop (Electron):** `npm run desktop`.

### Modos disponíveis
- **Conversa / Assistente** (Web e Desktop): conversa, memória local e leitura segura (restrita a `estudo/` na Web; pasta do projeto selecionado em **Projetos** no Desktop).
- **Operador (com Perícia)** (apenas Desktop): ao selecionar **Operador**, ativa automaticamente investigação em fases, escopo selado no servidor, allowlist de binários via `execFile`, proteção SSRF em `ler_url`, registo de evidências com hash SHA-256 no rail lateral (com exportação de relatório em `.md`), estado persistido pelo código em `userData/investigacoes/<id>.json` e **Perícia / Sistema Windows** (`scripts/sistema/` — diagnóstico e limpeza com `-DryRun` obrigatório + confirmação explícita). A permissão de Perícia pode ser desativada manualmente em **Configurações → Modo de operação (Desktop)**.

### Interface e novidades (v2.2.0)
- **Integração automática de Projetos com as ferramentas (Desktop, somente leitura):** ao criar ou selecionar uma pasta em **Projetos**, o caminho é enviado para o servidor (validado como diretório absoluto existente) e passa a ser a `raizLeitura` de `listar_ficheiros` e `ler_ficheiro`, permitindo que o Veltron leia e analise o código do projeto selecionado. A IA ainda não cria nem edita ficheiros dentro do projeto. Na Web continua restrito a `estudo/`.
- **Operador + Perícia unificados no fluxo Desktop:** menu de modos simplificado apenas com **Conversa** e **Operador (com Perícia)** (removidos os placeholders desativados *Engenheiro* e *Perícia*). Ao ativar o modo **Operador**, a perícia local é ligada automaticamente e sincronizada com o estado em **Configurações**.
- **Barra de contexto mais clara:** o composer exibe em tempo real o contexto ativo (`Local · conversa`, `Local · operador + perícia` ou `Projeto · <nome> · operador + perícia`).
- **Correções de estabilidade:** corrigido `ReferenceError` em `adicionarToolCard` (`public/app.js`) ao executar ferramentas no modo Operador e garantidos os builds `dist/` atualizados com a correção dos listeners residuais (`escopoInput` / `modoSegmento`).

---

## 3. Build próprio (gerar `.exe`)

```bash
npm run dist
```

Os pacotes (`NSIS` e `portable`) são gerados na pasta `dist/`. O ficheiro `.env` é excluído automaticamente do empacotamento.

> **Aviso sobre Windows SmartScreen e atualizações:** Enquanto o executável não for assinado com um certificado de assinatura de código (Code Signing), o Windows SmartScreen exibirá um aviso de editor desconhecido na primeira execução. A verificação e o download automático de novas versões são feitos via `electron-updater` + GitHub Releases (`Groew-script/Veltron`), usando os ficheiros `latest.yml`, `Veltron Setup *.exe.blockmap` e `Veltron Setup *.exe` gerados em `dist/`. Em versões portable ou de desenvolvimento, o botão faz fallback para abrir a página oficial da release.

### Voz Offline (Desktop — módulo base)
O módulo [src/voz.js](src/voz.js) já implementa a deteção de modelos e funções base para voz 100% offline no Desktop (exposto via IPC `veltron:voz-estado`), mas **ainda não está ligado à interface** (o botão de microfone no chat usa a `SpeechRecognition` do navegador). Quando os binários e modelos (~200 MB) são colocados em `userData/voz/` ou `voz/`, o módulo reconhece:
- **Wake word:** ficheiro `.ppn` (Porcupine)
- **STT (fala → texto):** `whisper-cli.exe` / `main.exe` + modelo `ggml-*.bin` (`whisper.cpp`)
- **TTS (texto → fala) com barge-in:** `piper.exe` + modelo `.onnx` (`AbortSignal` para interromper a fala)

---

## Estrutura do Projeto

```text
veltron/
├── electron/             # Casca desktop (main.js, preload.js, setup.html, setup-preload.js, icon.png)
├── estudo/               # Sandbox de leitura exclusiva da versão Web
├── public/               # Interface (index.html, style.css, app.js, menu.js)
├── scripts/
│   └── sistema/          # Scripts PowerShell fixos de diagnóstico e limpeza (-DryRun)
├── src/                  # Núcleo e segurança
│   ├── capacidades.js    # Separação Web vs Desktop (!!process.versions.electron)
│   ├── cofre.js          # Cofre de chave API com Electron safeStorage
│   ├── executor.js       # Executor seguro (allowlist, escopo, SSRF, auditoria, estado)
│   ├── ferramentas.js    # Ferramentas de leitura e encaminhamento para o executor
│   ├── historico.js      # Validação e corte do histórico
│   ├── memoria.js        # Memória local persistente
│   ├── modos.js          # Configuração dos modos por capacidades
│   ├── personalidade.js  # Carregamento dos prompts
│   ├── prompts/          # veltron-assistente.md e veltron-operador.md
│   ├── provider.js       # Comunicação, streaming e tool calling async com Gemini
│   └── voz.js            # Voz offline (Porcupine, whisper.cpp, Piper + barge-in)
├── test/                 # Testes automatizados (node --test)
├── server.js             # Servidor Express (127.0.0.1) e endpoints da API
└── package.json          # Dependências, scripts e configuração electron-builder
```

---

## Scripts Disponíveis

- `npm start` — Inicia a versão Web (Estudo) em `http://127.0.0.1:3000`.
- `npm run desktop` — Inicia a versão Desktop no Electron.
- `npm run dist` — Gera o instalador Windows e o executável portable em `dist/`.
- `npm test` — Executa a suíte de testes (`node --test`).
- `npm run check` — Verifica a sintaxe de todos os ficheiros `.js` (`server.js`, `src/`, `public/`, `test/`, `electron/`).

---

## Licença

Distribuído sob a licença **MIT**. Consulte o ficheiro [package.json](package.json).
