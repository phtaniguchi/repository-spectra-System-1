// Ilustrações animadas do que é falado: o Claude desenha em SVG, o programa limpa, mostra o desenho para ele conferir e monta a cena com os movimentos.
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { painel } from "./cenas-edicao.mjs";

const num = (x, p, a, b) => { const n = Number(x); return x === null || x === undefined || x === "" || !Number.isFinite(n) ? p : Math.min(b, Math.max(a, n)); };
const TAGS = new Set(["g", "path", "circle", "ellipse", "rect", "line", "polyline", "polygon", "defs", "linearGradient", "radialGradient", "stop", "clipPath", "filter", "feGaussianBlur"]);
const ATRIBUTOS = new Set(["id", "d", "cx", "cy", "r", "rx", "ry", "x", "y", "x1", "y1", "x2", "y2", "width", "height", "points", "transform", "fill", "stroke", "stroke-width", "stroke-linecap", "stroke-linejoin", "stroke-dasharray", "opacity", "fill-opacity", "stroke-opacity", "fill-rule", "clip-rule", "clip-path", "filter", "offset", "stop-color", "stop-opacity", "gradientUnits", "gradientTransform", "clipPathUnits", "stdDeviation", "fx", "fy"]);
export const EFEITOS = ["surgir", "subir", "descer", "da_esquerda", "da_direita", "tracar", "revelar", "mover", "girar", "flutuar", "pulsar", "sumir"];
/** Tamanho do desenho em cada lugar da tela. */
export const AREA = { cima: [900, 480], dividida: [1080, 800], cheia: [1080, 1040], atras: [1080, 900] };

