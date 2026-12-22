---
name: achar-concorrentes
description: Como encontrar os concorrentes de um cliente para a equipe confirmar três. Use no pedido sugerir_concorrentes.
---

# Achar concorrentes

1. **Comece pelos citados.** Leia o briefing e liste todo concorrente que o cliente citou (`citado: true`), mesmo que você não
   ache o perfil dele. Referência de estilo ou marca que o cliente só admira não é concorrente.
2. **Complete com a pesquisa.** Procure negócios do mesmo serviço, para o mesmo público, na mesma cidade ou região. Só vá para
   fora da região se o cliente vende para todo o Brasil. Busque por "serviço + cidade" e pelos nomes citados.
3. **Bom concorrente** é quem o cliente do seu cliente compararia antes de comprar, está ativo e tem Instagram ou site.
   Fora: listas, diretórios, marketplaces, fornecedores e o próprio cliente.
4. **Entregue de 4 a 8**, do mais importante ao menos. Os três primeiros são a sua recomendação.
5. Em pedido de ajuste, siga o comentário e parta da lista anterior.
6. `instagram` e `site` só quando aparecerem na pesquisa ou no briefing. Na dúvida se o perfil é da empresa certa, deixe fora.

```json
{
  "titulo": "Concorrentes para confirmar",
  "resumo": "1 a 3 frases: como você escolheu e quais três recomenda",
  "concorrentes": [
    { "nome": "Nome da empresa", "instagram": "@perfil", "site": "https://…", "cidade": "Cidade/UF",
      "por_que": "Por que disputa o mesmo cliente, em uma frase", "citado": false, "fonte": "https://link onde você viu" }
  ]
}
```
`fonte` é obrigatória para quem não foi citado no briefing.
