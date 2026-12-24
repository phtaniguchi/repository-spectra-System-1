---
name: logo
description: Como criar três opções de logo para um cliente da Spectra que ainda não tem. Use no pedido criar_logo.
---

# Logo

## 1. Leia antes
- Cadastro, briefing, cérebro da marca e análise aprovada: público, posicionamento, personalidade, recusas.
- `entrada.nome_na_logo` é o nome **exato** que aparece. Copie letra por letra, com acentos. Não acrescente slogan, a menos
  que `entrada.direcao` peça.
- `entrada.direcao` é a vontade da equipe. Ela manda, menos quando pedir para copiar outra marca.
- **Abra com Read os `arquivos_para_ver`.** Neste pedido, `ANEXO` e `REFERENCIA` são só direção de estilo: tire qualidades
  (peso, ritmo, clima), nunca o desenho, o símbolo ou a combinação de cores de outra marca. `MARCA` é material do próprio cliente.

## 2. Três caminhos diferentes
Entregue **exatamente três** opções, com ideias diferentes entre si, não variações de cor:
1. **Só o nome**, com a tipografia como protagonista e um detalhe próprio (um corte, uma ligação, um acento).
2. **Símbolo e nome**: símbolo geométrico simples, ligado a algo verdadeiro do cliente.
3. **Monograma ou selo** com as iniciais, acompanhado do nome.

Você desenha com letras e formas simples em SVG. Não tente ilustração, mascote, rosto ou objeto detalhado.

## 3. Qualidade
- Funciona pequena: sem linha fina nem detalhe que some a 120 px de largura.
- Uma ou duas cores. **Precisa ser lida sobre branco e sobre preto** (#15131D): use tom médio, com contraste nos dois.
  Nada de branco puro, preto puro ou cinza muito claro como cor da logo.
- Fuja do clichê do segmento (dente para dentista, balança para advogado), a não ser que a direção peça.
- No máximo duas famílias do Google Fonts. Sem sombra, brilho, 3D, textura ou degradê de muitas cores.
- Nada de símbolo de conselho profissional, selo de qualidade, ® ou ™.

## 4. HTML de cada opção
Siga `html-da-arte` (segurança, endereços, fontes), com estas diferenças:
- **Formato:** `2:1` = 1600×800 para logo horizontal, `1:1` = 1080×1080 para logo empilhada ou selo. Só estes dois.
- **Fundo transparente:** não pinte `html`, `body` nem uma caixa atrás da logo. O Mac salva em PNG transparente.
- **Só a logo na página**, centralizada, ocupando de 85% a 92% da largura ou da altura, sem cortar nada.
  Sem título, legenda, paleta, moldura, simulação de cartão ou texto explicando.

## 5. Formato da resposta
Responda **somente** com um bloco JSON:

```json
{
  "titulo": "Opções de logo — Nome do cliente",
  "resumo": "1 a 3 frases: o que as opções têm em comum e qual você recomenda, e por quê",
  "artes": [
    { "nome": "Opção 1 - Nome curto da ideia", "formato": "2:1", "conceito": "1 ou 2 frases: a ideia e onde ela funciona melhor", "html": "<!DOCTYPE html>…" }
  ],
  "memorias": [],
  "aprendizados_oficio": [],
  "proposta_habilidade": null
}
```
Num AJUSTE, devolva as três opções outra vez: refaça a que a equipe comentou e use as outras para explorar o mesmo pedido.
