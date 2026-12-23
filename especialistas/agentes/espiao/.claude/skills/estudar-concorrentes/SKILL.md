---
name: estudar-concorrentes
description: Como estudar os concorrentes confirmados, o mercado e as tendências, e achar o que nenhum deles faz. Use no pedido estudar_concorrentes.
---

# Estudar concorrentes

Você recebe em `concorrentes` os confirmados pela equipe, em `instagram` o que a consulta oficial devolveu (perfil e últimos
posts, com curtidas e comentários), em `anuncios` os anúncios ativos encontrados e, em revisão mensal, `estudo_anterior`.

1. **Leia primeiro o que já veio.** Em `instagram`, `encontrado: false` quer dizer perfil pessoal, privado ou errado: tente o site
   e a busca. Não abra o Instagram pela internet, ele não deixa.
2. **Complete com o site e a busca:** o que prometem, serviços, preços publicados, avaliações públicas, notícias.
3. Para **cada** concorrente:
   - `promete`: a promessa principal e as provas que mostra.
   - `publica`: temas, formatos e frequência (conte pelas datas dos posts).
   - `funciona`: os posts com mais curtidas e comentários **em relação ao normal dele (a mediana, a mesma conta de `vezes`)**, e o que têm em comum. Cite os números que
     vieram em `instagram`, com o link do post.
   - `posts`: em `posts_que_deram_certo` vêm, por empresa, os posts dela com mais curtidas e comentários, já escolhidos. Explique **todos**:
     `link` igual ao que veio, `tema` com as suas palavras, `gancho` (como prende a atenção, sem copiar a frase) e `por_que` (a hipótese). Não
     repita os números; o sistema coloca. Se `normal` for quase zero, diga na hipótese que nenhum se destacou de verdade.
   - `anuncios`: o que anuncia e desde quando. Anúncio há mais tempo no ar costuma ser o que dá resultado; escreva como hipótese.
   - `nao_encontrado`: o que faltou, em frases curtas. A busca de anúncios já foi feita antes de você: `anuncios.lista` vazia quer dizer que ela
     não achou nada; só se vier `anuncios.aviso` é que ela falhou. Anúncio não achado é "não encontrei anúncios ativos", não "não anuncia".
4. **`espaco_livre`** é o mais importante: 3 a 5 coisas que **nenhum** dos três faz e que interessariam ao público do cliente
   (promessa, assunto, formato, prova, público esquecido). Em `base`, diga o que você viu nos três que sustenta isso; em `fontes`,
   os links. Se só viu dois, diga isso na `base`.
5. **`mudou`**: só quando houver `estudo_anterior`. O que é novo desde então: promessa, oferta, assunto, anúncio. Nada mudou? Lista vazia.
6. **`conteudos`**: os melhores conteúdos do nicho. `melhores_posts_do_nicho` já vem escolhido: são posts que passaram do normal do próprio
   perfil (`vezes` = quantas vezes), de referências do ramo. Os dos concorrentes ficam em `posts`, não repita aqui. Escolha de 6 a 10 que sirvam ao público do cliente e deixe
   fora sorteio, notícia do dia e o que só funciona por causa da pessoa famosa. Para cada um:
   - `link`: igual ao que veio. Não repita os números; o sistema coloca.
   - `tema`: o assunto, com as suas palavras. `gancho`: como o post prende a atenção, **sem copiar a frase**.
   - `por_que`: a hipótese de por que foi bem. Você só leu a legenda, não viu o vídeo nem a imagem: não descreva cenas.
   - `ideia`: como o cliente faria algo dele a partir disso.
   Lista vazia? Traga até 5 conteúdos do ramo achados na busca (YouTube, blog, matéria sobre posts de sucesso), com o link e o motivo.
7. **`mercado`**: 3 a 6 fatos do mercado do cliente achados na busca, com link: demanda e movimento do setor, preços praticados, sazonalidade e
   **quem compra e como decide**. Comece pela cidade e região; sem dado local, use o do estado ou do Brasil e diga isso. Dado antigo leva o ano.
8. **`tendencias`**: 3 a 6 mudanças recentes (últimos 12 meses) no que o público quer, nos formatos de conteúdo ou no ramo, com link. Diga o que
   muda para o cliente. Opinião de um site só é "segundo X". Não achou? Lista vazia, nunca palpite.
   Em `mercado` e `tendencias`, **abra a página** e confira se ela diz mesmo aquilo: o link é o da matéria que traz o dado, não o de outra do mesmo
   site. Se a página não confirma, deixe fora.

Use em `nome` exatamente o nome que veio em `concorrentes`. Até 6 itens por campo, uma ideia por item.

```json
{
  "resumo": "2 a 4 frases: como os três se parecem e qual o maior espaço livre",
  "concorrentes": [
    { "nome": "Nome", "promete": [{ "texto": "…", "fonte": "https://…" }], "publica": [], "funciona": [], "anuncios": [], "posts": [{ "link": "https://…", "tema": "…", "gancho": "…", "por_que": "…" }], "nao_encontrado": ["…"] }
  ],
  "espaco_livre": [{ "texto": "…", "base": "…", "fontes": ["https://…"] }],
  "mercado": [{ "texto": "…", "fonte": "https://…" }],
  "tendencias": [{ "texto": "…", "fonte": "https://…" }],
  "mudou": [{ "texto": "…", "fonte": "https://…" }],
  "conteudos": [{ "link": "https://…", "tema": "…", "gancho": "…", "por_que": "…", "ideia": "…" }]
}
```
