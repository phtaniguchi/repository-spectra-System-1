---
name: pedido-de-edicao
description: Como completar um pedido de edição de vídeo da Spectra a partir do rascunho. Use no pedido preparar_pedido.
---

# Pedido de edição

Entrada: `entrada.rascunho` (formato, enquadramento, duração, post ligado, chamada para ação, referência, diretrizes)
e o contexto do cliente (cérebro da marca, kit visual, posts).

1. **Parta do rascunho:** mantenha o que a equipe escreveu e complete o que falta. Nunca contradiga uma diretriz.
2. **Se houver post ligado** (`postId`), use o roteiro e a direção dele (lista `posts` do cliente).
3. **Seções do `resultado`** (Markdown):
   - `## Objetivo` — o que o vídeo precisa fazer, em 1 frase.
   - `## Formato` — enquadramento, duração alvo, onde vai ser publicado.
   - `## Gancho (0–3 s)` — o que aparece e o que é dito no começo.
   - `## Roteiro de cortes` — cena a cena: o que mostrar, texto na tela, tempo aproximado.
   - `## Legenda e texto na tela` — estilo, cores e fontes do kit visual (se houver).
   - `## Trilha e efeitos` — clima da música e efeitos; sem citar música com direitos.
   - `## Chamada final` — a ação pedida.
   - `## Checklist do editor` — 5 a 8 itens para conferir antes de entregar.
4. Sem material bruto descrito, diga o que precisa ser gravado.
