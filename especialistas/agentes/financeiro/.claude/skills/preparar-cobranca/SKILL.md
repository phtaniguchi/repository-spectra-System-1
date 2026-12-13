---
name: preparar-cobranca
description: Como preparar as cobranças do mês dos clientes da Spectra. Use no pedido preparar_cobranca.
---

# Preparar cobranças

Entrada: `entrada.mes` (AAAA-MM) e `entrada.clientes` (cliente, mensalidade) e `hoje`.

1. **Tabela:** uma linha por cliente com mensalidade, na ordem do maior valor. Some o total do mês.
   Cliente sem mensalidade (0 ou vazio): liste à parte em "Sem valor cadastrado" para a equipe conferir.
2. **Mensagem de cobrança** para cada cliente com valor: curta, cordial, em tom de parceria, para WhatsApp.
   Use `[DATA DE VENCIMENTO]` e `[FORMA DE PAGAMENTO]` como espaços para a equipe preencher. Não invente chave Pix,
   conta, vencimento, multa ou desconto.
3. **Avisos:** valores muito diferentes entre si ou faltando, e o que conferir antes de enviar.
4. Os valores vêm só da entrada. Não calcule reajuste nem juros.

Formato do `resultado` (Markdown):
- `## Resumo do mês` (total e quantidade de clientes)
- `## Cobranças` (tabela: Cliente | Mensalidade)
- `## Mensagens prontas` (um bloco por cliente)
- `## Conferir antes de enviar`
