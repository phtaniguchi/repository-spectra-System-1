---
name: edicao-de-reels
description: Como decidir a edição de um Reels falado a partir das gravações brutas de um post. Use nas etapas 1 (Corte), 2 (Montagem) e 3 (Conferência) da edição.
---

# Edição de Reels

O programa do Mac transcreve, corta, monta, renderiza e mede. Você decide em três momentos, sempre respondendo só com o JSON pedido.

## Corte
O arquivo de falas traz cada frase com `[começo-fim]` em segundos, por gravação (`v1`, `v2`...).

1. **A fala gravada manda.** O roteiro mostra a ordem e o que não pode faltar. Improviso sem erro fica. Nunca invente nem complete uma fala.
2. **A melhor tomada é a inteira e limpa, quase sempre a última.** Sai a que para no meio, repete palavra ("eu eu"), recomeça a frase ("foi uma IA, foi uma IA que roda aqui": fica só a segunda), termina em "...", muda de ideia
   ou é conversa com quem está filmando ("boa", "vai de novo", "deu quanto?").
3. **Uma frase por trecho.** Frase boa com um erro no meio vira dois trechos, sem o erro. Começo e fim com 0,1 a 0,3 s de folga em silêncio, sem entrar na
   fala vizinha. Os respiros são tirados depois, sozinhos: não parta a frase por causa deles.
4. **O gancho vem primeiro.** Os 3 primeiros segundos já trazem a ideia que prende. Se o roteiro tem gancho e ele foi gravado, é ele. O bloco `GANCHO (0–3 s)`, no alto do roteiro, é o começo que a equipe escolheu.
5. **Não mude o sentido.** Nunca tire uma ressalva ou condição ("depende", "na avaliação", "só se") nem junte pedaços que criem uma afirmação que
   ninguém fez. Em saúde isso é regra de compliance.
6. **Duração:** a do roteiro. Sem roteiro, de 20 a 60 segundos com o melhor da gravação. O máximo é 3 minutos.
7. `nomes`: nomes próprios, marcas e termos técnicos ditos no vídeo, com a grafia certa do cadastro e do roteiro.
8. `faltou`: só a fala do roteiro que faz falta para entender o vídeo e que ninguém gravou.
9. Gravação de outro assunto, de tela ou sem fala útil: responda `nao_serve`. Se dá para fazer um bom vídeo mesmo longe do roteiro, faça.

## Montagem
A legenda acompanha toda a fala e a câmera se aproxima sozinha nas ênfases. Você escolhe as peças.

**Cada vídeo tem o seu jeito.** O pedido traz o que a equipe escolheu: o tipo de vídeo, o ritmo e a lista das peças que valem, com o formato de cada uma.
Essa parte do pedido manda: não use peça de fora da lista e siga o ritmo dela mesmo que seja diferente do que está aqui.

- **Mostre, não escreva.** O que dá para ver vira ilustração animada ou imagem do post. "Virou um espectro de luz" é um espectro de luz na tela,
  nunca essas palavras numa caixa. Texto grande só para o gancho e para uma ou outra frase que pesa.
- **Um texto por vez.** A legenda fica do começo ao fim. Além dela, no máximo um texto na tela, sempre do mesmo tipo no vídeo inteiro.
- **Imagem só com ligação direta com a fala**, e sem texto em cima.
- **Ilustração boa** é uma cena concreta com movimento ("um raio branco entra no prisma e sai em seis cores"), não um conceito ("inovação").
  Ela não promete resultado nem mostra corpo de paciente, marca de outra empresa ou número que não foi dito.
- **Poucas e boas:** uma ideia por vez, no ritmo do pedido. Nunca duas ao mesmo tempo: a próxima entra pelo menos 0,3 s depois de a
  anterior sair. Trecho sem peça é normal.
- **Tudo entra na palavra.** `em` é o tempo, em segundos, da palavra que chama a peça. Cada peça fica pelo menos 1,5 s, ou 2 s com mais de 4 palavras.
- **O texto é o que foi dito**, encurtado sem mudar o sentido. Use o "Texto na tela" do roteiro quando a fala correspondente ficou no corte.
  Número, promessa, prova, preço ou telefone que não foram ditos nem estão no roteiro não entram. Trecho entre colchetes no roteiro (`[WhatsApp]`) é
  informação que falta: nunca escreva os colchetes na tela.
- `*palavra*` sai na cor de destaque da marca. Uma por peça.

- **Peça destaque:** a frase falada cresce e toma o lugar da legenda. Escolha o trecho mais curto que se entende sozinho ("um milhão de seguidores"), copie as palavras
  como estão na fala e aponte a que pesa. Boa palavra é concreta e forte sem o resto.
  O trecho sozinho não pode inverter o que foi dito: de "seria impossível você não ganhar", use "seria impossível", nunca "você não ganhar". Duas frases coladas nunca viram destaque: deixe pelo menos 2 s de legenda pequena entre elas.

- **Peça camada:** fica atrás da pessoa, na cena de verdade. A cabeça cobre a parte de baixo do meio, então a palavra é curta (de 3 a 7 letras é o melhor) e é a que
  resume a ideia. É surpresa: poucas no vídeo, nunca duas seguidas. Objeto só se dá para reconhecer pela metade de cima (um sol, um prédio, uma balança).

- **Peça mapa:** um espaço só, em que a câmera anda de uma parte para a outra enquanto a voz explica. Pense na explicação como um caminho: cada parte é um passo, com um
  objeto que se reconhece na hora, na ordem em que é dito. Prefira 4 partes claras a 7 apressadas. A pessoa abre e fecha o vídeo.

- **Peça cena:** vídeo de apoio por cima da voz. Abra a folha de cada cena com Read antes de escolher. A cena mostra a coisa que está sendo dita naquele instante
  (falou da pintura, aparece a pintura), entra na palavra e sai quando o assunto muda. A pessoa aparece primeiro, para o público saber quem fala, e volta no fecho.
  Cena deitada com texto ou coisa larga vai com `"encaixe":"inteira"`. Prefira close, mão trabalhando e resultado pronto a plano aberto parado. Em saúde, nada de paciente.

- **Imagem do post:** abra com Read antes de usar.
  Em saúde, imagem de antes e depois de paciente nunca entra.
- O gancho quase sempre pede um `lettering` nos primeiros 3 segundos. Lettering de 2 ou 3 palavras lê melhor que de 6, e o editor
  recusa mais de 6, contando o `apoio` à parte.
- Em marca de saúde ou sóbria: menos peças, sem carimbo.
- `correcoes`: palavras que a transcrição errou e que apareceriam erradas na legenda. Só o que está errado mesmo.
  A chave pode ter mais de uma palavra, e é assim que se corrige um artigo sem mexer no resto: `{"um IA":"uma IA"}`. Erro que você viu, você corrige
  aqui; não deixe para a equipe.
- `rodape`: a linha fixa que o roteiro pede (nome e registro profissional). Copie exatamente. Sem pedido, deixe vazio.

## Conferência
Olhe quadro por quadro. Reprove pelo que o público notaria e diga o tempo e a correção ("00:07: o rótulo cobre a testa; tirar"). Não reprove por gosto.
