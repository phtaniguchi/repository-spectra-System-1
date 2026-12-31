// Corrigir o texto da arte sem refazer a arte: acha os textos da página que gerou a arte e troca só eles.
// A tela (prévia) e o Mac (PNG final) usam este mesmo arquivo. Sem dependências e sem navegador.

/** O que aparece dentro de uma linha de texto. Qualquer outra tag começa um texto novo. */
const NA_LINHA = new Set(["span", "em", "strong", "b", "i", "u", "s", "a", "small", "mark", "sup", "sub", "font", "tspan", "wbr", "br"]);
const PECAS = /<!--[\s\S]*?-->|<(head|style|script|title|template|noscript)\b[\s\S]*?<\/\1\s*>|<!(?:[^>]*)>|<\/?([a-z][\w:-]*)(?:"[^"]*"|'[^']*'|[^'">])*>/gi;

const LATIN1 = "nbsp iexcl cent pound curren yen brvbar sect uml copy ordf laquo not shy reg macr deg plusmn sup2 sup3 acute micro para middot cedil sup1 ordm raquo frac14 frac12 frac34 iquest Agrave Aacute Acirc Atilde Auml Aring AElig Ccedil Egrave Eacute Ecirc Euml Igrave Iacute Icirc Iuml ETH Ntilde Ograve Oacute Ocirc Otilde Ouml times Oslash Ugrave Uacute Ucirc Uuml Yacute THORN szlig agrave aacute acirc atilde auml aring aelig ccedil egrave eacute ecirc euml igrave iacute icirc iuml eth ntilde ograve oacute ocirc otilde ouml divide oslash ugrave uacute ucirc uuml yacute thorn yuml".split(" ");
const NOMES = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", rarr: "→", larr: "←", uarr: "↑", darr: "↓", bull: "•", hellip: "…", ndash: "–", mdash: "—", lsquo: "‘", rsquo: "’", ldquo: "“", rdquo: "”", trade: "™", euro: "€", check: "✓", ...Object.fromEntries(LATIN1.map((n, i) => [n, String.fromCharCode(160 + i)])) };
const ler = (s) => s.replace(/&(?:#x([0-9a-f]{1,6})|#(\d{1,7})|(\w+));/gi, (t, h, d, n) => {
  if (n) return Object.hasOwn(NOMES, n) ? NOMES[n] : t;
  const c = h ? parseInt(h, 16) : +d; return c > 0 && c <= 0x10ffff ? String.fromCodePoint(c) : t;
});
// As chaves viram código para um texto nunca se passar por {{quadro-1}}.
const escrever = (s) => s.replace(/&(?!\w+;)/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/\{/g, "&#123;").replace(/\u00a0/g, "&nbsp;").replace(/\n/g, "<br>");

/** Divide a página em pedaços e junta os que formam um mesmo texto na arte. */
function blocos(html) {
  const pedacos = [], lista = []; // pedacos: a página inteira, em ordem; lista: os textos
  let atual = null, fim = 0, fechou = false, abriu = false;
  const fechar = () => { if (atual?.letras.some((l) => l.c.trim())) lista.push(atual); atual = null; fechou = abriu = false; };
  const texto = (bruto) => {
    const n = pedacos.push({ bruto, tipo: "texto" }) - 1;
    atual ??= { letras: [] };
    const l = atual.letras, limpo = ler(bruto).replace(/[ \t\r\n\f]+/g, " ");
    if (!limpo) return;
    const antes = l.at(-1)?.c;
    // Dois trechos colados ("<span>Linha 1</span><span>Linha 2</span>") são linhas separadas na arte: na tela aparece uma quebra, que não existe na página.
    if (antes && !/\s/.test(antes) && !/^ /.test(limpo) && ((fechou && abriu) || ((fechou || abriu) && /[\p{L}\p{N}]/u.test(antes) && /^[\p{L}\p{N}]/u.test(limpo)))) l.push({ c: "\n", p: -1 });
    if (limpo.trim()) fechou = abriu = false;
    for (const c of limpo) { if (c === " " && (!l.length || /[ \n]/.test(l.at(-1).c))) continue; l.push({ c, p: n }); }
  };
  for (const m of html.matchAll(PECAS)) {
    if (m.index > fim) texto(html.slice(fim, m.index));
    fim = m.index + m[0].length;
    const tag = m[2]?.toLowerCase(), n = pedacos.push({ bruto: m[0], tipo: tag === "br" ? "quebra" : "tag" }) - 1;
    if (!tag && !m[1]) continue; // comentário
    if (!NA_LINHA.has(tag)) { fechar(); continue; }
    if (tag === "br") { atual ??= { letras: [] }; if (atual.letras.at(-1)?.c === " ") atual.letras.pop(); atual.letras.push({ c: "\n", p: n }); fechou = abriu = false; }
    else if (tag !== "wbr") { if (m[0][1] === "/") fechou = true; else abriu = true; }
  }
  if (fim < html.length) texto(html.slice(fim));
  fechar();
  for (const b of lista) {
    while (b.letras.length && !b.letras[0].c.trim() && b.letras[0].c !== "\u00a0") b.letras.shift();
    while (b.letras.length && /[ \n]/.test(b.letras.at(-1).c)) b.letras.pop();
  }
  return { pedacos, lista };
}
const emTexto = (letras) => letras.map((l) => l.c).join("");

/** Os textos da arte, na ordem em que estão na página. */
export const textosDaArte = (html) => blocos(String(html ?? "")).lista.map((b, i) => ({ i, texto: emTexto(b.letras) }));

/** O texto digitado, como ele fica na arte. */
export const arrumarTexto = (t) => String(t ?? "").replace(/\r/g, "").replace(/[\u0000-\u0009\u000b-\u001f\u007f\u200b\u2028\u2029\ufeff]/g, " ").replace(/ +/g, " ").replace(/ ?\n ?/g, "\n").replace(/^[ \n]+|[ \n]+$/g, "").slice(0, 2000);

/** Palavras iguais nos dois textos, para o destaque (cor, negrito) continuar na palavra certa. */
function comparar(a, b) {
  const L = Array.from({ length: a.length + 1 }, () => new Uint16Array(b.length + 1));
  for (let i = a.length - 1; i >= 0; i--) for (let j = b.length - 1; j >= 0; j--) L[i][j] = a[i] === b[j] ? L[i + 1][j + 1] + 1 : Math.max(L[i + 1][j], L[i][j + 1]);
  const partes = []; let i = 0, j = 0, x = null;
  while (i < a.length || j < b.length) {
    if (i < a.length && j < b.length && a[i] === b[j]) { if (x) partes.push(x); x = null; partes.push({ sai: [a[i++]], entra: [b[j++]] }); continue; }
    x ??= { sai: [], entra: [] };
    if (j >= b.length || (i < a.length && L[i + 1][j] >= L[i][j + 1])) x.sai.push(a[i++]); else x.entra.push(b[j++]);
  }
  if (x) partes.push(x);
  // Mesma quantidade de palavras: troca uma por uma.
  return partes.flatMap((p) => (p.sai.length === p.entra.length ? p.sai.map((s, k) => [s, p.entra[k]]) : [[p.sai.join(""), p.entra.join("")]]));
}

function novasLetras(letras, para, pedacos) {
  const palavras = (t) => t.match(/\s|[^\s]+/gu) ?? [], ehTexto = (l) => l && l.p >= 0 && pedacos[l.p].tipo === "texto";
  const sai = []; let k = 0;
  for (const [de, por] of comparar(palavras(emTexto(letras)), palavras(para))) {
    const velhas = letras.slice(k, k + [...de].length), novas = [...por]; k += velhas.length;
    let ini = 0, fim = 0;
    while (ini < velhas.length && ini < novas.length && velhas[ini].c === novas[ini]) ini++;
    while (fim < velhas.length - ini && fim < novas.length - ini && velhas.at(-1 - fim).c === novas.at(-1 - fim)) fim++;
    sai.push(...velhas.slice(0, ini));
    const meio = novas.slice(ini, novas.length - fim);
    if (meio.length) {
      const dono = velhas.slice(ini, velhas.length - fim).find(ehTexto) ?? sai.findLast(ehTexto) ?? letras.slice(k - fim).find(ehTexto) ?? letras.find(ehTexto);
      sai.push(...meio.map((c) => ({ c, p: dono.p })));
    }
    if (fim) sai.push(...velhas.slice(velhas.length - fim));
  }
  return sai;
}

/** Troca os textos pedidos e devolve a página. Todo o resto dela sai igual, letra por letra. */
export function trocarTextos(html, trocas) {
  const { pedacos, lista } = blocos(String(html ?? ""));
  for (const t of trocas) {
    const b = lista[t.i];
    if (!b || emTexto(b.letras) !== t.de) throw new Error("o texto desta arte não é mais o mesmo");
    const para = arrumarTexto(t.para);
    if (para === t.de) continue;
    const novas = novasLetras(b.letras, para, pedacos), junta = (l, n) => l.filter((x) => x.p === n).map((x) => x.c).join("");
    for (const n of new Set(b.letras.map((l) => l.p))) {
      if (n < 0) continue;
      const p = pedacos[n], antes = junta(b.letras, n), depois = junta(novas, n);
      if (antes === depois) continue;
      if (p.tipo === "quebra") { p.bruto = ""; continue; }
      // O espaço das pontas, que o navegador junta com o vizinho, continua lá.
      p.bruto = depois && `${/^\s/.test(p.bruto) && !/^\s/.test(antes) ? " " : ""}${escrever(depois)}${/\s$/.test(p.bruto) && !/\s$/.test(antes) ? " " : ""}`;
    }
  }
  return pedacos.map((p) => p.bruto).join("");
}
