// Peça aprovada vira modelo, no Mac: o que cada agente recebe e o que volta. Servidor de mentira e respostas prontas no lugar do Claude;
// não toca a internet, a produção nem a cota. Precisa do Chromium do Playwright. Rode: node scripts/teste-modelo.mjs
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { artesParaVer, modelosDoPedido, montagemDoModelo } from "../especialistas/verificador/modelos.mjs";

// qual modelo serve para qual pedido
const M = (id, tipo, x = {}) => ({ id, tipo, titulo: `T ${id}`, roteiro: `ROTEIRO-${id}`, direcao: `DIRECAO-${id}`, legenda: "L", artes: [], ...x });
const modelos = [M("m1", "Carrossel"), M("m2", "Reels"), M("m3", "Stories")];
const quais = (agente_id, tipo, entrada = {}, l = modelos) => modelosDoPedido({ agente_id, tipo, entrada, cliente: { modelos: l } }).map((m) => m.id).join();
assert.equal(quais("redator", "escrever_post"), "m1,m2,m3");
assert.equal(quais("redator", "escrever_post", { post_atual: { formato: "Carrossel", canal: "Feed" } }), "m1");
assert.equal(quais("redator", "escrever_post", { post_atual: { formato: "Carrossel", canal: "Stories" } }), "m3");
assert.equal(quais("redator", "escrever_post", { post_atual: { formato: "Estático", canal: "Feed" } }), "");
assert.equal(quais("redator", "reescrever_com_feedback", { post_id: "m1", post_atual: { formato: "Carrossel" } }), ""); // nunca de si mesmo
assert.equal(quais("designer", "criar_arte", { post: { formato: "Carrossel", canal: "Feed" } }), "m1");
assert.equal(quais("designer", "criar_arte"), ""); assert.equal(quais("designer", "criar_logo"), ""); assert.equal(quais("designer", "criar_capa"), "");
assert.equal(quais("designer", "criar_capa", {}, [M("m2", "Reels", { artes: [{ id: "c.png" }] })]), "m2");
assert.equal(quais("estrategista", "gerar_calendario"), "m1,m2,m3"); assert.equal(quais("analista", "analisar_resultados"), "");
for (const torto of [null, {}, "x", [null, {}, { id: 1 }]]) assert.equal(quais("redator", "escrever_post", {}, torto), "");
assert.deepEqual(artesParaVer([1, 2, 3, 4, 5, 6, 7]), [1, 4, 7]); assert.deepEqual(artesParaVer([1, 2]), [1, 2]);
const de = (id) => `https://x.supabase.co/storage/v1/object/public/midias/${id}`;
const h = montagemDoModelo(`<img src="${de("logo.png")}"><img src="${de("foto.jpg")}"><i style="background:url('${de("f2.jpg")}')"></i><img src="{{quadro-3}}">`, de, "logo.png");
assert.ok(h.includes("logo.png") && !/foto\.jpg|f2\.jpg|quadro/.test(h)); assert.equal(h.split("FOTO-DO-MODELO").length, 4);
assert.equal(montagemDoModelo(null, de), null); assert.equal(montagemDoModelo("x".repeat(70_000), de), null);

