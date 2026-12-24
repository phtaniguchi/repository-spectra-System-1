---
name: capa-de-reels
description: Como criar a capa de um Reels a partir de um quadro do próprio vídeo, com o logo e uma frase curta. Use na tarefa criar_capa.
---

# Capa de Reels

A capa é o que a pessoa vê no feed e na grade do perfil antes de tocar no vídeo. Ela tem um trabalho só: dar vontade de abrir.

1. **Uma arte, sempre `9:16`** (1080×1920), com o nome "Capa do Reels".
2. **O fundo é um quadro do vídeo.** Os arquivos com papel `QUADRO` são cenas do próprio Reels. Abra todos com Read e escolha **um**:
   - rosto nítido, olhos abertos, expressão viva; ou o produto, o lugar ou o gesto que resume o assunto;
   - sem borrão, sem boca no meio da fala de um jeito feio, sem tela preta ou de encerramento;
   - de preferência sem legenda queimada no quadro, para não brigar com a frase da capa;
   - com uma área calma para o texto.
   No HTML, use o código que vem no nome do arquivo, por exemplo `<img src="{{quadro-3}}">`, com `object-fit:cover` em tela cheia. O Mac troca
   o código pela imagem. **Nunca** use outra foto, banco de imagem ou arte sem quadro: a capa é recusada.
3. **Design leve.** O quadro continua sendo o protagonista. Escolha **uma** destas combinações:
   - logo + frase curta (a mais comum);
   - logo + um elemento visual da marca (uma faixa, moldura fina, forma ou ícone simples do kit), quando a cena já fala sozinha.
   Nada de colagem, várias caixas, muitos ícones ou painel que cubra o vídeo.
4. **A frase é o tema em poucas palavras:** de 2 a 6 palavras, em até 3 linhas, com 96 a 150 px. É um resumo que desperta curiosidade ou
   diz o ganho de assistir ("3 erros no seu Instagram", "Antes de fechar o contrato"). Tire do tema, do roteiro e da legenda; não copie o título inteiro
   e não termine em ponto final. **Não prometa** o que o vídeo não entrega, não invente número e respeite as recusas do cliente.
5. **Leitura:** contraste forte. Se a cena for clara ou movimentada, ponha um degradê suave só na parte do texto, com uma cor do kit ou escuro.
6. **Área segura:** frase, rosto e logo dentro da faixa central de 1080×1350 (de 285 a 1635 px na vertical), com 90 px livres nas laterais, porque a
   grade do perfil corta em cima e embaixo. O texto **nunca** passa por cima do rosto.
7. **Logo oficial** (`kit_visual.logo_url`), discreto: de 130 a 200 px de largura, num canto da área segura e com contraste. Sem logo no kit, use o @ do
   cliente em texto pequeno e avise no `resumo`. **Logo com fundo sólido** (um quadrado preto, branco ou texturizado em volta) não vai sobre a cena, nem
   recortado: use o @ no lugar e diga no `resumo` que falta o logo com fundo transparente.
8. **Unidade:** use a fonte e as cores do kit, para as capas do perfil parecerem da mesma família.
9. **Ajuste:** o arquivo `CAPA_ANTERIOR` é a capa que a equipe viu. Mude só o que foi pedido em `ajuste_pedido` e mantenha o resto.

No `resumo`, diga em uma frase qual cena você escolheu, pelo momento do vídeo ("a cena aos 7 segundos", nunca o código do quadro), e a frase da capa. Você viu só alguns quadros: não diga que assistiu ao vídeo.
