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

/** Gancho escrito, num dos estilos. */
export function cenaGancho(proj, id, estilo, { texto, de, ate }) {
  const g = GANCHOS[estilo] ?? GANCHOS.manchete;
  return cena(proj, id, de, ate, "Gancho", caixaDeTexto(id, g.css(id)), `<div id="${id}-cx">${g.corpo(id, rico(texto))}</div>`,
    `const tx0 = $("tx"); ${g.js} ${LUGAR}
tl.fromTo("#${id}-cx",{opacity:0,y:-46},{opacity:1,y:0,duration:0.32,ease:"back.out(1.6)"},0);
tl.to("#${id}-cx",{opacity:0,y:-24,duration:0.2,ease:"power2.in",immediateRender:false},D-0.22);`);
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

/** Imagem na metade de cima (dividida) ou na tela toda com um vão para o quadro da pessoa (quadro). */
export function cenaImagem(proj, id, { arquivo, de, ate, modo, caixa }) {
  const [x, y, w, h] = caixa, r = 40, alt = modo === "dividida" ? y : 1920;
  const vao = modo === "dividida" ? "" : `clip-path:path(evenodd,"M0 0H1080V1920H0Z M${x + r} ${y}H${x + w - r}A${r} ${r} 0 0 1 ${x + w} ${y + r}V${y + h - r}A${r} ${r} 0 0 1 ${x + w - r} ${y + h}H${x + r}A${r} ${r} 0 0 1 ${x} ${y + h - r}V${y + r}A${r} ${r} 0 0 1 ${x + r} ${y}Z");`;
  return cena(proj, id, de, ate, "Imagem", `#${id}-im{position:absolute;left:0;top:0;width:1080px;height:${alt}px;opacity:0;background:url("${arquivo}") center/1080px ${alt}px no-repeat;${vao}}`, `<div id="${id}-im"></div>`,
    modo === "dividida"
      ? `tl.fromTo("#${id}-im",{opacity:1,y:${-alt}},{opacity:1,y:0,duration:${de < 0.05 ? 0.01 : 0.7},ease:"power3.inOut"},0);`
      : `const f = C.moldura ? C.moldura.fechada_em : 0; tl.fromTo("#${id}-im",{opacity:0},{opacity:1,duration:0.2,ease:"none"},Math.max(0, f - 0.1));`);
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
    if estilo in ('fita', 'papelaria', 'impacto', 'gigante'):
        return f'<span class="lx lg-{estilo}" style="font-size:{fs}px">{escape(junto)}</span>'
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
    return f'<span class="lx lg-{estilo}" style="font-size:{fs}px">{"".join(partes)}</span>'


def legendas(M):`;

/** Troca o desenho da legenda na cópia do projeto. Devolve false se o editor mudou por dentro (fica a padrão). */
export function estiloDaLegenda(skill, proj, estilo) {
  if (estilo === "padrao") return true;
  const arq = join(proj, "build.py"); let py = readFileSync(arq, "utf8");
  const linha = "        conteudo = _spectra_sobre(M, a, escape(texto)) if est == 'padrao' else f'<span>{escape(texto)}</span>'", fs = "        fs = F['fonte_leg']\n", fontes = "FONTES_CSS = '''";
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