// do pedido à entrega
const casa = mkdtempSync(join(tmpdir(), "spectra-modelo-"));
const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64");
let fila = [], chamadas = [];
const servidor = createServer(async (q, r) => {
  const partes = []; for await (const c of q) partes.push(c);
  const json = (x, s = 200) => { r.writeHead(s, { "Content-Type": "application/json" }); r.end(JSON.stringify(x)); };
  if (q.url.startsWith("/storage/") && q.method === "GET") { r.writeHead(200, { "Content-Type": "image/png" }); return r.end(png); }
  if (q.url.startsWith("/storage/")) return json({});
  const nome = q.url.split("/rpc/")[1], c = JSON.parse(Buffer.concat(partes).toString() || "{}"); chamadas.push([nome, c]);
  return json(nome === "especialista_pegar" ? fila.shift() ?? null : nome === "especialista_autorizar_envio" ? "tok" : nome === "especialista_gravacoes" ? [] : null);
});
await new Promise((ok) => servidor.listen(0, "127.0.0.1", ok));
const base = `http://127.0.0.1:${servidor.address().port}`, midia = (id) => `${base}/storage/v1/object/public/midias/${id}`;
for (const a of ["designer", "redator", "estrategista", "revisor"]) { mkdirSync(join(casa, "agentes", a), { recursive: true }); writeFileSync(join(casa, "agentes", a, "CLAUDE.md"), a); }
const falso = join(casa, "claude");
writeFileSync(falso, `#!${process.execPath}
const fs=require("fs"),a=process.cwd().split("/").pop();fs.writeFileSync("../../pedido-"+a+".txt",fs.readFileSync(0,"utf8"));
if(a==="designer"){const d=".referencias/"+fs.readdirSync(".referencias")[0];fs.writeFileSync("../../vistos.json",JSON.stringify(Object.fromEntries(fs.readdirSync(d).map(n=>[n,n.endsWith(".html")?fs.readFileSync(d+"/"+n,"utf8"):""]))));}
console.log(JSON.stringify({type:"result",result:a==="revisor"?JSON.stringify({checagens:[{regra:"ok",ok:true}]}):fs.readFileSync("../../resposta-"+a+".json","utf8")}));`);
chmodSync(falso, 0o755);
const rodar = async (agente, tipo, entrada, cliente) => {
  chamadas = []; fila = [{ id: "d1", agente_id: agente, tipo, titulo: "x", instrucoes: "x", tentativa: 1, entrada, cliente: { nome: "Cliente", kit_visual: { logoId: "logo.png" }, ...cliente } }];
  await new Promise((ok, erro) => spawn(process.execPath, [fileURLToPath(new URL("../especialistas/verificador/verificar.mjs", import.meta.url))], { stdio: "inherit",
    env: { ...process.env, SPECTRA_HOME: casa, SPECTRA_SUPABASE_URL: base, SPECTRA_SITE: base, SPECTRA_CHAVE_TESTE: "k", SPECTRA_CLAUDE_BIN: falso, SPECTRA_ESPECIALISTAS: agente } }).on("error", erro).on("close", ok));
  const e = chamadas.find(([n]) => n === "especialista_entregar"); assert.ok(e, readFileSync(join(casa, "logs", "verificador.log"), "utf8")); return e[1].p_conteudo;
};
const pedido = (a) => readFileSync(join(casa, `pedido-${a}.txt`), "utf8"), responde = (a, x) => writeFileSync(join(casa, `resposta-${a}.json`), JSON.stringify(x));
try {
  // arte: o Designer vê a imagem e a montagem; a entrega diz de que modelo saiu, sem acreditar na resposta
  const html = `<!DOCTYPE html><html><body style="margin:0;background:#264"><img src="${midia("logo.png")}"><img src="${midia("foto-velha.jpg")}"><h1>Título do modelo</h1></body></html>`;
  responde("designer", { titulo: "Arte", resumo: "r", modelos: [{ id: "inventado" }], artes: [{ nome: "Tela 1", formato: "4:5", html: "<!DOCTYPE html><html><body style='margin:0;background:linear-gradient(#264,#fa3)'><h1>Texto novo do post</h1></body></html>" }] });
  let s = await rodar("designer", "criar_arte", { post_id: "p9", post: { formato: "Carrossel", canal: "Feed", roteiro: "R" } }, { modelos: [M("m1", "Carrossel", { nota: "NOTA-DA-EQUIPE", artes: [{ id: "a1.png", nome: "Tela 1", html }, { id: "a2.png", nome: "Tela 2" }] }), modelos[1]] });
  assert.deepEqual(s.modelos, [{ id: "m1", tipo: "Carrossel", titulo: "T m1" }]); assert.equal(s.post_id, "p9");
  const v = JSON.parse(readFileSync(join(casa, "vistos.json"))); assert.deepEqual(Object.keys(v).sort(), ["marca-1.png", "modelo-1.png", "modelo-2.png", "montagem-1.html"]);
  assert.ok(v["montagem-1.html"].includes("logo.png") && !v["montagem-1.html"].includes("foto-velha"));
  let p = pedido("designer"); assert.match(p, /"papel": "MODELO"/); assert.match(p, /NOTA-DA-EQUIPE/); assert.match(p, /marcou um post aprovado como modelo/); assert.ok(!p.includes("ROTEIRO-m2") && !p.includes("Título do modelo"));
  assert.match(pedido("revisor"), /ROTEIRO-m1/); assert.ok(!existsSync(join(casa, "agentes", "designer", ".referencias", "d1")));
  // sem modelo do mesmo tipo: tudo como antes
  s = await rodar("designer", "criar_arte", { post_id: "p9", post: { formato: "Estático", canal: "Feed" } }, { modelos }); assert.equal(s.modelos, undefined); p = pedido("designer"); assert.ok(!/modelo/i.test(p), p);
  // textos: o Redator lê o do mesmo tipo
  responde("redator", { titulo: "x", posts: [{ titulo: "x", formato: "Carrossel", roteiro: "r", legenda: "l" }] });
  s = await rodar("redator", "escrever_post", { post_id: "p9", post_atual: { formato: "Carrossel", canal: "Feed", etapas: {} } }, { modelos }); assert.equal(s.modelos[0].id, "m1"); p = pedido("redator"); assert.ok(p.includes("ROTEIRO-m1") && !p.includes("ROTEIRO-m2"));
  // calendário: o Estrategista vê a direção, o Redator vê o texto
  responde("estrategista", { titulo: "Cal", resumo: "r", posts: [{ titulo: "x", tema: "t", formato: "Carrossel", canal: "Feed", direcao: "d" }] });
  responde("redator", { posts: [{ numero: 1, roteiro: "r", legenda: "l" }] });
  s = await rodar("estrategista", "gerar_calendario", {}, { modelos }); assert.equal(s.modelos.length, 3); assert.equal(s.posts[0].roteiro, "r");
  p = pedido("estrategista"); assert.ok(p.includes("DIRECAO-m1") && !p.includes("ROTEIRO-m1")); p = pedido("redator"); assert.ok(p.includes("ROTEIRO-m1") && p.includes("ROTEIRO-m2"));
  console.log("Modelo (verificador): tudo certo");
} finally { servidor.close(); rmSync(casa, { recursive: true, force: true }); }
