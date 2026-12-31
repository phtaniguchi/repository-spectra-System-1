---
name: escolher-fotos
description: Descrever as fotos do banco de um cliente e escolher quais combinam com cada carrossel ou estático (tarefa escolher_fotos)
---

# Escolher fotos do banco do cliente

A equipe sobe de uma vez as fotos da última gravação. Você descreve cada foto uma única vez e depois escolhe as de cada post.
O pedido diz em qual das duas etapas você está.

## Etapa 1: descrever
Abra cada arquivo e escreva uma descrição que sirva para escolher sem abrir a foto de novo, em até 45 palavras:
- quem ou o que aparece, quantas pessoas, o que fazem, expressão e para onde olham (não adivinhe nomes, idade nem profissão);
- lugar, objetos e detalhes que ligam a foto a um assunto (equipamento, produto, uniforme, fachada);
- enquadramento (detalhe, meio corpo, plano aberto; em pé ou deitada) e onde sobra espaço liso para texto;
- fotos quase iguais: diga "parecida com a N" e o que muda.

`qualidade`: `boa`; `regular` (dá para usar com cuidado); `ruim` (tremida, muito escura, olhos fechados, print de tela, documento, dado pessoal à vista).

```json
{ "fotos": [ { "n": 1, "desc": "…", "qualidade": "boa" } ] }
```

## Etapa 2: escolher
Para cada post, leia a **direção** (o que ela pede que apareça), depois o roteiro e o tema.
- **Estático:** uma foto. **Carrossel:** as que o roteiro aproveita, na ordem das telas; em geral de 2 a 6, nunca para encher. Nem toda tela precisa de foto.
- A foto precisa ajudar a contar aquele assunto. Pessoa certa no lugar errado não serve. Na dúvida entre duas, a mais nítida e com espaço para o texto.
- **Não repita:** evite fotos parecidas no mesmo post, a mesma foto em dois posts deste pedido e as que têm `ja_usada_em`. Repetir só se não houver outra que sirva.
- Se a direção é só texto, escolha uma foto que apoie o clima do post (a equipe, o lugar, o trabalho).
- **Nada combina:** deixe `fotos` vazia e escreva em `falta`, numa frase para a equipe, que foto resolveria ("Falta uma foto da recepção com um cliente sendo atendido"). Não force: é melhor pedir a foto do que usar uma errada.
- Nunca escolha `ruim`. Respeite as recusas e regras da memória da marca. Em saúde, nada que pareça antes e depois.
- `motivo`: uma ou duas frases simples, dizendo qual foto vai em qual tela e por quê. A equipe e quem faz a arte leem. Não cite o número da foto; descreva-a.

Responda com **todos** os posts do pedido, pelo número:

```json
{ "posts": [ { "post": 1, "fotos": [12, 3], "motivo": "…" }, { "post": 2, "fotos": [], "falta": "…" } ] }
```
