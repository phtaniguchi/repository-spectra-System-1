---
name: html-da-arte
description: Regras técnicas obrigatórias para montar uma arte da Spectra em HTML que o Mac transforma em PNG. Use em toda arte.
---

# HTML da arte (regras técnicas)

O Mac abre cada `html` num navegador sem JavaScript, do tamanho exato do formato, e tira a foto da tela.
Se uma regra abaixo for quebrada, a arte é **recusada** e o pedido volta com erro.

1. **Tamanho fixo pelo formato:** `4:5` = 1080×1350, `1:1` = 1080×1080, `9:16` = 1080×1920.
   No CSS: `html,body{margin:0;width:1080px;height:1350px;overflow:hidden}` (troque a altura pelo formato).
2. **Página completa e independente:** `<!DOCTYPE html>`, `<meta charset="utf-8">`, CSS dentro de `<style>`.
   **Sem `<script>`**, sem `<iframe>`, sem formulário, sem `<base>`, sem `<meta http-equiv>`.
3. **Endereços permitidos (só estes):**
   - fontes: `https://fonts.googleapis.com/…` (via `<link rel="stylesheet">`) e `https://fonts.gstatic.com/…`;
   - imagens do cliente e logo: exatamente a `url` que veio em `fotos` ou `kit_visual.logo_url`;
   - `data:image/svg+xml,…` para formas simples;
   - em `criar_capa`, o código do quadro do vídeo no lugar do endereço: `<img src="{{quadro-3}}">`.
   Qualquer outro endereço (outro site, arquivo do computador, `file:`) faz a arte ser recusada.
4. **Fontes:** use a fonte do kit pelo Google Fonts (`family=Nome+Da+Fonte:wght@400;700&display=block`).
   Sem fonte no kit: `Inter` ou `Montserrat`. Sempre tenha uma reserva: `font-family:'Inter',Arial,sans-serif`.
5. **Fotos:** `<img>` ou `background-image` com `object-fit:cover` / `background-size:cover`. Para texto sobre foto,
   ponha uma camada escura ou clara semitransparente por baixo do texto para dar leitura.
6. **Texto legível no celular:** título de 64 a 110 px, apoio de 34 a 44 px, nada abaixo de 26 px.
   Margem de segurança de 80 px nas bordas (no 9:16, deixe 250 px livres em cima e embaixo).
7. **Contraste:** texto escuro em fundo claro ou o contrário. Nada de texto sobre área movimentada da foto sem camada.
8. **Leve:** até 60 KB de HTML por arte. SVG simples para ícones e formas; nada de imagem em base64 grande.
