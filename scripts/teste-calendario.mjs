// O calendário só chega em Aprovações com roteiro e legenda em todos os posts, e continua de onde parou se a cota acabar.
// Servidor e Claude falsos, nada toca a produção. Rode: node scripts/teste-calendario.mjs
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { juntarTextos, postCompleto } from "../especialistas/verificador/verificar.mjs";

// regras puras
const plano = [{ titulo: "A", tema: "ta", direcao: "da", canal: "Feed" }, { titulo: "B", tema: "tb", canal: "Stories" }];
const j = juntarTextos(plano, [{ numero: 2, titulo: "X", tema: "X", roteiro: " rb ", direcao: "db" }, { numero: "1", roteiro: "ra", direcao: "X", legenda: "la" }, null, { numero: 9, roteiro: "z" }]);
assert.deepEqual(j[0], { titulo: "A", tema: "ta", direcao: "da", canal: "Feed", roteiro: "ra", legenda: "la" }); // direção do Estrategista fica
assert.deepEqual(j[1], { titulo: "B", tema: "tb", canal: "Stories", roteiro: "rb", direcao: "db" });
assert.ok(postCompleto(j[0]) && postCompleto(j[1])); // Stories não precisa de legenda
assert.ok(!postCompleto({ roteiro: "r", canal: "Feed" }) && !postCompleto({ roteiro: "  ", legenda: "l" }) && !postCompleto(null));

const casa = mkdtempSync(join(tmpdir(), "calendario-")), VERIFICADOR = join(dirname(fileURLToPath(import.meta.url)), "../especialistas/verificador/verificar.mjs");
for (const a of ["estrategista", "redator", "revisor"]) { mkdirSync(join(casa, "agentes", a), { recursive: true }); writeFileSync(join(casa, "agentes", a, "CLAUDE.md"), "x"); }
const falso = join(casa, "claude"), chamou = join(casa, "chamou.log"), modo = join(casa, "modo");
writeFileSync(falso, `#!${process.execPath}
const fs = require("fs"), quem = require("path").basename(process.cwd()), p = fs.readFileSync(0, "utf8"), modo = fs.readFileSync(${JSON.stringify(modo)}, "utf8");
fs.appendFileSync(${JSON.stringify(chamou)}, quem + "\\n");
const n = fs.readFileSync(${JSON.stringify(chamou)}, "utf8").split("\\n").filter((x) => x === "redator").length;
const fim = (o) => { console.log(JSON.stringify({ type: "result", result: typeof o === "string" ? o : JSON.stringify(o) })); process.exit(0); };
if (quem === "estrategista") fim(modo === "sem-posts" ? { titulo: "Cal", posts: [] } : { titulo: "Cal", resumo: "Plano.", posts: Array.from({ length: 10 }, (_, i) => ({ data: "2027-01-" + (10 + i), canal: "Feed", formato: "Reels", titulo: "P" + (i + 1), tema: "t" + (i + 1), direcao: "d" + (i + 1) })) });
if (quem === "revisor") { fs.writeFileSync(${JSON.stringify(join(casa, "revisado"))}, p); fim({ checagens: [{ regra: "ok", ok: true }] }); }
if (modo === "cota" && n === 2) { console.log(JSON.stringify({ is_error: true, result: "usage limit reached" })); process.exit(1); }
if (modo === "preguica") fim({ posts: [] });
const d = JSON.parse(p.split("<dados_do_pedido>\\n")[1].split("</dados_do_pedido>")[0]);
if (modo === "torto" && n === 1) fim("isto não é json");
let posts = d.escrever.map((x) => ({ numero: x.numero, titulo: "trocado", roteiro: "r" + x.numero, legenda: "l" + x.numero }));
if (modo === "torto" && n === 2) posts = posts.slice(1);
fim({ resumo: "Falta o WhatsApp.", posts, memorias: [{ categoria: "regra", texto: "m" + n }], aprendizados_oficio: ["Aprendizado de teste número " + n] });
`); chmodSync(falso, 0o755);

