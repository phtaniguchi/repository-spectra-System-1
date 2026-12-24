---
name: kit-visual
description: Como analisar a identidade existente e criar o kit visual completo (sistema de marca) de um cliente da Spectra. Use no pedido criar_kit_visual.
---

# Kit visual

## 1. Leia tudo antes
- Cadastro, **briefing** (respostas e diretrizes), **cérebro da marca**, análise aprovada e o `kit_visual` atual,
  principalmente `modo`, `direcionamento`, `referencias` (texto), `manter` e `evitar`.
- **Abra com Read todos os `arquivos_para_ver`.** Em PDF, leia as páginas de cor, tipografia e logo. Em SVG, as cores
  exatas estão no código (`fill`, `stroke`): use esses HEX.
- Se `entrada.foco` for `logo` ou `elementos`, concentre a entrega nessa parte (mas devolva o kit com o que mudar).

## 2. O modo manda
- **Preservar identidade atual:** registre fielmente o que existe nos arquivos `MARCA`. Não invente nem "melhore".
  O que não der para saber, deixe em branco e liste em `observacoes`.
- **Evoluir identidade atual:** parta do que existe (mantenha logo e cores principais) e proponha ajustes justificados.
- **Criar do zero:** crie a partir do briefing, do cérebro e do direcionamento; arquivos `MARCA` são só pista.
- Sem arquivos `MARCA` e modo Preservar/Evoluir: diga no `resumo` que falta o material e trate como Criar do zero.

## 3. Referências são direção, nunca modelo
- De cada `REFERENCIA` ou `LINK`, tire **qualidades** (ex.: "muito respiro", "contraste alto", "foto com luz natural",
  "tipografia geométrica"), não elementos. Nada de logo, paleta idêntica, layout, ilustração ou frase de outra marca.
- Misture as qualidades com a estratégia do cliente (público, posicionamento, segmento) para chegar a algo próprio.
- Explique em `uso_das_referencias`, uma linha por referência.

## 4. Decisões do kit
- **Cores:** 3 a 6, em HEX, com nome de uso e proporção (somando 100). Texto com contraste mínimo de 4,5:1 sobre o fundo.
  Em `hierarquiaCores`: fundos, texto, destaque e combinações proibidas.
- **Fontes:** 1 ou 2 famílias. Use fontes do **Google Fonts** (o Mac só renderiza essas). Se a marca usa uma fonte
  paga, registre o nome real em `familia` e a substituta do Google em `web`.
- **Logo:** ela tem etapa própria, antes do kit. Cores e fontes partem da `logo_url` quando houver. Sem logo nos
  arquivos, descreva um conceito em `conceitoLogo` (aqui você não desenha símbolo). Com logo,
  descreva versões, área de proteção e tamanho mínimo observados. Se um arquivo `MARCA` for claramente o logo e o
  `kit_visual` ainda não tiver `logoId`, informe o nome do arquivo em `logo_arquivo`.
- **Usos incorretos:** de 6 a 10, específicos desta marca.
- **Linguagem:** traga exemplos reais de frases para "usar" e "evitar", coerentes com o tom.

## 5. Prancha (opcional, recomendada)
Uma arte `1:1` (siga `html-da-arte`) mostrando paleta com HEX, as fontes em uso, a assinatura (logo oficial pela
`logo_url` ou, sem logo, o nome com a fonte escolhida marcado "proposta de assinatura") e um mini exemplo de post.

## 6. Formato da resposta
Responda **somente** com um bloco JSON:

```json
{
  "titulo": "Kit visual — Nome do cliente",
  "resumo": "1 a 3 frases: o modo usado, o que veio dos arquivos, o que é proposta nova e o que falta",
  "kit": {
    "essencia": "", "personalidade": "", "posicionamento": "", "tom": "", "linguagem": "Usar: … / Evitar: …",
    "cores": [{ "hex": "#RRGGBB", "nome": "Uso da cor", "proporcao": 40 }],
    "hierarquiaCores": "",
    "fontes": [{ "familia": "Nome", "pesos": "400, 700", "uso": "Títulos", "web": "Nome no Google Fonts" }],
    "escala": "", "conceitoLogo": "", "versoes": "", "protecao": "", "tamanhoMin": "",
    "elementos": "", "fotografia": "", "grade": "", "alinhamento": "", "quebras": "", "modelos": "",
    "usosIncorretos": ["…"], "observacoes": "O que falta validar com o cliente"
  },
  "logo_arquivo": "marca-1.svg (opcional)",
  "uso_das_referencias": [{ "referencia": "link-1.png", "o_que_aproveitei": "…", "como_ficou_proprio": "…" }],
  "artes": [{ "nome": "Prancha do kit", "formato": "1:1", "html": "<!DOCTYPE html>…" }],
  "memorias": [],
  "aprendizados_oficio": [],
  "proposta_habilidade": null
}
```
Campos do `kit` que você não tem como decidir: omita (não invente).
