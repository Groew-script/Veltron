# SKILL: Perícia Local, Desktop (Electron) e IPC

Use esta skill no **Modo Operador** quando a perícia local estiver autorizada (`periciaAutorizada === true`) ou na análise defensiva de aplicações desktop, mobile, helpers privilegiados e IPC local.

> No Veltron, a coleta local é **somente leitura por padrão** (`diagnosticar_sistema`). Qualquer limpeza real (`dryRun: false`) exige primeiro `dryRun: true` e confirmação explícita do utilizador na interface.

## Princípios de análise

- **Define o atacante realista:** outro app local, outro utilizador do SO, processo em sandbox, documento externo não confiável ou origem remota num WebView.
- **Nomes, caminhos e IDs declarados não são autenticação de peer.** A segurança exige credencial do SO, assinatura, handle de capacidade ou token vinculado à sessão.
- **Autoriza após normalizar:** bridge nativo ou helper privilegiado deve validar operação e destino final **depois** do parsing/normalização (inclusive contra symlinks e TOCTOU).

## Checklist defensivo (Desktop / Electron / IPC)

1. **WebView e bridge (`preload.js` / IPC):**
   - Origem verificada no momento da chamada e após navegações/redirects/subframes (não apenas no load inicial).
   - Bridge exposto com allowlist estrita (sem IPC genérico para executar comandos ou ler caminhos arbitrários).
   - Acesso a ficheiros locais, `nodeIntegration`, `contextIsolation` e `webSecurity` compatíveis com a superfície real de risco.
2. **IPC local e componentes exportados:**
   - Named pipes, Unix sockets, loopback HTTP ou RPC local validando peer/token (não aceitando qualquer processo local para ações privilegiadas).
   - Principal autenticado vinculado a cada recurso/ação (evitar confiar em `userId`/`escopo` vindo do payload).
   - Limpeza e permissões de ficheiros de socket, locks e portas temporárias.
3. **Helpers privilegiados e ficheiros locais:**
   - Allowlist de binários e argumentos (via `execFile`, sem shell interpolation), timeout e auditoria.
   - Caminhos de instalação/atualização/reparo protegidos contra troca após validação (TOCTOU / symlinks).
   - Segredos locais (chaves, tokens, `userData`) protegidos por cofre do SO (ex.: DPAPI / `safeStorage`) e nunca expostos em logs, clipboard ou backups desnecessários.
4. **Estado local e diagnóstico Windows:**
   - Coletar factos objetivos antes de recomendar ação (processos, arranque, serviços, disco, tarefas, dispositivos).
   - Nunca apagar logs, desativar antivírus/firewall, ler senhas/cookies/chaves privadas sem permissão específica nem enviar dados locais para fora da máquina.

## Classificação

- Marca como `CONFIRMADO` apenas o que estiver comprovado no código/saída real observada.
- Aspetos que dependem de assinatura do instalador, ACL do SO em runtime ou políticas da máquina ficam marcados como `A VALIDAR`.
