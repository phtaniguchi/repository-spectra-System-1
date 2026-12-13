---
name: planejar-semana
description: Como planejar a semana da equipe da Spectra a partir das tarefas abertas. Use no pedido planejar_semana.
---

# Planejar a semana

Entrada: `entrada.tarefas_abertas` (título, cliente, data, status) e `hoje`.

1. **Atrasadas primeiro:** tarefa com data antes de `hoje` e não concluída abre o plano, com o atraso em dias.
2. **Dia a dia:** distribua de segunda a sexta da semana de `hoje`, no máximo 5 tarefas por dia. Respeite a data de
   cada tarefa; sem data, encaixe onde houver folga e diga que a data é sugestão.
3. **O que um agente adianta:** marque com "(agente)" o que o Redator, o Estrategista ou o Designer podem preparar
   (post, calendário, briefing, arte, kit visual). O resto é trabalho humano.
4. **Riscos:** cliente com muitas tarefas acumuladas, prazos que batem no mesmo dia, tarefa sem dono claro.
5. Não invente tarefa nem prazo que não esteja na lista.

Formato do `resultado` (Markdown):
- `## Atrasadas`
- `## Segunda (DD/MM)` … `## Sexta (DD/MM)`
- `## Riscos da semana`
- `## O que os agentes podem adiantar`
