// Carrossel com movimento: cada tela aprovada vira um vídeo curto, com sons feitos aqui (nenhum arquivo de terceiros).
// A página continua travada, sem código do Designer: quem mexe nas peças é movimento-carrossel.js, posto por fora pelo navegador.
// O vídeo sai quadro a quadro e termina igual à arte. Se não terminar, a tela fica parada.
import { spawn } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { ehCarrossel } from "./estilos-carrossel.mjs";

const FPS = 30, SEG = 5, SR = 48000, LIMITE = 8 * 60_000, IGUAL = 0.985;
const JUNTAS = 3; // telas ao mesmo tempo

/** A equipe pediu este carrossel com movimento? O ajuste diz por si; senão, vale o que foi escolhido com as fotos. */
export const comMovimento = (d) => ehCarrossel(d) && (d.entrada.correcao ? false : (d.entrada.movimento ?? d.entrada.material?.movimento) === true);

// ---------- sons ----------
function sorteio(semente) { let a = semente; const u = () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; return () => Math.sqrt(-2 * Math.log(1 - u())) * Math.cos(2 * Math.PI * u()); }
const serie = (seg, f) => { const n = Math.floor(SR * seg); return Float64Array.from({ length: n }, (_, i) => f(i / SR, i / (n - 1), i)); };
const cai = (t, a, d) => Math.min(1, t / a) * Math.exp(-Math.max(0, t - a) / d);
/** Sopro: ruído que passa por um filtro que anda de uma altura a outra. */
function sopro(seg, de, ate, q = 0.25) {
  const g = sorteio(7); let lo = 0, bp = 0, maior = 1e-9;
  const y = serie(seg, (_, p) => { const f = 2 * Math.sin((Math.PI * de * (ate / de) ** p) / SR), hi = g() - lo - q * bp; bp += f * hi; lo += f * bp; maior = Math.max(maior, Math.abs(bp)); return bp; });
  return y.map((v) => v / maior);
}
const vezes = (y, f) => y.map((v, i) => v * f(i / SR, i / (y.length - 1)));
const SONS = {
  linha: () => vezes(sopro(1.3, 500, 2600), (_, p) => 0.3 * Math.abs(Math.sin(Math.PI * p)) ** 1.5),
  bloco: () => vezes(sopro(0.55, 1500, 350), (_, p) => 0.42 * Math.sin(Math.PI * p ** 0.7) ** 2),
  marca: () => vezes(sopro(0.6, 2200, 4200, 0.5), (_, p) => 0.32 * Math.sin(Math.PI * p)),
  papel: () => vezes(sopro(0.22, 900, 300, 0.8), (t) => 0.45 * cai(t, 0.004, 0.05)).map((v, i) => v + 0.35 * Math.sin((2 * Math.PI * 95 * i) / SR) * cai(i / SR, 0.003, 0.05)),
  salta: () => { let fase = 0; return serie(0.28, (t) => { fase += (420 + 260 * Math.min(1, t / 0.07)) / SR; return 0.38 * Math.sin(2 * Math.PI * fase) * cai(t, 0.005, 0.06); }); },
  toque: () => serie(0.09, (t) => 0.16 * Math.sin(2 * Math.PI * 1150 * t) * cai(t, 0.002, 0.016)),
};
/** Trilha da tela em WAV, com volume baixo e sem estourar. */
export function trilha(sons) {
  const y = new Float64Array(SR * SEG), prontos = {}; let ultimo = -1;
  for (const e of sons) {
    if (!SONS[e.tipo] || (e.tipo === "toque" && e.t - ultimo < 0.12)) continue;
    ultimo = e.t;
    const x = (prontos[e.tipo] ??= SONS[e.tipo]()), de = Math.floor(e.t * SR);
    for (let i = 0; i < x.length && de + i < y.length; i++) y[de + i] += x[i];
  }
  const maior = y.reduce((m, v) => Math.max(m, Math.abs(v)), 0), k = 1 / Math.max(1, maior / 0.28), b = Buffer.alloc(44 + y.length * 2);
  b.write("RIFF", 0); b.writeUInt32LE(36 + y.length * 2, 4); b.write("WAVEfmt ", 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22);
  b.writeUInt32LE(SR, 24); b.writeUInt32LE(SR * 2, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write("data", 36); b.writeUInt32LE(y.length * 2, 40);
  y.forEach((v, i) => b.writeInt16LE(Math.round(v * k * 32767), 44 + i * 2));
  return b;
}

// ---------- navegador ----------
/** Conversa com o navegador por um canal só nosso (nenhuma porta aberta no Mac). */
function abrirChrome(chrome, pasta, [w, h]) {
  const p = spawn(chrome, ["--headless=new", "--remote-debugging-pipe", "--disable-gpu", "--hide-scrollbars", "--no-first-run", "--no-default-browser-check", "--mute-audio",
    "--force-device-scale-factor=1", `--window-size=${w},${h}`, `--user-data-dir=${join(pasta, "perfil")}`, "about:blank"], { stdio: ["ignore", "ignore", "ignore", "pipe", "pipe"] });
  const espera = new Map(); let n = 0, fim = null;
  const cair = (e) => { fim ??= e; for (const x of espera.values()) x.nao(e); espera.clear(); };
  p.on("error", cair); p.on("close", () => cair(new Error("o navegador fechou antes da hora"))); p.stdio[3].on("error", cair); p.stdio[4].on("error", cair);
  const partes = [];
  p.stdio[4].on("data", (b) => {
    for (let i; (i = b.indexOf(0)) >= 0; b = b.subarray(i + 1)) {
      partes.push(b.subarray(0, i));
      const m = JSON.parse(Buffer.concat(partes.splice(0)).toString()), x = espera.get(m.id); if (!x) continue;
      espera.delete(m.id); if (m.error) x.nao(new Error(m.error.message)); else x.ok(m.result);
    }
    if (b.length) partes.push(b);
  });
  const pedir = (method, params = {}, sessionId) => new Promise((ok, nao) => { if (fim) return nao(fim); espera.set(++n, { ok, nao }); p.stdio[3].write(JSON.stringify({ id: n, method, params, ...(sessionId ? { sessionId } : {}) }) + "\0"); });
  return { pedir, fechar: () => p.kill("SIGKILL") };
}

const terminar = (p) => new Promise((ok, nao) => { let erro = ""; p.stderr.on("data", (b) => { erro = (erro + b).slice(-4000); }); p.on("error", nao); p.on("close", (c) => (c ? nao(new Error(`ffmpeg: ${erro.slice(-300)}`)) : ok(erro))); });

/** Uma tela: do HTML já travado ao MP4. */
export async function animarTela(chrome, ffmpeg, html, tam, capa) {
  const pasta = mkdtempSync(join(tmpdir(), "spectra-mov-")), arq = (n) => join(pasta, n); let nav, video, t;
  const trabalho = async () => {
    writeFileSync(arq("tela.html"), html);
    nav = abrirChrome(chrome, pasta, tam);
    const { targetId } = await nav.pedir("Target.createTarget", { url: "about:blank" }), { sessionId: s } = await nav.pedir("Target.attachToTarget", { targetId, flatten: true });
    const js = async (expression) => { const r = await nav.pedir("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true }, s); if (r.exceptionDetails) throw new Error(`movimento: ${r.exceptionDetails.exception?.description ?? r.exceptionDetails.text}`.slice(0, 300)); return r.result.value; };
    const foto = async (o) => Buffer.from((await nav.pedir("Page.captureScreenshot", o, s)).data, "base64");
    await nav.pedir("Emulation.setDeviceMetricsOverride", { width: tam[0], height: tam[1], deviceScaleFactor: 1, mobile: false }, s);
    await nav.pedir("Page.enable", {}, s); await nav.pedir("Page.navigate", { url: `file://${arq("tela.html")}` }, s);
    await js(`new Promise((ok) => { const v = () => document.readyState === "complete" && location.protocol === "file:" ? ok() : setTimeout(v, 50); v(); })`).catch(() => js("1")); // a troca de página pode derrubar a primeira pergunta
    await js(`(async () => { while (document.readyState !== "complete") await new Promise((k) => setTimeout(k, 50)); await document.fonts.ready; await Promise.all([...document.images].map((i) => i.decode().catch(() => {}))); await new Promise((k) => setTimeout(k, 300)); })()`);
    writeFileSync(arq("arte.png"), await foto({ format: "png" }));
    await js(readFileSync(new URL("./movimento-carrossel.js", import.meta.url), "utf8"));
    writeFileSync(arq("som.wav"), trilha(await js(`window.__mover(${!!capa}, ${SEG * 1000})`)));
    video = spawn(ffmpeg, ["-hide_banner", "-loglevel", "error", "-y", "-f", "image2pipe", "-framerate", String(FPS), "-c:v", "mjpeg", "-i", "-", "-i", arq("som.wav"), "-c:v", "libx264", "-crf", "18", "-maxrate", "12M", "-bufsize", "24M", "-pix_fmt", "yuv420p", "-r", String(FPS),
      "-c:a", "aac", "-b:a", "160k", "-t", String(SEG), "-movflags", "+faststart", arq("tela.mp4")], { stdio: ["pipe", "ignore", "pipe"] });
    const pronto = terminar(video); pronto.catch(() => {}); video.stdin.on("error", () => {});
    for (let k = 0; k < FPS * SEG; k++) {
      await js(`window.__ir(${(k * 1000) / FPS})`);
      if (!video.stdin.write(await foto({ format: "jpeg", quality: 95, optimizeForSpeed: true }))) await Promise.race([new Promise((ok) => video.stdin.once("drain", ok)), pronto]);
    }
    video.stdin.end(); await pronto;
    await js(`window.__ir(${SEG * 1000})`); writeFileSync(arq("fim.png"), await foto({ format: "png" }));
    const conta = await terminar(spawn(ffmpeg, ["-hide_banner", "-i", arq("arte.png"), "-i", arq("fim.png"), "-lavfi", "ssim", "-f", "null", "-"], { stdio: ["ignore", "ignore", "pipe"] }));
    const igual = Number(/All:([\d.]+)/.exec(conta)?.[1]);
    if (!(igual >= IGUAL)) throw new Error(`o fim do movimento não ficou igual à arte (${igual})`);
    return readFileSync(arq("tela.mp4"));
  };
  try { return await Promise.race([trabalho(), new Promise((_, nao) => { t = setTimeout(() => nao(new Error("o movimento demorou demais")), LIMITE); })]); }
  finally { clearTimeout(t); video?.kill("SIGKILL"); nav?.fechar(); await new Promise((ok) => setTimeout(ok, 200)); rmSync(pasta, { recursive: true, force: true, maxRetries: 3 }); }
}

/** Todas as telas. A que não der certo volta null e fica parada; `falhas` diz por quê. */
export async function animarTelas(chrome, ffmpeg, telas) {
  const videos = telas.map(() => null), falhas = []; let n = 0;
  if (!chrome || !ffmpeg) return { videos, falhas: ["falta o programa de vídeo neste Mac"] };
  await Promise.all(Array.from({ length: Math.min(JUNTAS, telas.length) }, async () => { while (n < telas.length) { const i = n++, x = telas[i]; if (!x) continue; try { videos[i] = await animarTela(chrome, ffmpeg, x.html, x.tam, x.capa); } catch (e) { falhas.push(`tela ${i + 1}: ${e.message}`); } } }));
  return { videos, falhas };
}
