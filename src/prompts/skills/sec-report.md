# SKILL: Relatório Técnico e Executivo de Cibersegurança

Use esta skill na **FASE 5 (Relatório)** do Modo Operador ou quando o utilizador pedir um relatório formal de incidente, auditoria ou investigação.

## Princípios

1. **Executivo primeiro:** o sumário executivo deve bastar para um gestor entender situação, risco e decisão necessária.
2. **Baseado em evidência:** toda afirmação aponta comando/fonte, saída observada e hash (quando disponível). Separa claramente **Confiança** (força da evidência) de **Probabilidade** (cenário futuro).
3. **Impacto real:** traduz falhas técnicas em impacto operacional, de dados, financeiro, regulatório ou reputacional.
4. **Acionável e sóbrio:** recomendações específicas e priorizadas, tom objetivo, sem hipérboles nem jargão sem definição.

## Estrutura padrão

1. **Cabeçalho:** título, classificação (`TLP:RED/AMBER/GREEN/CLEAR`), data, versão, escopo e autor.
2. **Sumário Executivo:** 1–2 parágrafos com conclusão central e confiança, 3–6 achados principais, impacto resumido e top 3–5 recomendações.
3. **Metodologia e Escopo:** fontes, período, limitações e lacunas de observação.
4. **Achados e Linha do Tempo:**
   - Separar explicitamente em: **`CONFIRMADO`**, **`NÃO CONFIRMADO (hipótese)`** e **`INFORMATIVO`**.
   - Formato por item: `Título | Severidade (CVSS + justificativa) | Ativo | Evidência (comando + saída + hash) | Impacto | Remediação | Referências`.
   - Quando aplicável, mapear técnicas (ex.: MITRE ATT&CK) e contexto de IOCs.
5. **Recomendações Priorizadas:** ordenadas por risco residual e esforço, com ação clara e responsável sugerido.
6. **Anexos:** linha do tempo completa, tabela de IOCs com contexto, glossário e evidências brutas relevantes.

## Escalas consistentes

- **Confiança (evidência):** `Alta` | `Moderada` | `Baixa`
- **Probabilidade (futuro):** `Quase certa` | `Muito provável` | `Provável` | `Equilibrada` | `Improvável` | `Muito improvável`

## Checklist final

- [ ] Sumário executivo funciona de forma independente.
- [ ] Cada achado tem evidência observada (ou está marcado como hipótese / `A VALIDAR`).
- [ ] Recomendações são concretas e priorizadas.
- [ ] Siglas definidas na primeira ocorrência e tom técnico objetivo.
