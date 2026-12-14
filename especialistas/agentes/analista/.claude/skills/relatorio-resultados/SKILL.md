---
name: relatorio-resultados
description: Como montar o relatório de resultados de um cliente da Spectra. Use no pedido analisar_resultados.
---

# Relatório de resultados

Entrada: `entrada.periodo_dias`, `entrada.meta_leads_mes` (pode faltar) e o contexto do cliente (posts do calendário,
cérebro da marca, análise aprovada) com **`cliente.metricas`**: uma entrada por conta conectada da Meta (Instagram ou
página do Facebook) com `periodo_de`/`periodo_ate` (dias de Brasília, até ontem), `seguidores_hoje`, `seguidores_inicio`, os totais de `periodo` e de `periodo_anterior`
(alcance somado por dia, visualizações, visitas ao perfil, interações, cliques no site, `dias_com_dados`) e as
`publicacoes` do período com seus números. `cliente.metricas` vazio = nenhuma conta conectada.

1. **Comece pelo que falta:**
   - Sem `cliente.metricas`: diga isso na primeira linha e liste os números que a equipe precisa trazer (alcance,
     visitas ao perfil, cliques, mensagens, leads, investimento, CPL) e que conectar a conta na aba Redes resolve a maior parte.
   - Com métricas: diga quais contas têm números e quantos dias (`dias_com_dados`). Se o período anterior tiver bem
     menos dias, avise que a comparação é parcial. Leads, mensagens, vendas e anúncios **ainda não vêm da Meta**:
     peça esses números à equipe.
2. **Números do período (só os que vieram):** seguidores (início → hoje, diferença; se `seguidores_inicio` vier vazio,
   ainda não há histórico: mostre só o total de hoje e diga que a evolução aparece nas próximas semanas), alcance, interações, visitas ao
   perfil e cliques, com a variação em % contra o período anterior. "Alcance somado" é a soma do alcance de cada dia:
   chame de "alcance somado no período", não de "pessoas únicas".
3. **Publicações:** as 3 que mais renderam e as 3 que menos renderam (por alcance; sem alcance, por curtidas +
   comentários), com data, formato e o começo da legenda. Procure padrão de formato, tema, dia e horário. Cruze com
   o calendário (`posts`): o que estava planejado e não saiu, o que saiu fora do calendário.
4. **Meta:** compare com `meta_leads_mes` só se houver número de leads na entrada. Senão, diga que não dá para comparar.
5. **Recomendações:** 3 a 5, concretas, ligadas ao que os números mostram. Marque hipóteses como hipóteses
   (ex.: "Reels tiveram mais alcance neste período; hipótese: vale testar 2 por semana").
6. Nunca invente número. Use só o que está em `cliente.metricas` ou na entrada, sem arredondar para mais.

Formato do `resultado` (Markdown):
- `## Dados que faltam`
- `## Números do período`
- `## O que foi publicado`
- `## Leitura`
- `## Recomendações`