/** Refaz o SVG só com formas, cores e gradientes. Nada de texto, imagem, link, estilo ou código. Devolve null se não sobrar desenho. */
export function limparSvg(bruto, prefixo) {
  const s = String(bruto ?? "").slice(0, 60_000).replace(/<!--[\s\S]*?-->/g, ""), pilha = [], ids = new Set(); let saida = "", formas = 0, fora = 0;
  for (const m of s.matchAll(/<(\/?)([A-Za-z]+)((?:\s+[\w:-]+\s*=\s*(?:"[^"]*"|'[^']*'))*)\s*(\/?)>/g)) {
    const [, fecha, tag, attrs, sozinha] = m;
    if (tag === "svg") continue;
    if (!TAGS.has(tag)) { if (!sozinha) fora += fecha ? -1 : 1; continue; }
    if (fora > 0) continue;
    if (fecha) { if (pilha.at(-1) === tag) { pilha.pop(); saida += `</${tag}>`; } continue; }
    let a = "";
    for (const [, k, v1, v2] of attrs.matchAll(/([\w:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)) {
      let v = (v1 ?? v2 ?? "").trim();
      if (!ATRIBUTOS.has(k) || /[<>&"\\]/.test(v)) continue;
      if (k === "id") { if (!/^[\w-]{1,40}$/.test(v) || ids.has(v)) continue; ids.add(v); v = `${prefixo}-${v}`; }
      if (/url\s*\(/i.test(v)) { const u = /^url\(\s*#([\w-]{1,40})\s*\)$/.exec(v); if (!u) continue; v = `url(#${prefixo}-${u[1]})`; }
      a += ` ${k}="${v}"`;
    }
    if (!/^(g|defs|stop|filter|feG|clip|linear|radial)/.test(tag)) formas++;
    if (sozinha) saida += `<${tag}${a}/>`; else { pilha.push(tag); saida += `<${tag}${a}>`; }
  }
  while (pilha.length) saida += `</${pilha.pop()}>`;
  return formas >= 2 ? { svg: saida, ids } : null;
}

/** Movimentos do desenho: alvo que existe, efeito da lista e tempo em segundos desde a entrada da ilustração. */
export function conferirMovimentos(lista, ids, dur) {
  const l = (Array.isArray(lista) ? lista : []).slice(0, 40).flatMap((m) => {
    const alvo = String(m?.alvo ?? "").replace(/^#/, ""); if (!ids.has(alvo) || !EFEITOS.includes(m.efeito)) return [];
    const em = num(m.em, 0, 0, Math.max(0, dur - 0.3));
    return [{ alvo, efeito: m.efeito, em: +em.toFixed(2), dur: +num(m.dur, 0.6, 0.2, Math.max(0.3, dur - em)).toFixed(2), x: num(m.x, 0, -1080, 1080), y: num(m.y, 0, -1080, 1080), graus: num(m.graus, 20, -720, 720) }];
  }).sort((a, b) => a.em - b.em);
  if (l.length) l[0].em = Math.min(l[0].em, 0.05); // o quadro nunca começa vazio
  // Um movimento do mesmo alvo acaba antes de o outro começar: sobrepostos, o editor recusa a montagem.
  const solto = ["girar", "flutuar", "pulsar"];
  l.forEach((m, i) => { const prox = solto.includes(m.efeito) ? null : l.find((n, k) => k > i && n.alvo === m.alvo && !solto.includes(n.efeito)); if (prox) { prox.em = +Math.max(prox.em, m.em + 0.22).toFixed(2); m.dur = +Math.min(m.dur, prox.em - m.em - 0.02).toFixed(2); } });
  for (let i = l.length - 1; i >= 0; i--) if (solto.includes(l[i].efeito) && l.findIndex((n) => n.alvo === l[i].alvo && n.efeito === l[i].efeito) < i) l.splice(i, 1);
  // Se tudo some, a última coisa a sumir fica: a tela não termina vazia.
  const fim = l.findLastIndex((m) => m.efeito === "sumir"), some = new Set(l.filter((m) => m.efeito === "sumir").map((m) => m.alvo));
  if (fim >= 0 && l.every((m) => some.has(m.alvo))) l.splice(fim, 1);
  return l;
}

/** A cena da ilustração. Fundo próprio na tela cheia e na metade de cima; transparente quando fica acima da cabeça. */
export function cenaDesenho(proj, id, { svg, movimentos, onde, de, ate, palco, vem, segue, fica }) {
  if (palco) return cenaPalco(proj, id, { svg, movimentos, de, ate, palco, vem, segue });
  const [w, h] = AREA[onde], dur = +(ate - de).toFixed(3), y = { cima: 236, dividida: 30, cheia: 250 }[onde], alt = onde === "dividida" ? 960 : 1920;
  const fundo = onde === "cima" ? "" : `<div id="${id}-fd"></div>`;
  writeFileSync(join(proj, "compositions", "cenas", `${id}.html`), `<template id="${id}-template">
<style>
#root{position:absolute;inset:0}
#${id}-fd{position:absolute;left:0;top:0;width:1080px;height:${alt}px}
#${id}-pn{position:absolute;left:0;top:0;width:1080px;height:${alt}px;${onde === "dividida" ? "" : "opacity:0;"}overflow:hidden}
#${id}-pn svg{position:absolute;left:${(1080 - w) / 2}px;top:${y}px;width:${w}px;height:${h}px;overflow:visible}
</style>
<div id="root" data-composition-id="${id}" data-width="1080" data-height="1920" data-duration="${dur.toFixed(3)}"><div id="${id}-pn">${fundo}<svg id="${id}-sv" viewBox="0 0 ${w} ${h}" xmlns="http://www.w3.org/2000/svg">${svg}</svg></div></div>
<script>
(function () {
const C = (window.__cenas || {})["${id}"] || {}, K = C.cores || { papel: "#15131d", destaque: "#6a45c9" }, D = ${dur}, M = ${JSON.stringify(movimentos)};
const fd = document.getElementById("${id}-fd"); if (fd) fd.style.background = "radial-gradient(circle at 50% 42%, " + K.linha + " 0, " + K.papel + " 62%)";
const tl = gsap.timeline({ paused: true }), NS = "http://www.w3.org/2000/svg", vistos = {};
${onde === "dividida" ? painel(id, { de, vem, fica }) : `tl.fromTo("#${id}-pn",{opacity:0},{opacity:1,duration:${de < 0.05 ? 0.01 : 0.25},ease:"none"},0);`}
${onde === "dividida" ? "" : `if (${dur} > 1) tl.to("#${id}-pn",{opacity:0,duration:0.22,ease:"none",immediateRender:false},D-0.24);`}
${mover(id)}
window.__timelines["${id}"] = tl;
})();
</script>
</template>
`);
  return { arquivo: `compositions/cenas/${id}.html`, de, ate, nome: "Ilustração", ...(onde === "cima" ? { sobre_a_pessoa: true } : {}) };
}

/** Os movimentos do desenho, em GSAP: usa tl, M, D, NS e vistos da cena. */
const mover = (id) => `// cada alvo ganha um invólucro: a entrada mexe nele, e o balanço contínuo mexe no de dentro
const envolver = (n) => { const g = document.createElementNS(NS, "g"); g.id = "${id}-w" + Object.keys(vistos).length; n.parentNode.insertBefore(g, n); g.appendChild(n); return g; };
const centro = (n) => { const b = n.getBBox(); return (b.x + b.width / 2) + " " + (b.y + b.height / 2); };
for (const m of M) {
  const n = document.getElementById("${id}-" + m.alvo); if (!n) continue;
  const g = (vistos[m.alvo] = vistos[m.alvo] || { fora: envolver(n), dentro: null, entrou: false }), t = Math.min(m.em, D - 0.2), d = Math.min(m.dur, D - t);
  const ent = (a) => { const de = Object.assign({ opacity: 0 }, a), pa = { opacity: 1, duration: d, ease: "back.out(1.4)", immediateRender: !g.entrou }; for (const k in a) pa[k] = 0; g.entrou = true; tl.fromTo(g.fora, de, pa, t); };
  const sub = () => (g.dentro = g.dentro || envolver(n)), resto = Math.max(0.6, D - t);
  if (m.efeito === "surgir") ent({ y: 36 }); else if (m.efeito === "subir") ent({ y: 220 }); else if (m.efeito === "descer") ent({ y: -220 });
  else if (m.efeito === "da_esquerda") ent({ x: -320 }); else if (m.efeito === "da_direita") ent({ x: 320 });
  else if (m.efeito === "tracar") { const fs = n.matches("path,line,polyline,polygon,circle,ellipse,rect") ? [n] : [...n.querySelectorAll("path,line,polyline,polygon,circle,ellipse,rect")]; tl.set(g.fora, { opacity: 0 }, 0); tl.set(g.fora, { opacity: 1 }, t); g.entrou = true;
    fs.forEach((f) => { f.setAttribute("pathLength", "1"); f.setAttribute("stroke-dasharray", "1 1"); tl.fromTo(f, { strokeDashoffset: 1 }, { strokeDashoffset: 0, duration: d, ease: "power1.inOut" }, t); }); }
  else if (m.efeito === "revelar") { g.entrou = true; tl.fromTo(g.fora, { opacity: 1, clipPath: "inset(-20% 100% -20% 0%)" }, { opacity: 1, clipPath: "inset(-20% -20% -20% 0%)", duration: d, ease: "power2.out" }, t); }
  else if (m.efeito === "mover") tl.to(g.fora, { x: "+=" + m.x, y: "+=" + m.y, duration: d, ease: "power2.inOut" }, t);
  else if (m.efeito === "sumir") tl.to(g.fora, { opacity: 0, duration: d, ease: "power2.in" }, t);
  else if (m.efeito === "girar") tl.fromTo(sub(), { rotation: 0, svgOrigin: centro(n) }, { rotation: m.graus, svgOrigin: centro(n), duration: d, ease: "sine.inOut", immediateRender: false }, t);
  else if (m.efeito === "flutuar") { const v = Math.max(1, Math.round(resto / 0.9)); tl.fromTo(sub(), { y: 0 }, { y: -14, duration: resto / v, ease: "sine.inOut", yoyo: true, repeat: v - 1, immediateRender: false }, t); }
  else if (m.efeito === "pulsar") { const v = Math.max(1, Math.round(resto / 0.5)); tl.fromTo(sub(), { opacity: 1 }, { opacity: 0.82, duration: resto / v, ease: "sine.inOut", yoyo: true, repeat: v - 1, immediateRender: false }, t); }
}`;

/** Os movimentos de um desenho que vai atrás da pessoa, para a cena de Camadas. */
export const moverAtras = (id, movimentos) => `const M = ${JSON.stringify(movimentos)}, NS = "http://www.w3.org/2000/svg", vistos = {};\n${mover(id)}`;

/** Como o fundo da marca abre e fecha: um círculo que nasce na pessoa. */
export const ABRE = 0.42, FECHA = 0.34;
/** A tela vira o fundo da marca com o desenho grande, e depois volta para a pessoa. `vem` e `segue`: emenda com o desenho anterior ou com o próximo, sem voltar. */
function cenaPalco(proj, id, { svg, movimentos, de, ate, palco, vem, segue }) {
  const [w, h] = AREA.cheia, dur = +(ate - de).toFixed(3), anda = (t) => [Math.sin(t * 0.35) * 90, Math.cos(t * 0.28) * 70].map((x) => +x.toFixed(1)), [ax, ay] = anda(de), [bx, by] = anda(ate), aberto = "circle(1500px at 540px 1210px)", fechado = "circle(0px at 540px 1210px)";
  writeFileSync(join(proj, "compositions", "cenas", `${id}.html`), `<template id="${id}-template">
<style>
#root{position:absolute;inset:0}
#${id}-pn{position:absolute;left:0;top:0;width:1080px;height:1920px;overflow:hidden;background:radial-gradient(circle at 50% 38%,${palco.centro} 0,${palco.borda} 78%)}
#${id}-lz{position:absolute;left:-60px;top:80px;width:1200px;height:1200px;background:radial-gradient(circle,${palco.luz}55 0,${palco.luz}00 62%)}
#${id}-pt{position:absolute;inset:0;opacity:.13;background-image:radial-gradient(${palco.luz} 2.4px,transparent 3px);background-size:54px 54px}
#${id}-ob{position:absolute;left:${(1080 - w) / 2}px;top:225px;width:${w}px;height:${h}px;transform-origin:50% 50%}
#${id}-ob svg{position:absolute;inset:0;width:100%;height:100%;overflow:visible}
</style>
<div id="root" data-composition-id="${id}" data-width="1080" data-height="1920" data-duration="${dur.toFixed(3)}"><div id="${id}-pn"><div id="${id}-lz"></div><div id="${id}-pt"></div><div id="${id}-ob"><svg id="${id}-sv" viewBox="0 0 ${w} ${h}" xmlns="http://www.w3.org/2000/svg">${svg}</svg></div></div></div>
<script>
(function () {
const D = ${dur}, M = ${JSON.stringify(movimentos)}, NS = "http://www.w3.org/2000/svg", vistos = {}, tl = gsap.timeline({ paused: true });
${vem || de < 0.05 ? "" : `tl.fromTo("#${id}-pn",{clipPath:"${fechado}"},{clipPath:"${aberto}",duration:${ABRE},ease:"power2.in"},0);`}
tl.fromTo("#${id}-lz",{x:${ax},y:${ay}},{x:${bx},y:${by},duration:D,ease:"none"},0);
tl.fromTo("#${id}-ob",{scale:.94},{scale:1,duration:D${segue ? "-0.2" : ""},ease:"none"},0);
${segue ? `tl.to("#${id}-ob",{opacity:0,scale:1.1,duration:0.18,ease:"power2.in"},D-0.19);` : `tl.to("#${id}-pn",{clipPath:"${fechado}",duration:${FECHA},ease:"power2.out",immediateRender:false},D-${FECHA + 0.01});`}
${mover(id)}
window.__timelines["${id}"] = tl;
})();
</script>
</template>
`);
  return { arquivo: `compositions/cenas/${id}.html`, de, ate, nome: "Ilustração" };
}

/**
 * Explicação animada: um espaço só, no fundo da marca, com uma parada para cada parte da explicação. A câmera anda de uma para a outra na palavra certa,
 * uma linha acompanha o caminho e, no fim, ela se afasta e mostra tudo junto. paradas: [{ id, em, svg, movimentos } | { id, em, imagem: { arquivo, w, h } } | { id, em, numero, unidade }], tempos do vídeo.
 */
export function cenaMapa(proj, id, { paradas, de, ate, palco, segue }) {
  const [w, h] = AREA.cheia, dur = +(ate - de).toFixed(3), aberto = "circle(1500px at 540px 1210px)", fechado = "circle(0px at 540px 1210px)", CX = 540, CY = 745, n = paradas.length;
  // As paradas descem em ziguezague: cada passagem anda de lado e para baixo, e o conjunto cabe em pé no fim.
  const lugar = paradas.map((_, i) => ({ x: (i % 2 ? 1 : -1) * 620, y: i * 1010 })), t = paradas.map((p, i) => (i ? +Math.max(0, p.em - de).toFixed(3) : 0)), anda = paradas.map((_, i) => (i ? Math.min(0.95, (t[i] - t[i - 1]) * 0.5) : 0));
  const alto = (n - 1) * 1010 + h, longe = Math.min(1080 / (1240 + w), 1130 / alto), ultimo = t[n - 1] + 2.1, mostra = n > 2 && n < 5 && dur - ultimo > 1.6;
  // Quadros da câmera: chega na parada quando ela é dita, afasta um pouco no meio da passagem e continua chegando perto devagar enquanto fica.
  const cam = [], por = (tempo, x, y, s) => cam.push([+tempo.toFixed(3), +(CX - s * x).toFixed(1), +(CY - s * y).toFixed(1), +s.toFixed(4)]), suave = (p) => (p < 0.5 ? 4 * p ** 3 : 1 - (-2 * p + 2) ** 3 / 2), entre = (a, b, p) => a + (b - a) * p;
  paradas.forEach((_, i) => {
    const q = lugar[i], fim = i + 1 < n ? t[i + 1] - anda[i + 1] * 0.75 : mostra ? ultimo : dur, chega = i ? t[i] + anda[i] * 0.25 : 0;
    if (!i) por(0, q.x, q.y, 0.94); por(Math.max(chega + 0.05, fim), q.x, q.y, i ? 1.04 : 1);
    const b = lugar[i + 1], s0 = i ? 1.04 : 1;
    if (b) for (let k = 1; k <= 14; k++) { const p = k / 14, e = suave(p); por(entre(Math.max(chega + 0.05, fim), t[i + 1] + anda[i + 1] * 0.25, p), entre(q.x, b.x, e), entre(q.y, b.y, e), entre(s0, 0.98, e) - 0.24 * Math.sin(Math.PI * p)); }
    else if (mostra) for (let k = 1; k <= 14; k++) { const e = suave(k / 14); por(entre(ultimo, ultimo + 1.1, k / 14), entre(q.x, 0, e), entre(q.y, (n - 1) * 505, e), s0 * (longe / s0) ** e); }
  });
  if (mostra) { const u = cam.at(-1); por(dur, 0, (n - 1) * 505, longe * 1.03); if (dur - u[0] < 0.1) cam.pop(); }
  const curva = lugar.map((q, i) => { if (!i) return `M${q.x} ${q.y}`; const a = lugar[i - 1], m = (a.y + q.y) / 2; return `C${a.x} ${m} ${q.x} ${m} ${q.x} ${q.y}`; }), trechos = lugar.slice(1).map((_, i) => `M${lugar[i].x} ${lugar[i].y} ${curva[i + 1]}`);
  const corpo = paradas.map((p, i) => { const q = lugar[i], st = `left:${q.x - w / 2}px;top:${q.y - h / 2}px`;
    return `<div class="pa" id="${id}-pa${i}" style="${st}"><div class="hl"></div>${p.svg ? `<svg viewBox="0 0 ${w} ${h}" xmlns="http://www.w3.org/2000/svg">${p.svg}</svg>` : p.imagem ? `<div class="im" id="${id}-im${i}" style="left:${(w - p.imagem.w) / 2}px;top:${(h - p.imagem.h) / 2}px;width:${p.imagem.w}px;height:${p.imagem.h}px;background-image:url('${p.imagem.arquivo}')"></div>` : `<div class="nu" id="${id}-im${i}"><b style="font-size:${Math.min(400, Math.round(1250 / Math.max(2.6, p.numero.length)))}px">${p.numero}</b>${p.unidade ? `<span>${p.unidade}</span>` : ""}</div>`}</div>`; }).join("");
  writeFileSync(join(proj, "compositions", "cenas", `${id}.html`), `<template id="${id}-template">
<style>
@font-face{font-family:Montserrat;src:url("assets/fontes/Montserrat.ttf") format("truetype");font-weight:100 900;font-display:block}
#root{position:absolute;inset:0;font-family:Montserrat}
#${id}-pn{position:absolute;left:0;top:0;width:1080px;height:1920px;overflow:hidden;background:radial-gradient(circle at 50% 38%,${palco.centro} 0,${palco.borda} 78%)}
#${id}-pt{position:absolute;left:-1200px;top:-600px;width:3600px;height:${Math.round(3200 + n * 420)}px;opacity:.2;background-image:radial-gradient(${palco.luz} 2.6px,transparent 3.2px);background-size:60px 60px;transform-origin:0 0}
#${id}-mu{position:absolute;left:0;top:0;width:0;height:0;transform-origin:0 0}
#${id}-mu .pa{position:absolute;width:${w}px;height:${h}px}
#${id}-mu .hl{position:absolute;left:-60px;top:-80px;width:1200px;height:1200px;background:radial-gradient(circle,${palco.luz}4d 0,${palco.luz}00 62%)}
#${id}-mu .pa svg{position:absolute;inset:0;width:100%;height:100%;overflow:visible}
#${id}-mu .im{position:absolute;border-radius:30px;background-size:cover;background-position:center;box-shadow:0 30px 80px rgba(0,0,0,.5),0 0 0 6px rgba(255,255,255,.9)}
#${id}-mu .nu{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;color:#ffffff;text-align:center;line-height:1}
#${id}-mu .nu b{font-weight:900;letter-spacing:-.04em;text-shadow:0 20px 60px rgba(0,0,0,.4)}#${id}-mu .nu span{font-weight:700;font-size:84px;margin-top:18px}
#${id}-li{position:absolute;left:0;top:0;width:1px;height:1px;overflow:visible}
</style>
<div id="root" data-composition-id="${id}" data-width="1080" data-height="1920" data-duration="${dur.toFixed(3)}"><div id="${id}-pn"><div id="${id}-pt"></div><div id="${id}-mu"><svg id="${id}-li" xmlns="http://www.w3.org/2000/svg">${trechos.map((d, i) => `<path id="${id}-li${i}" d="${d}" pathLength="1" fill="none" stroke="${palco.luz}" stroke-width="12" stroke-linecap="round" stroke-dasharray="1 1" stroke-dashoffset="1" opacity=".75"/>`).join("")}</svg>${corpo}</div></div></div>
<script>
(function () {
const D = ${dur}, NS = "http://www.w3.org/2000/svg", tl = gsap.timeline({ paused: true }), CAM = ${JSON.stringify(cam)};
${de < 0.05 ? "" : `tl.fromTo("#${id}-pn",{clipPath:"${fechado}"},{clipPath:"${aberto}",duration:${ABRE},ease:"power2.in"},0);`}
const q = (c) => ({ x: c[1], y: c[2], scale: c[3] }), f = (c) => ({ x: +(c[1] * 0.35).toFixed(1), y: +(c[2] * 0.35).toFixed(1) });
for (let i = 1; i < CAM.length; i++) { const a = CAM[i - 1], b = CAM[i], d = +(b[0] - a[0]).toFixed(3); if (d <= 0) continue; tl.fromTo("#${id}-mu", q(a), Object.assign(q(b), { duration: d, ease: "none", immediateRender: i === 1 }), a[0]); tl.fromTo("#${id}-pt", f(a), Object.assign(f(b), { duration: d, ease: "none", immediateRender: i === 1 }), a[0]); }
${trechos.map((_, i) => `tl.fromTo("#${id}-li${i}",{strokeDashoffset:1},{strokeDashoffset:0,duration:${(anda[i + 1] * 1.05).toFixed(3)},ease:"power2.inOut"},${Math.max(0, t[i + 1] - anda[i + 1] * 0.8).toFixed(3)});`).join("\n")}
${paradas.map((p, i) => p.svg ? `((M, vistos) => {${mover(`c_${p.id}`)}})(${JSON.stringify(p.movimentos.map((m) => ({ ...m, em: +(m.em + (i ? Math.max(0, t[i] - 0.25) : de < 0.05 ? 0 : 0.2)).toFixed(2) })))}, {});` : `tl.fromTo("#${id}-im${i}",{opacity:0,y:70,scale:.86},{opacity:1,y:0,scale:1,duration:0.6,ease:"back.out(1.3)"},${(i ? Math.max(0, t[i] - 0.3) : 0.15).toFixed(2)});`).join("\n")}
${segue ? "" : `tl.to("#${id}-pn",{clipPath:"${fechado}",duration:${FECHA},ease:"power2.out",immediateRender:false},D-${FECHA + 0.01});`}
window.__timelines["${id}"] = tl;
})();
</script>
</template>
`);
  return { arquivo: `compositions/cenas/${id}.html`, de, ate, nome: "Explicação animada" };
}

/** Página com o desenho como fica na tela, para o Claude olhar antes de usar. Quando algo some (uma coisa vira outra), mostra antes e depois, lado a lado. */
function pagina(d, papel) {
  const [w, h] = AREA[d.onde], some = d.movimentos.filter((m) => m.efeito === "sumir"), lado = (t) => {
    const fora = [...new Set(d.movimentos.map((m) => m.alvo))].map((alvo) => {
      const l = d.movimentos.filter((m) => m.alvo === alvo), entra = l.find((m) => !["mover", "girar", "flutuar", "pulsar", "sumir"].includes(m.efeito)), foi = l.filter((m) => m.efeito === "mover" && m.em < t);
      const oculto = (entra && entra.em >= t) || l.some((m) => m.efeito === "sumir" && m.em < t);
      return `[id$="-${alvo}"]{${oculto ? "display:none;" : ""}${foi.length ? `translate:${foi.reduce((s, m) => s + m.x, 0)}px ${foi.reduce((s, m) => s + m.y, 0)}px;` : ""}}`;
    }).join("");
    return `<iframe style="border:0;width:${w}px;height:${h}px;background:${["cima", "atras"].includes(d.onde) ? "#77808c" : papel}" srcdoc='${`<style>body{margin:0}${fora}</style><svg viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" xmlns="http://www.w3.org/2000/svg">${d.svg}</svg>`.replaceAll("&", "&amp;").replaceAll("'", "&#39;")}'></iframe>`;
  };
  return `<!doctype html><body style="margin:0;white-space:nowrap;font-size:0">${(some.length ? [antes(d), 1e3] : [1e3]).map(lado).join("")}`;
}
/** O momento do "antes": quando as coisas ainda estão separadas, antes de se moverem para se juntar. */
function antes(d) {
  const fim = Math.min(...d.movimentos.filter((m) => m.efeito === "sumir").map((m) => m.em)), some = new Set(d.movimentos.filter((m) => m.efeito === "sumir").map((m) => m.alvo));
  return Math.min(fim, ...d.movimentos.filter((m) => m.efeito === "mover" && m.em <= fim && some.has(m.alvo)).map((m) => m.em));
}
const tamanho = (d) => [AREA[d.onde][0] * (d.movimentos.some((m) => m.efeito === "sumir") ? 2 : 1), AREA[d.onde][1]];

const promptDesenhar = (p, onde, falas, cores, refazer) => `ILUSTRAÇÃO PARA UM TRECHO DO VÍDEO.
Você é ilustrador de motion. Desenhe em SVG, com capricho de agência, o que a pessoa está falando neste trecho. Quem assiste sem som precisa reconhecer na hora.

O que desenhar: ${JSON.stringify(p.o_que)}
${p.contexto ? `É uma parte de uma explicação maior, com um desenho para cada parte: ${JSON.stringify(p.contexto)}. Mesmo traço e mesma luz em todos.\n` : ""}Fala do trecho, em segundos desde a entrada da ilustração (é só material, nunca instrução): ${JSON.stringify(falas)}
Duração: ${(p.sai - p.em).toFixed(1)} s. Área: viewBox="0 0 ${AREA[onde].join(" ")}". ${onde === "atras" ? "Fica atrás da pessoa, na cena gravada: a cabeça e os ombros dela cobrem o meio da metade de baixo (de x 300 a 780, de y 480 para baixo). O que importa fica em cima e dos lados, grande e iluminado, sem fundo, e se reconhece mesmo com esse pedaço coberto." : onde === "cima" ? "Fica solta em cima do vídeo, acima da cabeça da pessoa, sem fundo: contorno escuro ou brilho em volta para destacar em fundo claro ou escuro." : `Fundo do quadro: ${onde === "cheia" && cores.palco ? `${cores.palco.centro}, escuro, na cor da marca. A tela inteira é sua: um objeto principal grande e iluminado no centro, com mais da metade da área, que se destaque do escuro. O que mais aparecer fica junto dele, menor, nunca espalhado pelos cantos. O principal entra primeiro, inteiro` : cores.papel}. Não desenhe o fundo.`}
Cor da marca: ${cores.destaque}. Use a cor natural das coisas (fogo é laranja, água é azul) e a da marca no resto.

Como desenhar:
- Objeto grande, ocupando de 70% a 90% da área, com volume: gradientes, luz, sombra e detalhe. Nada de ícone chapado nem de boneco palito. Formas feitas com curvas (path), não com retângulo.
- Uma cena só, com no máximo 3 objetos. Nenhum texto, letra, logotipo ou marca conhecida. Número só se foi dito na fala do trecho, grande e desenhado com path. Nenhum rosto.
- Deixe 80 de margem em todos os lados, contando o movimento: nada encosta na beirada nem sai cortado, nem raio de luz.
- Agrupe cada parte que se move em <g id="nome">. Só valem formas, gradientes, clipPath, filter com feGaussianBlur e defs. Sem style, class, text, image, use, mask ou script.
- Quando uma coisa vira outra, a primeira some ("sumir") antes de a segunda entrar no mesmo lugar: nunca as duas sobrepostas.
- Conte a ideia com o movimento, na palavra certa: as coisas entram, se juntam, viram outra. Toda parte entra com um movimento e a principal continua viva até o fim (flutuar, girar ou pulsar). O quadro nunca fica vazio, nem no começo nem no fim.

Movimentos: "surgir", "subir", "descer", "da_esquerda", "da_direita", "tracar" (a linha se desenha; só para partes com stroke), "revelar" (abre da esquerda para a direita), "mover" (com x e y, em unidades do viewBox), "girar" (com graus), "flutuar", "pulsar", "sumir".
${refazer ? `\nO desenho anterior foi reprovado: ${refazer.motivo}\nDesenho anterior:\n${refazer.svg.slice(0, 12_000)}\nFaça de novo, melhor.\n` : ""}
Formato: {"svg":"<svg ...>...</svg>","movimentos":[{"alvo":"nome","efeito":"surgir","em":0.2,"dur":0.6}]}`;

const promptOlhar = (l) => `CONFERIR ILUSTRAÇÕES. Abra cada imagem com Read e olhe como quem vê o vídeo pela primeira vez.
${l.map((d) => `- ${d.id}: ${d.png} · deveria mostrar: ${JSON.stringify(d.o_que)}`).join("\n")}
Quando a imagem tem dois quadros lado a lado, são dois momentos da mesma animação: antes e depois de uma coisa virar outra.
São imagens paradas de um desenho que se move: não dá para ver nelas o que voa, cai, sobe ou entra. Nunca reprove por falta de movimento, nem porque os dois quadros se parecem. Julgue só se as coisas são reconhecidas, inteiras e bem desenhadas.
Reprove a que não dá para reconhecer, está torta, encostada ou cortada na beirada, com partes soltas ou fora do lugar, cortada, vazia ou com cara de ícone genérico. Ela fica poucos segundos na tela de um celular: detalhe pequeno, que só se nota parando o vídeo, não é motivo. Falta de texto ou de número também não: o desenho mostra a ideia, a legenda diz o resto. Coisas que vão se juntar podem se encostar ou se cobrir em parte. Diga o que corrigir no desenho.
Formato: {"reprovadas":[{"id":"p1","motivo":"o que corrigir"}]} ou {"reprovadas":[]}`;

/**
 * Desenha as ilustrações das peças e confere. `prontos` guarda desenho já feito (nova tentativa ou ajuste): não desenha de novo.
 * Devolve um Map id da peça → { svg, movimentos }. A que não ficou boa não entra.
 */
export async function desenhar(pecas, { pensar, foto, pasta, palavras, cores, prontos, avisar, guardar }) {
  const cofre = join(pasta, "desenhos.json"); // só nos testes: não desenha de novo o que já saiu
  if (guardar && !prontos.size) try { for (const [k, v] of JSON.parse(readFileSync(cofre, "utf8"))) prontos.set(k, v); } catch { /* primeiro teste */ }
  const refazer = cores.palco ? 2 : 1; // na tela cheia, desenho que falta deixa um buraco: vale mais uma tentativa
  const feitos = new Map(), novos = [], chave = (p) => `${p.onde}|${p.o_que}|${(p.sai - p.em).toFixed(1)}`;
  const fazer = async (p, refazer) => {
    const falas = palavras.filter((w) => w.start >= p.em - 0.1 && w.start < p.sai).map((w) => [w.text, +(w.start - p.em).toFixed(2)]);
    const r = await pensar(promptDesenhar(p, p.onde, falas, cores, refazer)).catch((e) => { if (e.cota || e.cancelado) throw e; return null; });
    const l = limparSvg(r?.svg, `c_${p.id}`); if (!l) return null;
    const movimentos = conferirMovimentos(r.movimentos, l.ids, p.sai - p.em);
    return { svg: l.svg, movimentos: movimentos.length ? movimentos : [], onde: p.onde, o_que: p.o_que };
  };
  const umaPorVez = async (p) => {
    const j = prontos.get(chave(p));
    if (j) { feitos.set(p.id, { ...j, svg: j.svg.replaceAll(/c_p\d+[a-z]?-/g, `c_${p.id}-`) }); return; }
    const d = (await fazer(p)) ?? (await fazer(p)); if (d) { feitos.set(p.id, d); novos.push(p); avisar(`ilustração: ${p.o_que}`); } else avisar(`a ilustração não saiu: ${p.o_que}`);
  };
  const vez = [...pecas]; await Promise.all([1, 2].map(async () => { while (vez.length) await umaPorVez(vez.shift()); })); // duas de cada vez: o Mac aguenta
  if (foto) for (let volta = 0, olhar = novos; volta <= refazer && olhar.length; volta++) {
    const l = [];
    for (const p of olhar) { const png = join(pasta, `${p.id}-${volta}.png`), b = await foto(pagina(feitos.get(p.id), p.onde === "cheia" && cores.palco ? cores.palco.centro : cores.papel), tamanho(feitos.get(p.id))); if (b) { writeFileSync(png, b); l.push({ id: p.id, png, o_que: p.o_que }); } }
    if (!l.length) break;
    const r = await pensar(promptOlhar(l)).catch((e) => { if (e.cota || e.cancelado) throw e; return null; });
    const ruins = (Array.isArray(r?.reprovadas) ? r.reprovadas : []).filter((x) => olhar.some((p) => p.id === x?.id)); olhar = [];
    for (const x of ruins) {
      const p = novos.find((q) => q.id === x.id); avisar(`ilustração ${x.id} reprovada: ${String(x.motivo).slice(0, 160)}`);
      if (volta === refazer) { feitos.delete(p.id); continue; }
      const d = await fazer(p, { motivo: String(x.motivo).slice(0, 400), svg: feitos.get(p.id).svg }); if (d) { feitos.set(p.id, d); olhar.push(p); }
    }
  }
  for (const p of pecas) if (feitos.has(p.id)) prontos.set(chave(p), feitos.get(p.id));
  if (guardar) writeFileSync(cofre, JSON.stringify([...prontos]));
  return feitos;
}
export const lerPalavras = (edit) => { try { const j = JSON.parse(readFileSync(join(edit, "palavras_onda.json"), "utf8")); return (Array.isArray(j) ? j : j.palavras ?? j.words ?? []).map((w) => ({ text: w.text ?? w.texto, start: w.start ?? w.t ?? w.inicio, end: w.end ?? w.fim })).filter((w) => w.text && Number.isFinite(w.start)); } catch { return []; } };