let pedido = null; const chamadas = [];
const servidor = createServer(async (q, r) => {
  let c = ""; for await (const x of q) c += x;
  const nome = q.url.split("/rpc/")[1]?.split("?")[0]; chamadas.push([nome, JSON.parse(c || "{}")]);
  r.setHeader("Content-Type", "application/json");
  if (nome === "especialista_pegar") { const d = pedido; pedido = null; return r.end(JSON.stringify(d)); }
  r.end("null");
});
await new Promise((ok) => servidor.listen(0, "127.0.0.1", ok));
const rodada = async (m, d) => {
  writeFileSync(modo, m); writeFileSync(chamou, ""); chamadas.length = 0;
  pedido = { agente_id: "estrategista", tipo: "gerar_calendario", titulo: "Cal", instrucoes: "i", entrada: { quantidade: 10 }, tentativa: 1, cliente: { nome: "Cliente" }, ...d };
  await new Promise((ok) => spawn(process.execPath, [VERIFICADOR], { stdio: "inherit", env: { ...process.env, SPECTRA_HOME: casa, SPECTRA_SUPABASE_URL: `http://127.0.0.1:${servidor.address().port}`, SPECTRA_CHAVE_TESTE: "k", SPECTRA_CLAUDE_BIN: falso, SPECTRA_ESPECIALISTAS: "estrategista,redator" } }).on("close", ok));
  const so = (n) => chamadas.filter(([x]) => x === n).map(([, c]) => c);
  return { quem: readFileSync(chamou, "utf8").trim().split("\n"), entregas: so("especialista_entregar"), falhas: so("especialista_falhar") };
};
const completo = (e) => { const p = e.p_conteudo.posts; assert.equal(p.length, 10); p.forEach((x, i) => assert.deepEqual([x.titulo, x.tema, x.direcao, x.roteiro, x.legenda], [`P${i + 1}`, `t${i + 1}`, `d${i + 1}`, `r${i + 1}`, `l${i + 1}`])); };
const rascunhos = () => (existsSync(join(casa, "rascunhos")) ? readdirSync(join(casa, "rascunhos")) : []);
try {
  // caminho normal: 10 posts em 3 vezes, revisão com os textos e uma entrega só
  let r = await rodada("normal", { id: "a1" });
  assert.deepEqual(r.quem, ["estrategista", "redator", "redator", "redator", "revisor"]);
  assert.equal(r.entregas.length, 1); assert.equal(r.falhas.length, 0); completo(r.entregas[0]);
  assert.match(r.entregas[0].p_conteudo.resumo, /^Plano\.[\s\S]*Falta o WhatsApp/); assert.equal(r.entregas[0].p_conteudo.memorias.length, 3);
  assert.match(readFileSync(join(casa, "revisado"), "utf8"), /"roteiro": "r10"/); assert.deepEqual(rascunhos(), []);
  assert.match(readFileSync(join(casa, "agentes", "redator", "aprendizados.md"), "utf8"), /número 3/);

  // cota acaba na segunda vez: nada é entregue; depois continua sem refazer o plano nem os 4 primeiros
  r = await rodada("cota", { id: "a2" });
  assert.equal(r.entregas.length, 0); assert.equal(r.falhas[0].p_motivo, "cota"); assert.deepEqual(rascunhos(), ["a2.json"]);
  r = await rodada("normal", { id: "a2", tentativa: 2 });
  assert.deepEqual(r.quem, ["redator", "redator", "revisor"]); completo(r.entregas[0]); assert.deepEqual(rascunhos(), []);

  // pedido mudou depois da parada: o rascunho velho não vale
  await rodada("cota", { id: "a3" });
  r = await rodada("normal", { id: "a3", entrada: { quantidade: 5 } });
  assert.equal(r.quem[0], "estrategista"); completo(r.entregas[0]);

  // resposta torta e post faltando: pede de novo só o que falta
  r = await rodada("torto", { id: "a4" });
  assert.equal(r.entregas.length, 1); completo(r.entregas[0]);

  // Redator nunca devolve, ou o plano vem vazio: vira erro, nunca um calendário sem roteiro
  r = await rodada("preguica", { id: "a5" });
  assert.equal(r.entregas.length, 0); assert.equal(r.falhas[0].p_motivo, "erro"); assert.match(r.falhas[0].p_erro, /10 post/);
  r = await rodada("sem-posts", { id: "a6" });
  assert.equal(r.entregas.length, 0); assert.match(r.falhas[0].p_erro, /não devolveu os posts/);

  // os outros pedidos do Estrategista e do Redator seguem como antes
  r = await rodada("normal", { id: "a7", tipo: "buscar_datas" });
  assert.deepEqual(r.quem, ["estrategista", "revisor"]); assert.equal(r.entregas.length, 1);
  console.log("Calendário completo: tudo certo");
} finally { servidor.close(); rmSync(casa, { recursive: true, force: true }); }
