// Carrossel com movimento, no Mac: quem vira vídeo, o vídeo de cada tela, o som e a entrega. Não toca a internet, a produção nem a cota.
// Precisa do Chromium do Playwright e do ffmpeg. Rode: node scripts/teste-movimento.mjs
import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { chmodSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { comMovimento, trilha } from "../especialistas/verificador/movimento.mjs";
import { acharFfmpeg } from "../especialistas/verificador/verificar.mjs";
const post = { formato: "Carrossel", canal: "Feed" }, D = (e) => ({ tipo: "criar_arte", entrada: { post, ...e } });
assert.equal(comMovimento(D({})), false); assert.equal(comMovimento(D({ material: { movimento: true } })), true); assert.equal(comMovimento(D({ material: { movimento: true }, movimento: false })), false);
assert.equal(comMovimento(D({ material: { movimento: true }, post: { formato: "Estático" } })), false); assert.equal(comMovimento(D({ material: { movimento: true }, post: { ...post, canal: "Stories" } })), false);
const w = trilha([{ t: 0, tipo: "linha" }, { t: 1, tipo: "salta" }, { t: 4.95, tipo: "papel" }, { t: 2, tipo: "nada" }]); assert.equal(w.length, 44 + 48000 * 5 * 2);
let pico = 0; for (let i = 44; i < w.length; i += 2) pico = Math.max(pico, Math.abs(w.readInt16LE(i))); assert.ok(pico > 3000 && pico <= 32767 * 0.29, String(pico));
assert.ok(readFileSync(new URL("../especialistas/instalar.sh", import.meta.url), "utf8").includes("movimento-carrossel.js"));

const casa = mkdtempSync(join(tmpdir(), "spectra-mov-teste-")), ff = acharFfmpeg(); assert.ok(ff, "precisa do ffmpeg");
let fila = [], chamadas = [], enviados = [], negarVideo = false;
const servidor = createServer(async (q, r) => {
  const partes = []; for await (const c of q) partes.push(c);
  const json = (x, s = 200) => { r.writeHead(s, { "Content-Type": "application/json" }); r.end(JSON.stringify(x)); };
  if (q.url.startsWith("/storage/")) { if (negarVideo && q.url.endsWith(".mp4")) return json({ erro: "nao" }, 403); enviados.push([q.url.split("/midias/")[1], Buffer.concat(partes), q.headers["content-type"]]); return json({}); }
  const nome = q.url.split("/rpc/")[1], c = JSON.parse(Buffer.concat(partes).toString() || "{}"); chamadas.push([nome, c]);
  return json(nome === "especialista_pegar" ? fila.shift() ?? null : nome === "especialista_autorizar_envio" ? "tok" : nome === "especialista_gravacoes" ? [] : null);
});
await new Promise((ok) => servidor.listen(0, "127.0.0.1", ok));
const base = `http://127.0.0.1:${servidor.address().port}`;
for (const a of ["designer", "revisor"]) { mkdirSync(join(casa, "agentes", a), { recursive: true }); writeFileSync(join(casa, "agentes", a, "CLAUDE.md"), a); }
const falso = join(casa, "claude");
writeFileSync(falso, `#!${process.execPath}
const fs=require("fs"),a=process.cwd().split("/").pop();fs.readFileSync(0);
console.log(JSON.stringify({type:"result",result:a==="revisor"?JSON.stringify({checagens:[{regra:"ok",ok:true}]}):fs.readFileSync("../../resposta.json","utf8")}));`); chmodSync(falso, 0o755);
const rodar = async (entrada) => {
  chamadas = []; enviados = [];
  fila = [{ id: "d1", agente_id: "designer", tipo: "criar_arte", titulo: "X", instrucoes: "I", tentativa: 1, entrada: { post_id: "p1", post, ...entrada }, cliente: { nome: "C" } }];
  await new Promise((ok, erro) => spawn(process.execPath, [fileURLToPath(new URL("../especialistas/verificador/verificar.mjs", import.meta.url))], { stdio: "inherit",
    env: { ...process.env, SPECTRA_HOME: casa, SPECTRA_SUPABASE_URL: base, SPECTRA_SITE: base, SPECTRA_CHAVE_TESTE: "k", SPECTRA_CLAUDE_BIN: falso, SPECTRA_ESPECIALISTAS: "designer" } }).on("error", erro).on("close", ok));
  const e = chamadas.find(([n]) => /^especialista_(entregar|falhar)$/.test(n)); assert.ok(e, readFileSync(join(casa, "logs", "verificador.log"), "utf8")); return e[1];
};
const pg = (t) => `<!DOCTYPE html><html><head><style>*{margin:0}.tela{width:1080px;height:1350px;background:#fff;position:relative;overflow:hidden;font-family:Arial}h1{font-size:110px;padding:200px 80px 0}p{font-size:40px;padding:40px 80px}.f{position:absolute;left:0;bottom:120px;width:700px;height:120px;background:#c90;font-size:44px}</style></head><body><div class="tela"><h1>${t}</h1><p>Texto de apoio desta tela</p><div class="f">Faixa com texto</div></div></body></html>`;
const arte = (n) => ({ nome: `Tela ${n}`, formato: "4:5", html: pg(`Título ${n}`) }), N = (k, x) => `esp-tok-${k}.${x}`;
const item = (id, video) => ({ id, nome: id, tipo: "image/png", ...(video ? { video } : {}) }), feita = (id, video) => ({ id, ...arte(id), ...(video ? { video } : {}) });
try {
  writeFileSync(join(casa, "resposta.json"), JSON.stringify({ titulo: "T", resumo: "R", movimento: "inventado", artes: [arte(1), arte(2)] }));
  // parado: igual a sempre, e o que a resposta inventa não passa
  let c = (await rodar({ material: { fotos: [] } })).p_conteudo; assert.equal(enviados.length, 2); assert.equal(c.movimento, undefined); assert.ok(c.artes.every((a) => !a.video));
  // com movimento: um vídeo de 5 s com som por tela
  let e = await rodar({ material: { fotos: [], movimento: true } }); c = e.p_conteudo;
  assert.deepEqual(c.artes.map((a) => [a.id, a.video]), [[N(1, "png"), N(1, "mp4")], [N(2, "png"), N(2, "mp4")]]); assert.deepEqual(c.movimento, { telas: 2, paradas: 0 }); assert.equal(e.p_arquivos.length, 4);
  const v = enviados.find(([n]) => n === N(2, "mp4")); assert.equal(v[2], "video/mp4"); writeFileSync(join(casa, "v.mp4"), v[1]);
  const info = spawnSync(ff, ["-hide_banner", "-i", join(casa, "v.mp4"), "-af", "volumedetect", "-f", "null", "-"], { encoding: "utf8" }).stderr;
  assert.match(info, /Duration: 00:00:05\.0/); assert.match(info, /h264.*yuv420p.*1080x1350.*30 fps/); assert.match(info, /aac/); assert.ok(Number(/max_volume: (-?[\d.]+)/.exec(info)[1]) > -40);
  // o vídeo não subiu: a arte chega parada, e a entrega diz
  negarVideo = true; c = (await rodar({ material: { movimento: true } })).p_conteudo; negarVideo = false; assert.ok(c.artes.every((a) => a.id && !a.video)); assert.deepEqual(c.movimento, { telas: 0, paradas: 2 });
  // correção de texto: só a tela corrigida ganha vídeo novo, e só se ela já se mexia
  const corrige = (de) => rodar({ correcao: { trocas: [{ arte: de, i: 0, de: `Título ${de}`, para: "Título novo" }], artes: [feita(de)], itens: [item("a.png", "a.mp4"), item("b.png"), item("c.png", "c.mp4")], sai: [de], junto: [feita("c.png", "c.mp4")] } });
  c = (await corrige("a.png")).p_conteudo; assert.deepEqual(c.correcao.itens.map((x) => [x.id, x.video]), [[N(1, "png"), N(1, "mp4")], ["b.png", undefined], ["c.png", "c.mp4"]]); assert.equal(c.artes[1].video, "c.mp4");
  c = (await corrige("b.png")).p_conteudo; assert.equal(c.correcao.itens[1].video, undefined); assert.equal(enviados.length, 1);
  // ligar e tirar o movimento, sem mudar a arte
  const mexe = (movimento) => rodar({ correcao: { trocas: [], movimento, artes: [feita("a.png"), feita("b.png")], itens: [item("a.png", "a.mp4"), item("b.png")], sai: ["a.png", "b.png"], junto: [] } });
  c = (await mexe(true)).p_conteudo; assert.deepEqual(c.correcao.itens.map((x) => x.video), [N(1, "mp4"), N(2, "mp4")]); assert.deepEqual(c.correcao.trocas, []); assert.match(c.resumo, /movimento/);
  c = (await mexe(false)).p_conteudo; assert.ok(c.correcao.itens.every((x) => !x.video)); assert.equal(enviados.length, 2);
  console.log("Carrossel com movimento (Mac): tudo certo");
} finally { servidor.close(); rmSync(casa, { recursive: true, force: true }); }
