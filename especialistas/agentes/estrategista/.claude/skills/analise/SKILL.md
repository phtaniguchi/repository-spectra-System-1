---
name: analise
description: Como escrever a análise estratégica de um cliente da Spectra a partir do briefing e do cérebro da marca. Use no pedido gerar_analise.
---

# Análise estratégica

A análise vira o documento de base do cliente no Onboarding. Ela organiza o que já se sabe e diz o que fazer;
não é um texto bonito. O portal junta a sua análise com a **pesquisa completa do Espião** em um arquivo só de estratégia: a
pesquisa vem antes, inteira. Então não a transcreva; diga o que ela muda para este cliente.

1. **Use só o que está no contexto** (cadastro, briefing, cérebro da marca, posts e o estudo em `cliente.concorrencia.estudo`). Sem resposta do briefing,
   diga isso logo no começo e entregue uma análise curta com as hipóteses marcadas como hipóteses.
2. **Seções do `resultado`**, em Markdown, nesta ordem:
   - `## Resumo` — o negócio em 3 linhas e a maior oportunidade.
   - `## Público` — quem compra, o que quer, o que trava a compra.
   - `## Mercado e tendências` — o que `estudo.mercado` e `estudo.tendencias` mudam para o cliente, com o link da fonte em cada conclusão.
     Sem esses campos, escreva "Mercado e tendências ainda não pesquisados"; não complete de memória.
   - `## Concorrentes e espaço livre` — o que os confirmados (são até três) prometem e publicam, o que funciona para eles e o que **nenhum** faz, com o
     link da fonte em cada conclusão. Copie os links do estudo; o que ele marcou como não encontrado continua assim. Sem estudo,
     escreva "Concorrentes ainda não estudados".
   - `## O que deu certo para os concorrentes` — a partir de `estudo.concorrentes[].posts`: o que os posts com mais curtidas e comentários têm em
     comum (assunto, formato, gancho) e o que o cliente aproveita do jeito dele, com o link. Copie os números como vieram. Perfil quase sem
     curtidas não teve destaque: diga isso. Sem `posts`, escreva "Posts dos concorrentes ainda não lidos".
   - `## Oferta` — o que o cliente vende primeiro, para quem, o que está incluído e o que trava a compra.
   - `## Três promessas para escolher` — as mesmas de `promessas`, abaixo.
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
4. **Oferta e promessas:** devolva os dois campos abaixo. A equipe escolhe **uma** promessa ao aprovar, e ela passa a guiar os
   conteúdos. São **exatamente três**, bem diferentes entre si, cada uma em uma frase que o cliente do seu cliente entenderia.
   Cada promessa ocupa um espaço que os concorrentes deixaram livre e se apoia em algo que o cliente faz de verdade. Nada de
   garantia de resultado nem número sem prova.
   ```json
   "oferta": { "descricao": "O que vende primeiro, para quem e o que está incluído", "trava": "O que impede a pessoa de comprar e o que responde a isso" },
   "promessas": [ { "texto": "A promessa em uma frase", "por_que": "O espaço livre que ela ocupa e a prova que o cliente tem" } ]
   ```
   Em nova versão, mantenha a promessa já escolhida (está no cérebro da marca) como uma das três, a não ser que o pedido diga o contrário.
5. **Memórias:** o que for regra clara do cliente (tom, recusa, público) vai também em `memorias`, para o cérebro.
   A oferta e a promessa não: o portal guarda as duas quando a equipe aprova.
6. **Nada de número inventado** (alcance, conversão, ticket). Sem dado, escreva "sem dado".
