// Fala repetida ou recomeçada ("foi uma IA, foi uma IA que roda aqui"): acha na transcrição, tira a primeira vez e deixa a que segue.
const limpa = (t) => String(t ?? "").toLowerCase().normalize("NFD").replace(/[^a-z0-9]/g, "");
/** Palavras com tempo de uma transcrição da skill. */
export const lerFala = (j) => (Array.isArray(j?.words) ? j.words : (j?.segments ?? []).flatMap((s) => s.words ?? [])).map((w) => ({ t: limpa(w.text ?? w.word), dito: String(w.text ?? w.word ?? "").trim(), a: Number(w.start), b: Number(w.end) })).filter((w) => w.t && Number.isFinite(w.a) && Number.isFinite(w.b));
// Iguais: a primeira palavra bate e o que difere é só palavra curta que a transcrição troca ("um", "o", "uma").
const mesmas = (x, y) => { let iguais = 0; for (let i = 0; i < x.length; i++) { if (x[i].t === y[i].t) iguais++; else if (i === 0 || x[i].t.length > 3 || y[i].t.length > 3) return false; } return iguais / x.length >= 0.6; };

/** Trechos de 2 a 14 palavras ditos duas vezes seguidas. `depois` = palavras soltas aceitas entre as duas vezes. */
export function acharRepeticoes(ps, { depois = 0, min = 2 } = {}) {
  const r = [];
  for (let i = 0; i < ps.length; i++) for (let g = 0, achou = false; g <= depois && !achou; g++) for (let n = Math.min(14, Math.floor((ps.length - i - g) / 2)); n >= min; n--) {
    const x = ps.slice(i, i + n), y = ps.slice(i + n + g, i + 2 * n + g);
    if (!mesmas(x, y) || y[0].a - x.at(-1).b > 4) continue;
    r.push({ i, n, g, texto: x.map((w) => w.dito).join(" "), a: x[0].a, b: y[0].a, antes: ps[i - 1]?.b, fim: ps[i + n + g - 1].b, depois: ps.slice(i + n + g, i + 2 * n + g + 4).map((w) => w.dito).join(" ") });
    i += n + g - 1; achou = true; break;
  }
  return r;
}

const deProposito = (texto, lista) => (Array.isArray(lista) ? lista : []).some((q) => { const a = limpa(q), b = limpa(texto); return b.length > 3 && a.includes(b); });
/** Tira de um conjunto de trechos o pedaço [a, b] da gravação. */
export const semPedaco = (trechos, source, a, b) => trechos.flatMap((t) => {
  if (t.source !== source || b <= t.start || a >= t.end) return [t];
  return [{ ...t, end: +a.toFixed(3) }, { ...t, start: +b.toFixed(3) }].filter((x) => x.end - x.start >= 0.25);
}).map((t, i) => ({ ...t, id: `m${String(i + 1).padStart(2, "0")}` }));

/** Antes do corte: tira a primeira vez de cada fala repetida dentro dos trechos escolhidos. `falas` = palavras por gravação. */
export function tirarRepeticoes(trechos, falas, proposito) {
  const tiradas = [];
  for (let volta = 0; volta < 20; volta++) {
    const ps = trechos.flatMap((t) => (falas[t.source] ?? []).filter((w) => (w.a + w.b) / 2 > t.start && (w.a + w.b) / 2 < t.end).map((w) => ({ ...w, source: t.source })));
    const r = acharRepeticoes(ps).find((x) => !deProposito(x.texto, proposito)); if (!r) break;
    const x = ps.slice(r.i, r.i + r.n), y = ps[r.i + r.n], v = ps[r.i - 1], fonte = x[0].source, juntas = y.source === fonte && y.a > x.at(-1).b - 0.05;
    const a = v?.source === fonte && v.b <= x[0].a ? (v.b + x[0].a) / 2 : x[0].a - 0.1, b = juntas ? (x.at(-1).b + y.a) / 2 : x.at(-1).b + 0.1;
    const antes = JSON.stringify(trechos); trechos = semPedaco(trechos, fonte, a, b); if (JSON.stringify(trechos) === antes) break;
    tiradas.push(r.texto);
  }
  return { trechos, tiradas };
}

/** No corte pronto: acha o que ainda ficou repetido e devolve os trechos sem a primeira vez. */
export function tirarDoCorte(trechos, palavras, segmentos, proposito) {
  const r = acharRepeticoes(palavras).filter((x) => !deProposito(x.texto, proposito)), tiradas = [];
  for (const x of r) {
    const a = x.antes !== undefined ? (x.antes + x.a) / 2 : Math.max(0, x.a - 0.05), b = (x.fim + x.b) / 2;
    for (const s of segmentos) {
      const de = Math.max(a, s.out_start), ate = Math.min(b, s.out_end); if (ate - de < 0.03) continue;
      trechos = semPedaco(trechos, s.source, s.src_start + de - s.out_start, s.src_start + ate - s.out_start);
    }
    tiradas.push(x.texto);
  }
  return { trechos, tiradas };
}

/** O que parece recomeço, para o Claude decidir na escolha das falas. */
export const suspeitas = (falas) => Object.entries(falas).flatMap(([source, ps]) => acharRepeticoes(ps, { depois: 2 }).map((r) => `${source} ${r.a.toFixed(1)} s: "${r.texto}", e de novo em ${r.b.toFixed(1)} s: "${r.depois}"`)).slice(0, 40);
