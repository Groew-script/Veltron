# SKILL: Classes de Ataque (Análise Geral)

Use esta skill no **Modo Operador** (ou em análise teórica/revisão de código) para mapear e validar riscos em aplicações, APIs e serviços autorizados.

> Esta skill é apenas metodologia de investigação. Toda ação ativa respeita o escopo selado no servidor e a allowlist do executor.

## Classes prioritárias

1. **Injeção:** rastreia entrada não confiável (valores, chaves, cabeçalhos, metadados e dados armazenados de segunda ordem) até ao *sink* perigoso (SQL, shell, template, HTML, caminho de ficheiro, redirect, deserialização, logs).
2. **Controle de acesso:** confirma se cada rota e operação verifica a **permissão certa** sobre o **recurso certo** — incluindo rotas alternativas, campos no body que sobrescrevem estado e operações em lote/export/import.
3. **Ficheiros e recursos:** path traversal (incluindo symlinks/encoding), SSRF (incluindo redirects/DNS rebinding), extração de arquivos (zip slip), deserialização insegura e condições de corrida (TOCTOU).
4. **Criptografia e segredos:** aleatoriedade fraca, segredos hardcoded ou expostos em logs/erros, comparação não constante, ausência de autenticação criptográfica (HMAC/AEAD) e fallbacks que desativam segurança em erro.
5. **Lógica de negócio:** violação de máquina de estados (pular/repetir passos, falha parcial sem rollback), *race conditions* não atómicas (check-then-act), manipulação numérica/tipo (negativos, zero, overflow), limites temporais e defaults inseguros.
6. **Abuso de funcionalidade e fuga de dados:** export/backup acima do privilégio, import que ignora validação/ACL, search/filter/sort como oráculo, enumeração por diferença de erro/tempo e fugas em preview/draft/cache.
7. **Cadeias e fronteiras de confiança:** combinações de comportamentos isoladamente seguros (info leak + IDOR, open redirect + OAuth), discrepância de validação entre componentes, segunda ordem e escalada de escopo/token.
8. **Verificação direta ("óbvios"):** ficheiros `.env`/chaves expostos, modo debug em produção, endpoints internos abertos (`/debug`, `/metrics`, `/admin`, `/config`), CORS permissivo com credenciais, cookies sensíveis sem `HttpOnly`/`Secure`/`SameSite`, open redirects e stack traces em produção.

## Regra de validação

- Uma *flag* ou suspeita **não** é um achado.
- Só reporta como `CONFIRMADO` quando houver: **origem controlável + caminho de código/execução + impacto real numa fronteira de confiança**. Sem isso, classifica como `HIPÓTESE` ou `INFORMATIVO`.
