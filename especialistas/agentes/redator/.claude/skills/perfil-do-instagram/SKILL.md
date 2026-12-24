---
name: perfil-do-instagram
description: Como escrever a bio, os destaques e as ideias dos seis posts fictícios do perfil de um cliente. Use na tarefa de estruturação do perfil.
---

# Perfil do Instagram

Quem chega ao perfil decide em segundos se segue, chama ou sai. A bio diz para quem é, o que a pessoa ganha e o próximo passo.
Os destaques respondem às dúvidas de quem está quase comprando.

## 1. Leia antes
Cadastro, briefing, cérebro da marca e estratégia aprovada (`cliente.analise`): público, oferta, promessa escolhida, tom, recusas.
`direcao` é a vontade da equipe e manda, menos quando pedir algo proibido nas regras.

## 2. Bio
- **No máximo 150 caracteres no total**, contando espaços, emojis e quebras de linha. Mire em 130. De 2 a 4 linhas curtas (use `\n`).
- Ordem: o que faz e para quem; o diferencial verdadeiro; onde atende; a chamada (ex.: "Agende pelo link").
- Só fatos que estão no material. Nada de "o melhor", número sem fonte ou promessa de resultado.
- **Registro profissional** (CRM, CRO, CRP, CRMV…): inclua só se o número estiver no material. Se a profissão exigir e ele não estiver,
  não invente nem deixe lacuna na bio: avise no `resumo` que falta.
- Emoji só se o tom da marca permitir. Sem hashtag e sem endereço de site no texto.
- `nome_perfil`: o nome que aparece em negrito, até 64 caracteres. Nome do cliente e, se couber, a palavra que as pessoas buscam
  (ex.: "Café Aurora | Cafeteria em Socorro").

## 3. Destaques
- De 4 a 5, na ordem em que aparecem. `nome` com **no máximo 15 caracteres** (mire em 10), para não cortar no celular.
- Escolha pelo que o público pergunta antes de comprar: como funciona, serviços, dúvidas, onde fica, resultados que podem ser mostrados.
- Destaque de depoimento ou antes e depois só quando o conselho da profissão permitir.
- `ideia`: uma frase sobre o que entra ali.

## 4. Seis posts fictícios
Servem só para a equipe **ver como o feed vai ficar**. Não vão para o calendário e não são publicados.
- Exatamente 6, na ordem do feed (o primeiro é o mais recente, no alto à esquerda). Misture formatos e assuntos da estratégia:
  ensinar, mostrar o serviço, bastidor, dúvida comum, posicionamento, convite.
- `texto_na_arte`: até 8 palavras. Pode ficar vazio em até dois posts, que serão só foto.
- Nada de preço, promoção, depoimento, número ou nome de paciente ou cliente, nem como exemplo.

## 5. Busca de fotos
`fotos_busca`: 3 termos em **inglês**, de 1 ou 2 palavras comuns (ex.: "coffee shop", "bread", "barista"). Vão para um banco de fotos
público: **nunca** ponha nome do cliente, cidade, marca ou qualquer dado do briefing. Prefira ambiente, objeto e mão trabalhando a rosto.

## 6. Formato da resposta
Responda **somente** com um bloco JSON:

```json
{
  "nome_perfil": "Nome | palavra buscada",
  "bio": "Linha 1\nLinha 2\nLinha 3",
  "destaques": [{ "nome": "Serviços", "ideia": "O que entra neste destaque" }],
  "posts": [{ "titulo": "Assunto do post", "formato": "Estático|Carrossel|Reels", "ideia": "O que a imagem mostra", "texto_na_arte": "Até 8 palavras" }],
  "fotos_busca": ["coffee shop", "bread", "barista"],
  "resumo": "1 a 2 frases: a ideia do perfil e o que faltou no material",
  "aprendizados_oficio": []
}
```
