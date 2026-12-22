---
name: estudar-concorrentes
description: Como estudar os concorrentes confirmados e achar o que nenhum deles faz. Use no pedido estudar_concorrentes.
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
   - `funciona`: os posts com mais curtidas e comentários **em relação à média dele**, e o que têm em comum. Cite os números que
     vieram em `instagram`, com o link do post.
   - `anuncios`: o que anuncia e desde quando. Anúncio há mais tempo no ar costuma ser o que dá resultado; escreva como hipótese.
   - `nao_encontrado`: o que faltou, em frases curtas. A busca de anúncios já foi feita antes de você: `anuncios.lista` vazia quer dizer que ela
     não achou nada; só se vier `anuncios.aviso` é que ela falhou. Anúncio não achado é "não encontrei anúncios ativos", não "não anuncia".
4. **`espaco_livre`** é o mais importante: 3 a 5 coisas que **nenhum** dos três faz e que interessariam ao público do cliente
   (promessa, assunto, formato, prova, público esquecido). Em `base`, diga o que você viu nos três que sustenta isso; em `fontes`,
   os links. Se só viu dois, diga isso na `base`.
5. **`mudou`**: só quando houver `estudo_anterior`. O que é novo desde então: promessa, oferta, assunto, anúncio. Nada mudou? Lista vazia.

Use em `nome` exatamente o nome que veio em `concorrentes`. Até 6 itens por campo, uma ideia por item.

```json
{
  "resumo": "2 a 4 frases: como os três se parecem e qual o maior espaço livre",
  "concorrentes": [
    { "nome": "Nome", "promete": [{ "texto": "…", "fonte": "https://…" }], "publica": [], "funciona": [], "anuncios": [], "nao_encontrado": ["…"] }
  ],
  "espaco_livre": [{ "texto": "…", "base": "…", "fontes": ["https://…"] }],
  "mudou": [{ "texto": "…", "fonte": "https://…" }]
}
```
