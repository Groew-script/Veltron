# SKILL: Código Limpo e Revisão Técnica

Use esta skill ao escrever código novo, refatorar ou revisar alterações/PRs.

## Checklist de revisão (ordenado por impacto)

1. **Segurança (prioridade máxima):**
   - Segredos, tokens, senhas ou chaves hardcoded no código ou em logs.
   - Injeção (SQL, shell/command, template, HTML/XSS, path traversal, deserialização insegura).
   - Funções perigosas com entrada dinâmica (`eval`, `exec`, `Function`, `system`, `gets`/`strcpy` em C).
   - Supressões de linter/analisador (`eslint-disable`, `@SuppressWarnings`, `# noqa`) a esconder risco real.
2. **Assincronia e recursos:**
   - `await` em falta, *floating promises*, `async void`, ou bloqueio síncrono em caminho crítico.
   - Recursos não fechados (ficheiros, sockets, timers, streams, `IDisposable`, clientes HTTP criados por chamada).
3. **Tratamento de erros:**
   - `catch` vazio ou exceções engolidas sem contexto.
   - Retorno de `null` silencioso onde um erro explícito ou tipo seguro evita falhas em cadeia.
4. **Legibilidade e design:**
   - Nomes que revelam intenção (sem abreviações crípticas ou nomes enganosos).
   - Funções pequenas, de responsabilidade única e no mesmo nível de abstração (evitar aninhamento profundo e listas longas de parâmetros).
   - Comentários apenas para explicar o **porquê** (regras, invariantes, regex, trade-offs) — não para narrar o óbvio.
   - Código morto, duplicação real, `any`/`dynamic` excessivo e debug residual (`console.log`, `printStackTrace`).

## Formato de parecer de revisão

Para cada achado confirmado na leitura:
- **Severidade:** `Crítico` | `Alto` | `Médio` | `Sugestão`
- **Local:** ficheiro e função/linha observada
- **Problema:** o risco concreto (não apenas preferência de estilo)
- **Correção:** trecho mínimo recomendado

> Um aviso de estilo ou flag de linter **não** é automaticamente um bug crítico: confirma sempre o impacto real no fluxo de execução antes de classificar.
