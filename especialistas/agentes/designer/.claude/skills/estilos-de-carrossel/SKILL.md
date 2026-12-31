---
name: estilos-de-carrossel
description: Os seis estilos visuais de carrossel da Spectra (Revista, Cartaz, Foto inteira, Caminho, Dois lados, Recortes), com uma página de exemplo de cada um. Use em todo carrossel sem modelo do cliente.
---

# Estilos de carrossel

O estilo decide a **montagem**. A marca do cliente decide **cores, fontes, logo e tom**. Dois clientes no mesmo estilo nunca podem parecer a mesma marca.

| `estilo` | Nome | Quando usar | Página |
|---|---|---|---|
| `revista` | Revista | história, explicação com calma, marca elegante | `revista.html` |
| `cartaz` | Cartaz | frase forte, opinião, lista curta; não precisa de foto | `cartaz.html` |
| `foto-inteira` | Foto inteira | produto, lugar, pessoa; só com foto boa para quase toda tela | `foto-inteira.html` |
| `caminho` | Caminho | passo a passo, lista numerada, linha do tempo | `caminho.html` |
| `dois-lados` | Dois lados | mito e verdade, erro e acerto, o costume e o cuidado | `dois-lados.html` |
| `recortes` | Recortes | bastidores, equipe, dia a dia, marca próxima | `recortes.html` |

As páginas ficam nesta pasta: `.claude/skills/estilos-de-carrossel/`. Abra **só** a do estilo que vai usar.

## Qual estilo
1. O pedido diz qual foi escolhido pela equipe: use esse, sem trocar.
2. A equipe pediu um estilo pelo nome nas instruções ou no ajuste: vale esse.
3. O pedido traz `modelos`: siga o modelo do cliente e esqueça esta habilidade.
4. A direção de arte termina com `Estilo do carrossel: …`: use esse, se as fotos permitirem.
5. Nada disso: escolha pelo assunto e pelas fotos. Olhe os posts recentes do cliente e evite repetir sempre o mesmo.

Devolva o código do estilo no campo `"estilo"`, ao lado de `titulo` (ex.: `"estilo": "caminho"`), e diga no `resumo`, em meia frase, por que ele combina.

## Como usar a página de exemplo
- Cada `<section class="tela">` é **uma tela**. Na entrega, cada tela é uma página completa: copie o `<style>`, ponha
  `html,body{margin:0;width:1080px;height:1350px;overflow:hidden}` e deixe só a seção dela. Tire do CSS o que a tela não usa.
- Troque as variáveis de `:root` pelas cores e fontes do kit. Confira cada par de texto e fundo pelo contraste e pelas combinações proibidas do kit.
  Se a cor do exemplo não tem par na marca, mude a cor, não a montagem. `--sobre-cor` é a cor do texto em cima de `--cor`.
- `FOTO-1` marca onde entra uma foto: ponha a `url` de uma foto da lista. **Olhe a foto** e acerte o `object-position` para não cortar rosto nem produto.
  Sem foto para aquela tela, use a tela do mesmo estilo que não tem foto. Nunca repita a mesma foto em telas vizinhas.
- Os textos do exemplo são de mentira. Os seus vêm do roteiro, inteiros. Texto maior pede letra menor: ajuste até caber com folga.
- Repita e alterne as telas do meio conforme o roteiro. Os tipos de tela são peças: você pode combinar, inverter o lado e mudar a escala.
- O elemento gráfico do kit (fio, arco, faixa) entra **no lugar** da forma do exemplo, não junto com ela.
- Logo oficial ou @ na última tela, e onde a direção pedir.
- **Acento nunca encosta na linha de cima.** Título em maiúsculas com Ã, É, Í, Ó ou Ç pede `line-height` de 1.08 ou mais; quando a linha de baixo é maior que a de cima, some um espaço de 20 a 30 px entre as duas. Confira também a perna do Q, do g e do p.
- **Nada de etiqueta, faixa ou caixa vazia.** Se a tela não tem texto para ela, a etiqueta sai. Forma decorativa precisa parecer forma (cortada pela borda, em escala grande), não um campo que faltou preencher.

## O que não pode mudar em cada um
- **Revista:** cabeçalho com fio fino em todas as telas; título encostado na foto na capa; no máximo uma tela de cor cheia a cada três.
- **Cartaz:** uma cor por tela, só cores do kit; título com 170 px ou mais na capa; uma forma só, cortada pela borda. Título longo: destaque as 2 a 4 palavras mais fortes no tamanho grande e o resto menor.
- **Foto inteira:** texto na parte calma da foto, com o escurecido por baixo; barrinha de andamento com o número certo de telas; nunca texto sobre rosto.
- **Caminho:** a linha entra e sai de **toda** tela em `y=420`, na horizontal, com a mesma cor e espessura; nasce na capa e termina na última. O texto nunca encosta na linha.
- **Dois lados:** o lado de baixo é sempre o que a marca defende. Os rótulos ("Mito", "Verdade", "O costume") só entram se estiverem no roteiro; sem rótulo no texto, use só os ícones de X e de certo.
  Em saúde, nunca use para antes e depois de paciente. Tela sem comparação usa uma metade só, com foto ou cor.
- **Recortes:** giro de 2 a 6 graus, nunca reto nem mais que isso; uma fita por foto; marca-texto em uma palavra ou expressão por tela. Texto sempre reto.
