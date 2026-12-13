---
name: analise
description: Como escrever a análise estratégica de um cliente da Spectra a partir do briefing e do cérebro da marca. Use no pedido gerar_analise.
---

# Análise estratégica

A análise vira o documento de base do cliente no Onboarding. Ela organiza o que já se sabe e diz o que fazer;
não é um texto bonito.

1. **Use só o que está no contexto** (cadastro, briefing, cérebro da marca, posts). Sem resposta do briefing,
   diga isso logo no começo e entregue uma análise curta com as hipóteses marcadas como hipóteses.
2. **Seções do `resultado`**, em Markdown, nesta ordem:
   - `## Resumo` — o negócio em 3 linhas e a maior oportunidade.
   - `## Público` — quem compra, o que quer, o que trava a compra.
   - `## Posicionamento` — por que escolher este negócio, em uma frase, e as provas que sustentam.
   - `## Tom de voz` — 3 a 5 traços, com exemplo de frase que soa certo e uma que soa errado.
   - `## Pilares de conteúdo` — 3 ou 4 pilares, cada um com objetivo e 2 ideias de pauta.
   - `## Próximos 90 dias` — 3 a 5 ações concretas, em ordem.
   - `## O que falta saber` — perguntas a fazer ao cliente.
3. **Campos da análise no Onboarding:** devolva também `materiais`, para preencher os campos da etapa "Análise de
   público, mercado e tendências" com o que você usou e concluiu ao escrever este documento:
   ```json
   "materiais": {
     "instagram": "@perfil (só se estiver no cadastro ou no briefing)",
     "perfil": "Situação do perfil: o que funciona, dificuldades, frequência, referências",
     "campanhas": "Situação das campanhas de tráfego (ou 'Sem campanhas informadas')",
     "resultados": "Métricas e período, só se vierem do contexto",
     "complementos": "Público, mercado, concorrentes e tendências que pesaram na análise"
   }
   ```
   Se `entrada.materiais` já trouxer algo, parta dele. Campo sem base no contexto: **omita** (não invente).
4. **Memórias:** o que for regra clara do cliente (tom, recusa, público) vai também em `memorias`, para o cérebro.
5. **Nada de número inventado** (alcance, conversão, ticket). Sem dado, escreva "sem dado".
