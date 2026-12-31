// Corrigir o texto da arte: só o texto muda, o resto da página sai igual. Não toca a internet, a produção nem a cota.
// Precisa do Chromium do Playwright. Rode: node scripts/teste-texto-arte.mjs
import assert from "node:assert/strict";
import { execFileSync, spawn } from "node:child_process";
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { acharFfmpeg } from "../especialistas/verificador/verificar.mjs";
import { textosDaArte, trocarTextos } from "../especialistas/verificador/textos-arte.mjs";
const T = (h) => textosDaArte(h).map((x) => x.texto);
const troca = (h, i, para) => trocarTextos(h, [{ i, de: T(h)[i], para }]);
const pg = (b) => `<!DOCTYPE html><html><head><title>x</title><style>h1::after{content:"<b>oi</b>"}</style></head><body>${b}</body></html>`;

// lê como a pessoa vê
let h = pg(`<h1 class="t">Bioestimulador<br><span class='hl'>não é</span> preenchimento.</h1>\n  <p>O que cada um\n   faz &amp; não faz.</p><!-- nota --><div class="sw">Arrasta &rarr;</div><svg><circle r="2"/><text>R$ 49</text></svg>`);
assert.deepEqual(T(h), ["Bioestimulador\nnão é preenchimento.", "O que cada um faz & não faz.", "Arrasta →", "R$ 49"]);
assert.equal(trocarTextos(h, []), h);
// destaque continua na palavra certa, e o que não mudou fica letra por letra
assert.equal(troca(h, 0, "Bioestimulador\nnão é um preenchimento!"), h.replace(" preenchimento.", " um preenchimento!"));
assert.equal(troca(h, 0, "Bioestimulador\nnunca é preenchimento."), h.replace("não é", "nunca é"));
assert.equal(troca(h, 1, "O que cada um faz & o que não faz."), h.replace("O que cada um\n   faz &amp; não faz.", "O que cada um faz &amp; o que não faz."));
assert.equal(troca(h, 2, "Arraste →"), h.replace("Arrasta &rarr;", "Arraste →"));
// quebras de linha: tirar e pôr
assert.equal(troca(h, 0, "Bioestimulador não é preenchimento."), h.replace("Bioestimulador<br>", "Bioestimulador "));
assert.equal(troca(h, 1, "O que cada um\nfaz & não faz."), h.replace("um\n   faz", "um<br>faz"));
// palavra colada em pontuação de fora do destaque
h = pg(`<h1>e quando o caminho é <span class="d">outro</span>.</h1>`); assert.equal(troca(h, 0, "e quando o caminho é diferente."), h.replace("outro", "diferente"));
// linhas feitas com spans colados
h = pg(`<h1><span>Com quem você</span><span>quer construir</span><span>2027?</span></h1><div><b>01</b><i>Meta</i></div>`);
assert.deepEqual(T(h), ["Com quem você\nquer construir\n2027?", "01\nMeta"]); assert.equal(troca(h, 0, "Com quem você\nquer crescer em\n2028?"), h.replace("construir", "crescer em").replace("2027", "2028"));
// apagar um texto; nada digitado vira código
assert.equal(troca(h, 1, ""), h.replace("01", "").replace("Meta", ""));
h = pg("<p>Oi</p>"); assert.equal(troca(h, 0, `<img src=x> {{quadro-1}} & "ok"`), pg(`<p>&lt;img src=x&gt; &#123;&#123;quadro-1}} &amp; "ok"</p>`));
assert.deepEqual(T(troca(h, 0, "a < b & {c}")), ["a < b & {c}"]);
h = pg("<p>5&nbsp;erros &eacute; &bizarro; 😀 fim</p>"); assert.equal(T(h)[0], "5\u00a0erros é &bizarro; 😀 fim"); assert.equal(troca(h, 0, "5\u00a0erros é &bizarro; 😀 começo"), pg("<p>5&nbsp;erros é &bizarro; 😀 começo</p>"));
assert.throws(() => trocarTextos(h, [{ i: 0, de: "outra coisa", para: "x" }]), /não é mais o mesmo/); assert.throws(() => trocarTextos(h, [{ i: 9, de: "x", para: "y" }]));
assert.deepEqual(T(""), []); assert.deepEqual(T("<body><img></body>"), []);
console.log("Texto da arte (leitura e troca): tudo certo");

