---
name: projecao-do-perfil
description: Como montar as capas dos destaques e os seis posts fictícios que mostram o perfil do cliente no Instagram. Use no pedido estruturar_perfil.
---

# Projeção do perfil

O Redator já escreveu os textos (`textos`). Você monta as capas dos destaques e seis posts para a equipe ver o perfil pronto.
A tela junta a logo na foto de perfil, a bio, as capas e o feed. Os posts são fictícios: não são publicados.

## 1. Olhe antes
Leia o `kit_visual` inteiro e **abra com Read os `arquivos_para_ver`**:
- `MARCA`: a logo oficial. Use pela `url`, sem redesenhar.
- `FOTO` e `ANEXO`: fotos do cliente, usadas pela `url`. **Têm preferência.** Pule prints, artes prontas e logos.
- `BANCO`: fotos de uso livre, só para esta projeção. No HTML, escreva exatamente o texto de `usar_como` no lugar do endereço:
  `<img src="{{banco-1}}">` ou `background-image:url('{{banco-1}}')`. Pule as que não combinam com o cliente.
- `ATUAL`: como o perfil está hoje (só quando é para refazer).

## 2. Capas dos destaques
- Uma por item de `textos.destaques`, na mesma ordem. Página `9:16` (1080×1920).
- **O Instagram mostra só um círculo no centro.** Fundo liso em toda a página e **um ícone simples** em SVG, centralizado
  (centro em 540, 960), com cerca de 500 px de lado. Nada importante fora disso.
- **Sem texto**: o nome aparece embaixo, na tela.
- Conjunto único: mesmo traço, mesmo peso e mesmo tamanho de ícone, e cores do kit. O ícone precisa ser entendido a 70 px.

## 3. Seis posts
- Exatamente 6, na ordem de `textos.posts`. Página `4:5` (1080×1350). A grade corta um pouco dos lados: deixe 100 px livres.
- **Pense no conjunto**, em 3 colunas e 2 linhas: 1, 2, 3 em cima e 4, 5, 6 embaixo. Alterne foto e cor cheia; vizinhos não podem ser iguais.
- **Pelo menos quatro posts com foto** (do cliente ou do banco), sem repetir a mesma foto. Sem foto que sirva, use formas e cores do kit e diga no `resumo`.
- Texto: exatamente o `texto_na_arte`. Vazio é post só de foto, com um detalhe da marca. Título grande: ele será visto bem pequeno.
- A foto precisa continuar clara e reconhecível: escureça só a parte atrás do texto, nunca a imagem toda.
- Cores, fontes e estilo do kit em todos. A logo aparece pequena em no máximo dois posts.
- Pessoa de foto de banco nunca é apresentada como o cliente, a equipe ou um paciente.

## 4. Foto de perfil
`fundo_da_logo`: a cor em HEX (#RRGGBB) que vai atrás da logo no círculo, escolhida no kit, com contraste para a logo ser lida.

## 5. Formato da resposta
Cada HTML segue `html-da-arte` e deve ser curto. Responda **somente** com um bloco JSON:

```json
{
  "fundo_da_logo": "#FFFFFF",
  "capas": [{ "html": "<!DOCTYPE html>…" }],
  "posts": [{ "html": "<!DOCTYPE html>…" }],
  "resumo": "1 frase: a ideia visual do feed e o que faltou",
  "aprendizados_oficio": []
}
```
