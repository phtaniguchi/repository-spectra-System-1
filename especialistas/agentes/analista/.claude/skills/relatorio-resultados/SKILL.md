---
name: relatorio-resultados
description: Como montar o relatório de resultados de um cliente da Spectra. Use no pedido analisar_resultados.
---

# Relatório de resultados

Entrada: `entrada.periodo_dias`, `entrada.meta_leads_mes` (pode faltar) e o contexto do cliente (posts do período,
cérebro da marca, análise aprovada). **Hoje ainda não há métricas conectadas** (Instagram, anúncios).

1. **Comece pelo que falta:** sem métricas na entrada, diga isso na primeira linha e liste quais números a equipe
   precisa trazer (alcance, visitas ao perfil, cliques, mensagens, leads, investimento, CPL) e de onde tirar.
2. **O que dá para ver sem métricas:** quantidade de posts no período, frequência, formatos, temas, posts atrasados
   ou parados em aprovação, aderência ao calendário e à análise.
3. **Meta:** compare com `meta_leads_mes` só se houver número de leads na entrada. Senão, diga que não dá para comparar.
4. **Recomendações:** 3 a 5, concretas, ligadas ao que foi observado. Marque hipóteses como hipóteses.
5. Nunca invente número.

Formato do `resultado` (Markdown):
- `## Dados que faltam`
- `## O que foi publicado`
- `## Leitura`
- `## Recomendações`
