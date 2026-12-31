// Peças de edição escritas por nós (gancho, pergunta, cartão, imagem, estilos de legenda) e as cenas prontas do editor instalado no Mac,
// preenchidas com o que o Claude decidiu. Tudo vai para a cópia do projeto; o editor original nunca muda.
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const html = (t) => String(t ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const rico = (t) => html(t).split("*").map((p, i) => (i % 2 ? `<b>${p}</b>` : p)).join("");
const js = (x) => JSON.stringify(x).replace(/</g, "\\u003c").replace(/[\u2028\u2029]/g, " ");
const FONTE = `@font-face{font-family:Montserrat;src:url("assets/fontes/Montserrat.ttf") format("truetype");font-weight:100 900;font-display:block}`;

const cena = (proj, id, de, ate, nome, css, corpo, script, extra = {}) => {
  const dur = +(ate - de).toFixed(3);
  writeFileSync(join(proj, "compositions", "cenas", `${id}.html`), `<template id="${id}-template">
<style>
${FONTE}
#root{position:absolute;inset:0;font-family:Montserrat}
${css}
</style>
<div id="root" data-composition-id="${id}" data-width="1080" data-height="1920" data-duration="${dur.toFixed(3)}">${corpo}</div>
<script>
(function () {
const C = Object.assign({ rosto: null, moldura: null, cores: { papel: "#ffffff", tinta: "#1b1924", destaque: "#6a45c9", base: "#c7b7ef", linha: "#dddddd" } }, (window.__cenas || {})["${id}"] || {});
const D = ${dur}, $ = (i) => document.getElementById("${id}-" + i);
const luz = (h) => { const v = [1, 3, 5].map((i) => parseInt(String(h).slice(i, i + 2), 16) / 255).map((x) => (x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4)); return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2]; };
const sobre = (f) => (luz(f) > 0.3 ? "#141014" : "#ffffff");
const tl = gsap.timeline({ paused: true });
${script}
window.__timelines["${id}"] = tl;
})();
</script>
</template>
`);
  return { arquivo: `compositions/cenas/${id}.html`, de, ate, nome, ...extra };
};

/** Lugar do texto: acima da cabeça quando cabe; senão embaixo do rosto. Encolhe a letra até caber na altura livre. */
const LUGAR = `
const cx = $("cx"), tx = $("tx"), R = C.rosto, alto = R ? Math.min(R.topo + 30, 900) - 240 : 420, emCima = alto >= 190;
const livre = emCima ? alto : 330;
let fs = parseFloat(getComputedStyle(tx).fontSize);
const cabe = () => cx.offsetHeight <= livre && cx.scrollWidth <= 802;
while (fs > 34 && !cabe()) { fs -= 2; tx.style.fontSize = fs + "px"; }
const h = cx.offsetHeight;
cx.style.top = (emCima ? Math.round(240 + Math.max(0, (Math.min(alto, 420) - h) / 2)) : Math.max(1150, Math.min(1500 - h, Math.round((R ? R.y1 : 1000) + 90)))) + "px";`;

const caixaDeTexto = (id, css) => `#${id}-cx{position:absolute;left:140px;width:800px;top:260px;text-align:center;opacity:0}
#${id}-tx{font-size:68px;line-height:1.16;font-weight:900;overflow-wrap:break-word}
#${id}-tx b{font-weight:900}
${css}`;

const GANCHOS = {
  manchete: { css: (i) => `#${i}-cx{padding:0}#${i}-tx{background:#ffffff;color:#141014;padding:26px 34px;border-radius:6px;box-shadow:0 18px 40px rgba(0,0,0,.4)}#${i}-tx b{box-shadow:inset 0 -.32em 0 rgba(120,120,120,.3)}#${i}-fx{height:14px;margin-bottom:0;border-radius:6px 6px 0 0}`,
    corpo: (i, t) => `<div id="${i}-fx"></div><div id="${i}-tx">${t}</div>`, js: `$("fx").style.background = C.cores.destaque;` },
  tarjas: { css: (i) => `#${i}-tx{line-height:1.46;text-transform:uppercase}#${i}-tx span{padding:.06em .32em;-webkit-box-decoration-break:clone;box-decoration-break:clone;color:#ffffff;background:#141014}`,
    corpo: (i, t) => `<div id="${i}-tx"><span id="${i}-ff">${t}</span></div>`, js: `$("ff").style.background = C.cores.destaque; $("ff").style.color = sobre(C.cores.destaque);` },
  balao: { css: (i) => `#${i}-tx{background:#ffffff;color:#1b1924;font-weight:800;padding:30px 40px;border-radius:46px;box-shadow:0 16px 36px rgba(0,0,0,.35)}#${i}-pt{width:0;height:0;margin:-2px auto 0 140px;border-left:22px solid transparent;border-right:22px solid transparent;border-top:34px solid #ffffff}`,
    corpo: (i, t) => `<div id="${i}-tx">${t}</div><div id="${i}-pt"></div>`, js: `for (const b of tx0.querySelectorAll("b")) b.style.color = luz(C.cores.destaque) > 0.4 ? "#1b1924" : C.cores.destaque;` },
  marca_texto: { css: (i) => `#${i}-tx{line-height:1.42;color:#141014}#${i}-tx span{background:#ffe14d;padding:.04em .26em;-webkit-box-decoration-break:clone;box-decoration-break:clone}`,
    corpo: (i, t) => `<div id="${i}-tx"><span>${t}</span></div>`, js: "" },
  vidro: { css: (i) => `#${i}-tx{background:rgba(12,10,20,.78);color:#ffffff;font-weight:800;padding:30px 38px;border-radius:30px;box-shadow:inset 0 0 0 2px rgba(255,255,255,.22),0 18px 40px rgba(0,0,0,.35)}`,
    corpo: (i, t) => `<div id="${i}-tx">${t}</div>`, js: `for (const b of tx0.querySelectorAll("b")) b.style.color = luz(C.cores.base) > 0.2 ? C.cores.base : "#ffffff";` },
};

/** Título elegante: duas linhas leves, sem caixa. Em parede clara a letra é escura (tinta: { letra, forte }); em cena escura é branca, com uma sombra larga e suave. */
function cenaTitulo(skill, proj, id, { texto, de, ate, tinta }) {
  const { L, face } = comLetra(skill, proj, "elegante"), ps = String(texto).replace(/\*/g, "").trim().split(/\s+/), total = ps.join(" ").length;
  let k = ps.length, soma = 0; // quebra no meio da frase, nunca com palavra solta
  if (ps.length > 2) for (let i = 1, melhor = 1e9; i < ps.length; i++) { soma += ps[i - 1].length + 1; const d = Math.abs(soma - total / 2) + (/^(de|do|da|o|a|e|que|em|no|na|um|uma|com|para|pra|os|as|se)$/i.test(ps[i - 1]) ? 4 : 0); if (d < melhor) { melhor = d; k = i; } }
  const linhas = [ps.slice(0, k), ps.slice(k)].filter((l) => l.length);
  return cena(proj, id, de, ate, "Gancho", `${face}#${id}-som{position:absolute;left:0;top:0;width:1080px;height:1000px;opacity:0;background:${tinta ? "none" : "linear-gradient(rgba(8,6,14,.62),rgba(8,6,14,.42) 45%,rgba(8,6,14,.14) 75%,rgba(8,6,14,0))"}}
#${id}-cx{position:absolute;left:140px;width:800px;top:260px;text-align:center}
#${id}-tx{font-family:${L.familia};font-weight:${L.peso};letter-spacing:-.015em;font-size:104px;line-height:1.06;width:max-content;margin:0 auto;color:${tinta?.letra ?? "#ffffff"};text-shadow:${tinta ? "none" : "0 2px 14px rgba(0,0,0,.5)"}}
#${id}-tx .l{display:block;overflow:hidden;padding:.04em 0 .16em;margin-bottom:-.1em;white-space:nowrap}
#${id}-tx .l i{display:inline-block;font-style:normal}
#${id}-rg{width:0;height:5px;border-radius:3px;margin:24px auto 0}`,
    `<div id="${id}-som"></div><div id="${id}-cx"><div id="${id}-tx">${linhas.map((l, i) => `<span class="l"><i id="${id}-l${i}">${html(l.join(" "))}</i></span>`).join("")}</div><div id="${id}-rg"></div></div>`,
    `const cor = ${tinta ? js(tinta.forte) : "C.cores.base"}; $("rg").style.background = cor; ${linhas.length > 1 ? `$("l1").style.color = cor;` : ""} ${LUGAR}
tl.fromTo("#${id}-som",{opacity:0},{opacity:1,duration:0.4,ease:"none"},0);
${linhas.map((_, i) => `tl.fromTo("#${id}-l${i}",{yPercent:115},{yPercent:0,duration:0.7,ease:"power3.out"},${(0.05 + i * 0.22).toFixed(2)});`).join("\n")}
tl.fromTo("#${id}-rg",{width:0},{width:150,duration:0.6,ease:"power2.out"},0.55);
tl.to(["#${id}-cx","#${id}-som"],{opacity:0,duration:0.35,ease:"power1.in",immediateRender:false},D-0.37);`, { sobre_a_pessoa: true });
}

/** Gancho escrito, num dos estilos. */
export function cenaGancho(proj, id, estilo, { texto, de, ate, tinta }, skill) {
  if (estilo === "titulo") return cenaTitulo(skill, proj, id, { texto, de, ate, tinta });
  const g = GANCHOS[estilo] ?? GANCHOS.manchete;
  return cena(proj, id, de, ate, "Gancho", caixaDeTexto(id, g.css(id)), `<div id="${id}-cx">${g.corpo(id, rico(texto))}</div>`,
    `const tx0 = $("tx"); ${g.js} ${LUGAR}
tl.fromTo("#${id}-cx",{opacity:0,y:-46},{opacity:1,y:0,duration:0.32,ease:"back.out(1.6)"},0);
tl.to("#${id}-cx",{opacity:0,y:-24,duration:0.2,ease:"power2.in",immediateRender:false},D-0.22);`);
}

const LETRAS = {
  forte: { familia: "Montserrat", peso: 900, maiuscula: true, linha: 0.98, aperto: "-.04em", teto: 260, vao: [-6, 4] },
  alta: { familia: "AntonDest", peso: 400, maiuscula: true, linha: 1.24, aperto: "-.005em", teto: 330, vao: [-6, -8], fonte: ["anton/Anton-Regular.ttf", "Anton.ttf"] },
  leve: { familia: "FigtreeDest", peso: 700, maiuscula: false, linha: 1.08, aperto: "-.05em", teto: 260, vao: [-14, 4], fonte: ["figtree/Figtree-Variable.ttf", "Figtree.ttf"], tudo: true },
  // Limpa e Camadas: a mesma letra moderna da leve, um pouco mais aberta. Escolha do Pedro foi trocar a serifada.
  elegante: { familia: "FigtreeDest", peso: 700, maiuscula: false, linha: 1.08, aperto: "-.035em", teto: 190, vao: [-4, 0], fonte: ["figtree/Figtree-Variable.ttf", "Figtree.ttf"], tudo: true },
  mao: { familia: "CaveatDest", peso: 700, maiuscula: false, linha: 0.95, aperto: "0", teto: 330, vao: [-10, 0], fonte: ["caveat/Caveat-Variable.ttf", "CaveatDest.ttf"] },
};
/** Copia a letra para o projeto. Sem o arquivo neste Mac, usa a de reserva. Devolve a letra e o @font-face dela. */
function comLetra(skill, proj, letra) {
  const L = LETRAS[letra] ?? LETRAS.forte; if (!L.fonte) return { L, face: "" };
  const arq = join(skill, "assets", "fonts", L.fonte[0]); if (!existsSync(arq)) return comLetra(skill, proj, L.reserva ?? "forte");
  mkdirSync(join(proj, "assets", "fontes"), { recursive: true }); copyFileSync(arq, join(proj, "assets", "fontes", L.fonte[1]));
  return { L, face: `@font-face{font-family:${L.familia};src:url("assets/fontes/${L.fonte[1]}") format("${/woff2$/.test(L.fonte[1]) ? "woff2" : "truetype"}");font-weight:100 900;font-display:block}\n` };
}
/**
 * A frase falada no lugar da legenda: uma palavra enorme na cor da marca e o resto pequeno, encaixado antes e depois dela. Cada palavra entra quando é dita.
 * lugar: { emCima, y, h } é a faixa livre, medida no rosto. "lado" alterna para dois destaques seguidos não ficarem iguais; "calmo" troca a batida por uma subida suave.
 */
export function cenaDestaque(skill, proj, id, { partes, de, ate, letra, lugar, lado, calmo, fica }) {
  const { L, face } = comLetra(skill, proj, letra);
  const k0 = partes.findIndex((x) => x.forte), n = partes.filter((x) => x.forte).length, w = (x, i) => `<span class="w" id="${id}-w${i}">${html(L.maiuscula && x.forte ? x.t.toUpperCase() : x.t)}</span>`;
  const linha = (a, b, c) => (b > a ? `<div class="${c}" id="${id}-${c}">${partes.slice(a, b).map((x, i) => w(x, a + i)).join(" ")}</div>` : "");
  // Um escurecido largo e suave, que nasce na borda da tela, segura a leitura em parede clara sem virar mancha atrás da letra.
  const sombra = lugar.emCima ? `top:0;height:${Math.round(lugar.y + lugar.h + 60)}px;background:linear-gradient(rgba(8,6,14,.76),rgba(8,6,14,.68) 64%,rgba(8,6,14,0))` : `top:${Math.round(lugar.y - 160)}px;height:${Math.round(2080 - lugar.y)}px;background:linear-gradient(rgba(8,6,14,0),rgba(8,6,14,.72) 34%,rgba(8,6,14,.8))`;
  const css = `${face}#${id}-som{position:absolute;left:0;width:1080px;opacity:0;${sombra}}
#${id}-cx{position:absolute;left:160px;width:760px;text-align:${lado};transform-origin:${lado === "left" ? "0" : "50%"} 50%}
#${id}-cx .w{display:inline-block;opacity:0}
#${id}-cx .antes,#${id}-cx .depois{font-family:${L.tudo ? L.familia : "Montserrat"};font-weight:${L.tudo ? 600 : 700};font-size:62px;line-height:1.16;text-wrap:balance;letter-spacing:-.01em;color:#ffffff;text-shadow:0 2px 6px rgba(0,0,0,.6)}
#${id}-cx .antes{margin-bottom:${L.vao[0]}px}#${id}-cx .depois{margin-top:${L.vao[1]}px}
#${id}-forte{display:inline-block;font-family:${L.familia};font-weight:${L.peso};letter-spacing:${L.aperto};line-height:${L.linha};font-size:${L.teto}px;white-space:nowrap;text-shadow:0 8px 30px rgba(0,0,0,.45)}`;
  return cena(proj, id, de, ate, "Destaque", css, `<div id="${id}-som"></div><div id="${id}-cx" data-layout-allow-overlap>${linha(0, k0, "antes")}<div>${linha(k0, k0 + n, "forte")}</div>${linha(k0 + n, partes.length, "depois")}</div>`,
    `const cx = $("cx"), F = $("forte"), LUGAR = ${js(lugar)}, T = ${js(partes.map((x) => +Math.max(0, x.em - de).toFixed(3)))}, FORTE = [${k0}, ${k0 + n}];
F.style.color = C.cores.base;
let fs = ${L.teto}; const cabe = () => F.offsetWidth <= 716 && cx.offsetHeight <= LUGAR.h;
while (fs > 80 && !cabe()) { fs -= 4; F.style.fontSize = fs + "px"; }
const h = cx.offsetHeight; cx.style.top = Math.round(LUGAR.y + (LUGAR.h - h) * (LUGAR.emCima ? 0.75 : 0.5)) + "px";
tl.fromTo("#${id}-som",{opacity:0},{opacity:1,duration:0.2,ease:"none"},0);
T.forEach((t, i) => {
  const s = "#${id}-w" + i;
  if (i >= FORTE[0] && i < FORTE[1]) ${calmo ? `tl.fromTo(s,{opacity:0,y:50},{opacity:1,y:0,duration:0.45,ease:"power3.out"},t);` : `tl.fromTo(s,{opacity:0,scale:0.72,y:30},{opacity:1,scale:1,y:0,duration:0.28,ease:"back.out(1.2)"},t);`}
  else tl.fromTo(s,{opacity:0,y:14},{opacity:1,y:0,duration:0.12,ease:"power2.out"},t);
});
tl.fromTo("#${id}-cx",{scale:1},{scale:1.02,duration:D,ease:"none"},0);
${fica ? "" : `tl.to(["#${id}-cx","#${id}-som"],{opacity:0,duration:0.12,ease:"none",immediateRender:false},D-0.13);`}`, { sobre_a_pessoa: true });
}

/**
 * Limpa: a frase falada em letra elegante, ao lado do rosto quando a gravação tem espaço, ou acima da cabeça. Sem caixa e sem batida.
 * lugar: { x, y, w, h, lado } é a faixa livre, medida no rosto. "lado": left, right ou center.
 */
export function cenaFrase(skill, proj, id, { partes, de, ate, lugar, fica, tinta }) {
  const { L, face } = comLetra(skill, proj, "elegante"), { x, y, w, h, lado } = lugar, centro = lado === "center", TETO = centro ? 134 : 100;
  const som = tinta ? "left:0;top:0;width:1px;height:1px" : centro ? `left:0;top:0;width:1080px;height:${Math.round(y + h + 260)}px;background:linear-gradient(rgba(8,6,14,.62),rgba(8,6,14,.42) 45%,rgba(8,6,14,.14) 75%,rgba(8,6,14,0))` : `${lado}:0;top:0;width:${Math.round((lado === "left" ? x + w : 1080 - x) + 150)}px;height:1920px;background:linear-gradient(to ${lado === "left" ? "right" : "left"},rgba(8,6,14,.72),rgba(8,6,14,.5) 58%,rgba(8,6,14,0))`;
  return cena(proj, id, de, ate, "Frase", `${face}#${id}-som{position:absolute;opacity:0;${som}}
#${id}-cx{position:absolute;left:${Math.round(x)}px;width:${Math.round(w)}px;text-align:${lado === "right" ? "left" : lado}}
#${id}-tx{font-family:${L.familia};font-weight:${L.peso};letter-spacing:-.015em;font-size:${TETO}px;line-height:1.04;color:${tinta?.letra ?? "#ffffff"};text-shadow:${tinta ? "none" : "0 2px 14px rgba(0,0,0,.5)"};text-wrap:balance}
#${id}-tx span{display:inline-block;opacity:0}`,
    `<div id="${id}-som"></div><div id="${id}-cx"><div id="${id}-tx">${partes.map((p, i) => `<span id="${id}-w${i}"${p.forte ? ' class="f"' : ""}>${html(p.t)}</span>`).join(" ")}</div></div>`,
    `const cx = $("cx"), tx = $("tx"); for (const f of tx.querySelectorAll(".f")) f.style.color = ${tinta ? js(tinta.forte) : "C.cores.base"};
let fs = ${TETO}; const cabe = () => cx.offsetHeight <= ${Math.round(h)} && [...tx.children].every((s) => s.offsetWidth <= ${Math.round(w)});
while (fs > 52 && !cabe()) { fs -= 2; tx.style.fontSize = fs + "px"; }
cx.style.top = Math.round(${Math.round(y)} + (${Math.round(h)} - cx.offsetHeight) * ${centro ? 0.7 : 0.5}) + "px";
tl.fromTo("#${id}-som",{opacity:0},{opacity:1,duration:0.35,ease:"none"},0);
${partes.map((p, i) => `tl.fromTo("#${id}-w${i}",{opacity:0,y:22},{opacity:1,y:0,duration:0.5,ease:"power2.out"},${Math.max(0, p.em - de).toFixed(3)});`).join("\n")}
${fica ? "" : `tl.to(["#${id}-cx","#${id}-som"],{opacity:0,duration:0.25,ease:"none",immediateRender:false},D-0.26);`}`, { sobre_a_pessoa: true });
}

/**
 * Camadas: uma palavra, foto ou desenho entre a gravação e a pessoa recortada. O fundo escurece um pouco (parede clara fica como está: escurecida vira um cinza sujo) e a coisa desliza devagar: a profundidade aparece.
 * A cena vai para a camada de trás (atras: true); a pessoa por cima é posta pelo editor. topo: o alto da cabeça na tela.
 */
export function cenaCamada(skill, proj, id, { palavra, imagem, desenho, topo, de, ate, fica, tinta }) {
  const comum = `#${id}-som{position:absolute;inset:0;opacity:0;background:${tinta ? "none" : "rgba(8,6,14,.5)"}}`, sai = fica ? "" : `tl.to(["#${id}-som","#${id}-cx"],{opacity:0,duration:0.3,ease:"power1.in",immediateRender:false},D-0.32);`, entra = `tl.fromTo("#${id}-som",{opacity:0},{opacity:1,duration:0.35,ease:"none"},0);`;
  if (palavra) {
    const { L, face } = comLetra(skill, proj, "alta"), letras = [...palavra.toUpperCase()];
    return cena(proj, id, de, ate, "Atrás da pessoa", `${face}${comum}
#${id}-cx{position:absolute;left:0;width:1080px;text-align:center;top:300px}
#${id}-tx{display:inline-block;font-family:${L.familia};font-weight:${L.peso};line-height:1;white-space:nowrap;font-size:620px;text-shadow:${tinta ? "none" : "0 10px 50px rgba(0,0,0,.35)"}}
#${id}-tx i{display:inline-block;font-style:normal;white-space:pre}`,
      `<div id="${id}-som"></div><div id="${id}-cx" data-layout-allow-overlap><div id="${id}-tx">${letras.map((l, i) => `<i id="${id}-l${i}">${html(l)}</i>`).join("")}</div></div>`,
      // A cabeça cobre só a parte de baixo do meio da palavra; a metade de cima fica à vista.
      `const tx = $("tx"), TOPO = ${Math.round(topo)}; tx.style.color = ${tinta ? js(tinta.forte) : "C.cores.base"};
let fs = 620; while (fs > 130 && (tx.offsetWidth > 800 || TOPO - 0.62 * fs < 225)) { fs -= 6; tx.style.fontSize = fs + "px"; }
$("cx").style.top = Math.round(Math.max(200, TOPO - 0.66 * fs)) + "px";
${entra}
tl.fromTo("#${id}-tx i",{opacity:0,yPercent:46},{opacity:1,yPercent:0,duration:0.5,ease:"power3.out",stagger:${Math.min(0.05, 0.35 / letras.length).toFixed(3)}},0.05);
tl.fromTo("#${id}-cx",{x:-24,scale:1},{x:24,scale:1.04,duration:D,ease:"none"},0);
${sai}`, { atras: true, sobre_a_pessoa: true });
  }
  const [w, h] = imagem ? [imagem.w, imagem.h] : [1080, 900], y = Math.round(imagem ? Math.max(215, topo - h * 0.62) : Math.max(180, topo - 560));
  return cena(proj, id, de, ate, "Atrás da pessoa", `${comum}
#${id}-cx{position:absolute;left:${Math.round(540 - w / 2)}px;top:${y}px;width:${w}px;height:${h}px}
${imagem ? `#${id}-im{position:absolute;inset:0;border-radius:26px;background:url("${imagem.arquivo}") center/cover no-repeat;box-shadow:0 30px 70px rgba(0,0,0,.55),0 0 0 6px rgba(255,255,255,.92)}` : `#${id}-cx svg{position:absolute;inset:0;width:100%;height:100%;overflow:visible;filter:drop-shadow(0 22px 34px rgba(0,0,0,${tinta ? ".28" : ".5"}))}`}`,
    `<div id="${id}-som"></div><div id="${id}-cx">${imagem ? `<div id="${id}-im"></div>` : `<svg id="${id}-sv" viewBox="0 0 ${w} ${h}" xmlns="http://www.w3.org/2000/svg">${desenho.svg}</svg>`}</div>`,
    `${entra}
tl.fromTo("#${id}-cx",{x:-20,scale:1},{x:20,scale:1.05,duration:D,ease:"none"},0);
${imagem ? `tl.fromTo("#${id}-im",{opacity:0,y:130,rotation:-4},{opacity:1,y:0,rotation:-1.5,duration:0.6,ease:"power3.out"},0.05);` : desenho.script}
${sai}`, { atras: true, sobre_a_pessoa: true });
}

/** Cartão com a pergunta que o vídeo responde. */
export const cenaPergunta = (proj, id, { texto, de, ate }) => cena(proj, id, de, ate, "Pergunta",
  caixaDeTexto(id, `#${id}-cx{border-radius:34px;overflow:hidden;box-shadow:0 20px 44px rgba(0,0,0,.42);background:#ffffff}#${id}-tt{padding:16px 20px;font-size:32px;font-weight:800}#${id}-tx{font-size:58px;font-weight:800;color:#1b1924;padding:28px 36px 34px}`),
  `<div id="${id}-cx"><div id="${id}-tt">Pergunta</div><div id="${id}-tx">${rico(texto)}</div></div>`,
  `$("tt").style.background = C.cores.destaque; $("tt").style.color = sobre(C.cores.destaque); ${LUGAR}
tl.fromTo("#${id}-cx",{opacity:0,y:60},{opacity:1,y:0,duration:0.36,ease:"back.out(1.5)"},0);
tl.to("#${id}-cx",{opacity:0,y:-30,duration:0.22,ease:"power2.in",immediateRender:false},D-0.24);`);

/** Cartão pequeno acima da cabeça: título e uma linha. */
export const cenaCartao = (proj, id, { titulo, texto, de, ate }) => cena(proj, id, de, ate, "Cartão",
  caixaDeTexto(id, `#${id}-cx{left:200px;width:680px;border-radius:28px;padding:26px 34px;box-shadow:0 18px 40px rgba(0,0,0,.4)}#${id}-tx{font-size:52px}#${id}-sb{font-size:34px;line-height:1.25;font-weight:600;margin-top:8px}`),
  `<div id="${id}-cx"><div id="${id}-tx">${rico(titulo)}</div>${texto ? `<div id="${id}-sb">${html(texto)}</div>` : ""}</div>`,
  `$("cx").style.background = C.cores.papel; $("cx").style.color = C.cores.tinta; $("cx").style.borderBottom = "12px solid " + C.cores.destaque; for (const b of $("tx").querySelectorAll("b")) b.style.color = C.cores.destaque; ${LUGAR}
tl.fromTo("#${id}-cx",{opacity:0,y:-40},{opacity:1,y:0,duration:0.32,ease:"back.out(1.7)"},0);
tl.to("#${id}-cx",{opacity:0,y:-24,duration:0.2,ease:"power2.in",immediateRender:false},D-0.22);`, { sobre_a_pessoa: true });

/** Quanto dura a tela se dividindo, e voltando. */
export const DIVIDE = 0.5;
/** O painel de cima desce junto com a divisão e sobe com ela. "vem": empurra o anterior de lado; "fica": o próximo entra por cima; "sobra": o que passa do fim do trecho, para a volta. */
export const painel = (id, { de, vem, fica }) => `${de < 0.05 ? "" : vem ? `tl.fromTo("#${id}-pn",{x:1080},{x:0,duration:${DIVIDE},ease:"power3.inOut"},0);` : `tl.fromTo("#${id}-pn",{y:-960},{y:0,duration:${DIVIDE},ease:"power3.inOut"},0);`}
${fica ? "" : `tl.to("#${id}-pn",{y:-960,duration:${DIVIDE},ease:"power3.inOut",immediateRender:false},D-${DIVIDE});`}`;
/** Imagem na metade de cima (dividida) ou na tela toda com um vão para o quadro da pessoa (quadro). */
export function cenaImagem(proj, id, { arquivo, de, ate, modo, caixa, vem, fica }) {
  const [x, y, w, h] = caixa, r = 40;
  if (modo === "dividida") return cena(proj, id, de, ate, "Imagem", `#${id}-pn{position:absolute;left:0;top:0;width:1080px;height:${y}px;overflow:hidden}#${id}-im{position:absolute;inset:0;background:url("${arquivo}") center/cover no-repeat}`, `<div id="${id}-pn"><div id="${id}-im"></div></div>`,
    `${painel(id, { de, vem, fica })}
tl.fromTo("#${id}-im",{scale:1},{scale:1.06,duration:D,ease:"none"},0);`);
  const vao = `clip-path:path(evenodd,"M0 0H1080V1920H0Z M${x + r} ${y}H${x + w - r}A${r} ${r} 0 0 1 ${x + w} ${y + r}V${y + h - r}A${r} ${r} 0 0 1 ${x + w - r} ${y + h}H${x + r}A${r} ${r} 0 0 1 ${x} ${y + h - r}V${y + r}A${r} ${r} 0 0 1 ${x + r} ${y}Z");`;
  return cena(proj, id, de, ate, "Imagem", `#${id}-im{position:absolute;left:0;top:0;width:1080px;height:1920px;opacity:0;background:url("${arquivo}") center/1080px 1920px no-repeat;${vao}}`, `<div id="${id}-im"></div>`,
    `const f = C.moldura ? C.moldura.fechada_em : 0; tl.fromTo("#${id}-im",{opacity:0},{opacity:1,duration:0.2,ease:"none"},Math.max(0, f - 0.1));`);
}

const KIT = { notas: ["k2d_notas", "k2dn-"], medidor: ["k2d_medidor", "k2dg-"], comando: ["k2d_comando", "k2dm-"], busca: ["k2d_busca", "k2db-"], esquema: ["k2d_esquema", "k2dq-"] };
/** Cena pronta do editor instalado, com os nossos parâmetros. Tempos já em segundos da cena. */
export function cenaDoKit(skill, proj, id, tipo, param, { de, ate, nome }) {
  const [origem, prefixo] = KIT[tipo], arq = join(skill, "modelo-projeto", "compositions", "cenas", "2d", `${origem}.html`);
  let t = readFileSync(arq, "utf8");
  const bloco = /const PARAM = \{[\s\S]*?\n {2}\};/;
  if (!bloco.test(t)) throw new Error(`a cena ${origem} do editor mudou de formato`);
  t = t.replace(bloco, () => `const PARAM = ${js(param)};`).replaceAll(origem, id).replaceAll(prefixo, `${id}-`);
  writeFileSync(join(proj, "compositions", "cenas", `${id}.html`), t);
  return { arquivo: `compositions/cenas/${id}.html`, de, ate, nome, ...(param.area === "acima_do_rosto" ? { sobre_a_pessoa: true } : {}) };
}

// ---------- estilos da legenda grande ----------
const LEG_PY = `
def _spectra_leg(M, i, c, texto, estilo, b):
    """legenda grande num dos estilos da plataforma; a posição e o tempo continuam os do editor"""
    M.css('leg_spectra', """.cap .lw{display:inline-block;font-style:normal;margin:0 .11em}
.cap .lx{display:inline-block;line-height:1.2}
.lg-impacto{font-family:AntonLeg;font-weight:400;letter-spacing:1px;transform:skewX(-7deg);color:#ffe14d}
.lg-gigante{font-weight:900;position:relative;top:-26px}
.lg-caixa .lw{border-radius:.2em;padding:0 .14em;margin:0 .02em}
.lg-fita{background:$destaque;color:$sobre_destaque;padding:.1em .5em .12em;-webkit-text-stroke:0;text-shadow:none;transform:rotate(-2deg);box-shadow:0 10px 22px rgba(0,0,0,.35)}
.lg-papelaria{font-family:Caveat;font-weight:700;background:#fffdfd;color:#352c40;padding:.02em .5em .08em;border-radius:.3em;-webkit-text-stroke:0;text-shadow:none;box-shadow:0 .14em 0 -2px $base,0 16px 30px rgba(0,0,0,.35)}""")
    fs = 60
    palavras = [x['text'].rstrip(',.') if k == len(c) - 1 else x['text'] for k, x in enumerate(c)]
    if estilo in ('impacto', 'gigante', 'caixa', 'pulso', 'fita'):
        palavras = [w.upper() for w in palavras]
    junto = ' '.join(palavras)
    alvo = {'impacto': 92, 'gigante': 112, 'caixa': 62, 'pulso': 64, 'fita': 58, 'papelaria': 78}[estilo]
    larg = max(1.0, medir_texto(junto, 'Montserrat', 900, 100) / 100.0) * {'impacto': .62, 'papelaria': .62}.get(estilo, 1.0) + .28 * len(palavras)
    fs = int(min(alvo, 800 / larg))
    # na linha da divisão, metade da legenda fica sobre a imagem: a faixa escura segura a leitura
    faixa = ';background:rgba(14,11,20,.86);border-radius:.3em;padding:.04em .4em .1em' if M.bloco(c[0]['start'])['cena'] == 'moldura' else ''
    if estilo in ('fita', 'papelaria', 'impacto', 'gigante'):
        faixa = faixa if estilo in ('impacto', 'gigante') else ''
        return f'<span class="lx lg-{estilo}" style="font-size:{fs}px{faixa}">{escape(junto)}</span>'
    partes = []
    for k, w in enumerate(palavras):
        partes.append(f'<i class="lw" id="cap{i}w{k}">{escape(w)}</i>')
        ini, fim = c[k]['start'], (c[k + 1]['start'] if k + 1 < len(c) else b)
        if k == 0:
            ini = min(ini, max(c[0]['start'], M.T0))
        if estilo == 'caixa':
            M.FT(f'#cap{i}w{k}', {'backgroundColor': 'rgba(0,0,0,0)'}, {'backgroundColor': M.E['destaque'], 'duration': 0.05, 'ease': 'none'}, ini)
            if fim < b - 0.02:
                M.FT(f'#cap{i}w{k}', {'backgroundColor': M.E['destaque']}, {'backgroundColor': 'rgba(0,0,0,0)', 'duration': 0.05, 'ease': 'none'}, fim)
        else:
            M.FT(f'#cap{i}w{k}', {'color': '#ffffff', 'y': 0}, {'color': M.E['base'], 'y': -12, 'duration': 0.1, 'ease': 'power2.out'}, ini)
            if fim < b - 0.02:
                M.FT(f'#cap{i}w{k}', {'color': M.E['base'], 'y': -12}, {'color': '#ffffff', 'y': 0, 'duration': 0.12, 'ease': 'power2.in'}, fim)
    return f'<span class="lx lg-{estilo}" style="font-size:{fs}px{faixa}">{"".join(partes)}</span>'


def legendas(M):`;

/** Troca o desenho da legenda na cópia do projeto. Devolve false se o editor mudou por dentro (fica a padrão). */
export function estiloDaLegenda(skill, proj, estilo) {
  if (estilo === "padrao") return true;
  const arq = join(proj, "build.py"); let py = readFileSync(arq, "utf8");
  const linha = "        conteudo = _spectra_sobre(M, a, escape(texto), larg) if est == 'padrao' else f'<span>{escape(texto)}</span>'", fs = "        fs = F['fonte_leg']\n", fontes = "FONTES_CSS = '''";
  if (![linha, "\ndef legendas(M):", fs, fontes].every((x) => py.split(x).length === 2)) return false;
  py = py.replace("\ndef legendas(M):", () => LEG_PY).replace(linha, () => `        conteudo = _spectra_leg(M, i, c, texto, '${estilo}', b)`).replace(fs, () => `        fs = ${{ impacto: 92, gigante: 112, papelaria: 78 }[estilo] ?? 66}\n`);
  // A letra só vai para o projeto quando é usada: o editor recusa fonte citada sem arquivo.
  if (estilo !== "impacto") py = py.replace(/^\.lg-impacto\{.*\n/m, ""); else {
    const de = join(skill, "assets", "fonts", "anton", "Anton-Regular.ttf"); if (!existsSync(de)) return false;
    mkdirSync(join(proj, "assets", "fontes"), { recursive: true }); copyFileSync(de, join(proj, "assets", "fontes", "Anton.ttf"));
    py = py.replace(fontes, () => `${fontes}@font-face{font-family:AntonLeg;src:url("assets/fontes/Anton.ttf") format("truetype");font-weight:400;font-display:block}\n`);
  }
  writeFileSync(arq, py);
  return true;
}
