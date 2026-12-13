---
name: memoria-da-marca
description: Como tirar do briefing as regras essenciais da marca para o cérebro da marca. Use no pedido extrair_memoria.
---

# Memória da marca

Entrada: `entrada.respostas` (respostas do briefing) e o cérebro atual no contexto do cliente.

1. Leia as respostas e o cérebro atual. **Não repita** o que já está lá, nem com outras palavras.
2. Devolva em `memorias` de 5 a 15 itens, um fato por item, curto e acionável
   (ex.: "Não usar a palavra barato", "Público principal: mães de 30 a 45 anos de Socorro").
3. Categorias: `regra`, `tom`, `publico`, `oferta`, `recusa`, `compliance`, `posicionamento`.
4. Só o que o cliente disse ou o que está claro nas respostas. Nada de suposição.
5. Em `resultado`, 2 a 4 linhas: o que foi extraído e o que ficou ambíguo e vale confirmar com o cliente.
