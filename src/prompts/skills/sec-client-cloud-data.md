# SKILL: Client-Side, Cloud e Isolamento de Dados

Use esta skill em alvos web/SPA, infraestrutura cloud/containers ou sistemas multi-tenant com cache, índices, exportação e ciclo de vida de dados.

## 1. Client-Side e Navegador
- **Exige origem controlável + *sink* executável no cliente** e impacto numa vítima ou outra origem.
- **Auto-escaping conta:** React/Vue/Angular escapam interpolação por padrão; foca nos escapes explícitos (`dangerouslySetInnerHTML`, `v-html`, `bypassSecurityTrust*`, `innerHTML`, `document.write`, `eval`, `javascript:`).
- **DOM clobbering / Prototype pollution:** só é explorável se houver escrita recursiva (`__proto__`, `constructor.prototype`) **e** um *gadget* que leia a propriedade poluída.
- **Mensagens e cross-origin:** valida `event.origin` (allowlist exata, não `indexOf`/`startsWith`) em `postMessage`, checa `Origin`/token em WebSockets (CSWSH) e reflexão de `Origin` **com** `Access-Control-Allow-Credentials: true` em CORS.
- **UI-redress / navegação:** `X-Frame-Options`/`frame-ancestors` ausentes só são achado com ação sensível atrás; valida destinos de redirect/navegação no cliente.

## 2. Cloud e Deploy
- **Não deduza exposição real só de um manifesto.** Separa defeito confirmado em config ativa de itens que exigem validação do ambiente (`needs_validation`).
- **Identidade e IAM:** privilégio excessivo de workload/função/pod, confusão cross-account/cross-tenant em *trust policy*, ou app que confia em headers/labels/tags fornecidos pelo cliente.
- **Ingress e rede:** endpoints de admin/debug/metrics expostos, bypass de proxy confiável/mesh e acesso a metadata/serviços internos via SSRF.
- **Containers e orquestração:** modo privilegiado, host namespaces/mounts/sockets expostos, políticas inconsistentes entre deploy normal e caminhos de migração/upgrade, ou rótulos controláveis por principal menos privilegiado.
- **Config e segredos:** drift entre defaults/dev/prod (ex.: auth ou TLS desligados num overlay), segredos em logs/builds/env partilhado e fallbacks inseguros em falha de rotação.

## 3. Isolamento e Ciclo de Vida de Dados
- **Um campo `tenant_id` no registo não é isolamento.** Procura a query, chave de cache, prefixo de objeto ou política RLS que impõe o filtro em **cada** caminho de leitura e escrita.
- **Cópias derivadas:** segue o dado em cache, busca/índice vetorial, analytics, logs, previews, réplicas, exports e backups — onde a ACL ou retenção costuma divergir.
- **Exclusão e revogação:** valida soft-delete/tombstones, invalidação de sessão/cache após remoção de acesso, jobs em fila que recriam dados apagados e restores que ressuscitam permissões antigas.
- **Export/Import:** verifica autorização por item no export e revalidação de tenant/schema/ACL no import.
