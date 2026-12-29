# SKILL: Depuração (Root Cause Analysis)

Use esta skill quando houver erro, teste a falhar, crash, regressão ou comportamento inesperado.

## Processo em 5 passos

1. **Capturar evidência:** mensagem exata de erro, stack trace, código de saída, entrada e estado observados.
2. **Isolar reprodução:** qual é o menor conjunto de passos/inputs que reproduz o problema de forma consistente?
3. **Localizar a causa raiz:** formular hipóteses objetivas, ler o código envolvido (incluindo alterações recentes) e descartar hipóteses com evidência — não com palpite.
4. **Propor correção mínima:** corrigir a causa subjacente (não apenas mascarar o sintoma com `try/catch` vazio ou fallback silencioso).
5. **Validar e prevenir:** definir o teste que falha antes e passa depois, e sugerir proteção para evitar regressão.

## Formato de resposta

- **Causa raiz:** explicação curta do porquê falha.
- **Evidência:** trecho de log, código ou condição que comprova o diagnóstico.
- **Correção:** mudança exata e mínima.
- **Verificação:** como confirmar que o problema foi resolvido sem quebrar o resto.
- **Prevenção (opcional):** ajuste ou teste para impedir recorrência.

> Se faltar log, stack trace ou ficheiro essencial para confirmar a causa raiz, pede exatamente o dado que falta em vez de adivinhar.