// do pedido à entrega
const casa = mkdtempSync(join(tmpdir(), "spectra-texto-"));
const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64");
let video = null, fila = [], chamadas = [], enviados = [];
const servidor = createServer(async (q, r) => {
  const partes = []; for await (const c of q) partes.push(c);
  const json = (x, s = 200) => { r.writeHead(s, { "Content-Type": "application/json" }); r.end(JSON.stringify(x)); };
  if (q.url.endsWith("/v.mp4")) { // o ffmpeg lê por trechos
    const m = /bytes=(\d+)-(\d*)/.exec(q.headers.range ?? ""), de = m ? +m[1] : 0, ate = m?.[2] ? +m[2] : video.length - 1;
    r.writeHead(m ? 206 : 200, { "Content-Type": "video/mp4", "Accept-Ranges": "bytes", "Content-Length": ate - de + 1, ...(m ? { "Content-Range": `bytes ${de}-${ate}/${video.length}` } : {}) }); return r.end(video.subarray(de, ate + 1));
  }
  if (q.url.startsWith("/storage/") && q.method === "GET") { r.writeHead(200, { "Content-Type": "image/png" }); return r.end(png); }
  if (q.url.startsWith("/storage/")) { enviados.push([q.url.split("/midias/")[1], Buffer.concat(partes)]); return json({}); }
  const nome = q.url.split("/rpc/")[1], c = JSON.parse(Buffer.concat(partes).toString() || "{}"); chamadas.push([nome, c]);
  return json(nome === "especialista_pegar" ? fila.shift() ?? null : nome === "especialista_autorizar_envio" ? "tok" : nome === "especialista_gravacoes" ? [] : null);
});
await new Promise((ok) => servidor.listen(0, "127.0.0.1", ok));
const base = `http://127.0.0.1:${servidor.address().port}`, midia = (id) => `${base}/storage/v1/object/public/midias/${id}`;
for (const a of ["designer", "revisor"]) { mkdirSync(join(casa, "agentes", a), { recursive: true }); writeFileSync(join(casa, "agentes", a, "CLAUDE.md"), a); }
const falso = join(casa, "claude");
writeFileSync(falso, `#!${process.execPath}
const fs=require("fs"),a=process.cwd().split("/").pop();fs.writeFileSync("../../pedido-"+a+".txt",fs.readFileSync(0,"utf8"));
if(a==="designer"){const d=".referencias/"+fs.readdirSync(".referencias")[0];fs.writeFileSync("../../vistos.json",JSON.stringify(Object.fromEntries(fs.readdirSync(d).map(n=>[n,n.endsWith(".html")?fs.readFileSync(d+"/"+n,"utf8"):""]))));}
console.log(JSON.stringify({type:"result",result:a==="revisor"?JSON.stringify({checagens:[{regra:"ok",ok:true}]}):fs.readFileSync("../../resposta-"+a+".json","utf8")}));`);
chmodSync(falso, 0o755);
const rodar = async (entrada, falha, tipo = "criar_arte") => {
  chamadas = []; enviados = []; for (const a of ["designer", "revisor"]) rmSync(join(casa, `pedido-${a}.txt`), { force: true });
  fila = [{ id: "d1", agente_id: "designer", tipo, titulo: "Corrigir texto: X", instrucoes: "INSTRUCAO", tentativa: 1, entrada, cliente: { nome: "Cliente", modelos: [{ id: "m1", tipo: "Carrossel", titulo: "M" }] } }];
  await new Promise((ok, erro) => spawn(process.execPath, [fileURLToPath(new URL("../especialistas/verificador/verificar.mjs", import.meta.url))], { stdio: "inherit",
    env: { ...process.env, SPECTRA_HOME: casa, SPECTRA_SUPABASE_URL: base, SPECTRA_SITE: base, SPECTRA_CHAVE_TESTE: "k", SPECTRA_CLAUDE_BIN: falso, SPECTRA_ESPECIALISTAS: "designer" } }).on("error", erro).on("close", ok));
  const e = chamadas.find(([n]) => n === (falha ? "especialista_falhar" : "especialista_entregar")); assert.ok(e, readFileSync(join(casa, "logs", "verificador.log"), "utf8")); return falha ? e[1].p_erro : e[1];
};
try {
  const tela = (id, t) => ({ id, nome: `Tela ${id}`, formato: "4:5", html: pg(`<h1>${t}</h1>`) }), item = (id) => ({ id, nome: `${id}`, tipo: "image/png" });
  const post = { formato: "Carrossel", canal: "Feed" };
  // carrossel que ainda espera aprovação: só a tela 2 é refeita, e as outras seguem com o mesmo arquivo
  let e = await rodar({ post_id: "p9", post, correcao: { trocas: [{ arte: "b.png", i: 0, de: "Cafe coado", para: "Café coado" }], artes: [tela("b.png", "Cafe coado")], junto: [tela("a.png", "Um"), tela("c.png", "Três")], itens: ["a.png", "b.png", "c.png"].map(item), sai: ["b.png", "velha.png"] } });
  let c = e.p_conteudo; const nova = "esp-tok-1.png";
  assert.deepEqual(c.correcao.itens.map((x) => x.id), ["a.png", nova, "c.png"]); assert.deepEqual(c.correcao.sai, ["b.png", "velha.png"]); assert.deepEqual(c.correcao.trocas, [{ nome: "Tela b.png", de: "Cafe coado", para: "Café coado" }]);
  assert.deepEqual(c.artes.map((x) => x.id), [nova, "a.png", "c.png"]); assert.ok(c.artes[0].html.includes("Café coado")); assert.equal(c.post_id, "p9"); assert.equal(c.modelos, undefined);
  assert.equal(enviados.length, 1); assert.deepEqual([enviados[0][1].readUInt32BE(16), enviados[0][1].readUInt32BE(20)], [1080, 1350]);
  assert.ok(!existsSync(join(casa, "pedido-designer.txt"))); // nada foi redesenhado
  assert.match(readFileSync(join(casa, "pedido-revisor.txt"), "utf8"), /Café coado/); assert.equal(e.p_checagens[0].ok, true);
  // a página mudou, nada mudou ou o texto virou endereço: não entrega
  const falha = (trocas, html) => rodar({ post_id: "p9", post, correcao: { trocas, artes: [{ ...tela("b.png", "Oi"), ...(html ? { html } : {}) }], itens: [item("b.png")], sai: [] } }, true);
  assert.match(await falha([{ arte: "b.png", i: 0, de: "Outro", para: "x" }]), /não é mais o mesmo/); assert.match(await falha([{ arte: "b.png", i: 0, de: "Oi", para: "Oi " }]), /Nenhum texto mudou/);
  assert.match(await falha([{ arte: "b.png", i: 0, de: "Oi", para: "Tchau" }], pg('<h1>Oi</h1><img src="https://outro.com/x.png">')), /endereço não permitido/); assert.equal(enviados.length, 0);
  // capa do Reels: a cena do vídeo é tirada de novo, igual, e só o texto muda
  const ff = acharFfmpeg();
  if (!ff) console.log("(sem ffmpeg: a capa não foi testada)");
  else {
    execFileSync(ff, ["-v", "error", "-y", "-f", "lavfi", "-i", "testsrc=s=540x960:d=4", "-pix_fmt", "yuv420p", join(casa, "v.mp4")]); video = readFileSync(join(casa, "v.mp4"));
    const html = pg('<img src="{{quadro-3}}"><h1>Cafe</h1>'), capa = (para) => ({ post_id: "p9", post, video: { id: "v.mp4" }, correcao: { trocas: [{ arte: "c.png", i: 0, de: "Cafe", para }], artes: [{ id: "c.png", nome: "Capa", formato: "9:16", html }] } });
    e = await rodar(capa("Café"), false, "criar_capa"); c = e.p_conteudo; assert.equal(c.capa_de, "v.mp4"); assert.equal(c.artes.length, 1); assert.ok(c.artes[0].html.includes("{{quadro-3}}") && c.artes[0].html.includes("Café")); assert.equal(enviados[0][1].readUInt32BE(20), 1920); assert.ok(!existsSync(join(casa, "pedido-designer.txt")));
  }
  console.log("Texto da arte (verificador): tudo certo");
} finally { servidor.close(); rmSync(casa, { recursive: true, force: true }); }
