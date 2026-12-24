// Capa do Reels no verificador, do vídeo à entrega: um banco e um site de mentira neste computador, um vídeo gerado na hora
// e respostas prontas no lugar do Claude. Não toca a internet, a produção nem a cota. Precisa do ffmpeg do editor de vídeo e do Chromium.
import assert from "node:assert/strict";
import { execFileSync, spawn } from "node:child_process";
import { chmodSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
const VERIFICADOR = fileURLToPath(new URL("../especialistas/verificador/verificar.mjs", import.meta.url));
const casa = mkdtempSync(join(tmpdir(), "spectra-capa-"));
process.env.SPECTRA_HOME = casa; // antes de carregar: o verificador cria a pasta de registros nela
const { acharFfmpeg, capaRecusada, duracaoDe, momentos, urlVideo } = await import(VERIFICADOR);

// regras
assert.equal(duracaoDe("Duration: 00:01:02.50, start"), 62.5); assert.equal(duracaoDe("nada"), 0);
const m = momentos(100); assert.equal(m.length, 8); assert.ok(m[0] > 0 && m.at(-1) < 100);
assert.match(urlVideo("r2-abc.mp4"), /\/api\/videos\/abc\.mp4$/); assert.match(urlVideo("abc.mp4"), /\/midias\/abc\.mp4$/);
const capa = (html, formato = "9:16") => [{ nome: "Capa do Reels", formato, html }], tem = { "quadro-1": "data:," };
assert.equal(capaRecusada(capa('<img src="{{quadro-1}}">'), tem), null);
assert.match(capaRecusada(capa('<img src="{{quadro-9}}">'), tem), /não existe/); assert.match(capaRecusada(capa("<p>só texto</p>"), tem), /nenhum quadro/);
assert.match(capaRecusada(capa('<img src="{{quadro-1}}">', "4:5"), tem), /9:16/); assert.match(capaRecusada([], tem), /uma arte só/);

// vídeo: verde na primeira metade, azul na segunda
const ffmpeg = acharFfmpeg(); assert.ok(ffmpeg, "falta o ffmpeg");
const video = join(casa, "v.mp4");
execFileSync(ffmpeg, ["-y", "-loglevel", "error", "-f", "lavfi", "-i", "color=c=0x00b050:s=540x960:d=4:r=25", "-f", "lavfi", "-i", "color=c=0x1030d0:s=540x960:d=4:r=25",
  "-filter_complex", "[0][1]concat=n=2,format=yuv420p", "-c:v", "libx264", "-movflags", "+faststart", video]);

// banco e site de mentira
let fila = [], chamadas = [], enviados = {}, cancelado = false;
const servidor = createServer(async (q, r) => {
  const partes = []; for await (const c of q) partes.push(c);
  const corpo = Buffer.concat(partes), json = (x, s = 200) => { r.writeHead(s, { "Content-Type": "application/json" }); r.end(JSON.stringify(x)); };
  if (q.url.startsWith("/api/videos/") && q.url.endsWith("/v.mp4")) {
    const b = readFileSync(video), f = /bytes=(\d+)-(\d*)/.exec(q.headers.range ?? ""), de = f ? +f[1] : 0, ate = f?.[2] ? Math.min(+f[2], b.length - 1) : b.length - 1;
    r.writeHead(f ? 206 : 200, { "Content-Type": "video/mp4", "Accept-Ranges": "bytes", "Content-Length": ate - de + 1, ...(f ? { "Content-Range": `bytes ${de}-${ate}/${b.length}` } : {}) });
    return r.end(b.subarray(de, ate + 1));
  }
  if (q.url.startsWith("/storage/") && q.method === "POST") { enviados[q.url.split("/").pop()] = corpo; return json({}); }
  if (!q.url.startsWith("/rest/v1/rpc/")) return json({}, 404);
  const nome = q.url.split("/rpc/")[1], c = JSON.parse(corpo.toString() || "{}"); chamadas.push([nome, c]);
  if (nome === "especialista_pegar") return json(c.p_agentes.includes("designer") ? fila.shift() ?? null : null);
  if (nome === "especialista_autorizar_envio") return cancelado ? json({ message: "envio nao autorizado" }, 400) : json("tok");
  return json(nome === "especialista_gravacoes" ? [] : null);
});
await new Promise((ok) => servidor.listen(0, "127.0.0.1", ok));
const base = `http://127.0.0.1:${servidor.address().port}`;

// no lugar do Claude: o Designer devolve o que está em resposta.json e guarda o que recebeu
for (const a of ["designer", "revisor"]) { mkdirSync(join(casa, "agentes", a), { recursive: true }); writeFileSync(join(casa, "agentes", a, "CLAUDE.md"), a); }
const falso = join(casa, "claude");
writeFileSync(falso, `#!${process.execPath}
const fs=require("fs"),designer=process.cwd().endsWith("designer");const p=fs.readFileSync(0,"utf8");
if(designer){fs.writeFileSync("../../pedido.txt",p);const d=".referencias/"+fs.readdirSync(".referencias")[0];fs.writeFileSync("../../vistos.json",JSON.stringify(fs.readdirSync(d)));}
console.log(JSON.stringify({type:"result",result:designer?fs.readFileSync("../../resposta.json","utf8"):JSON.stringify({checagens:[{regra:"Capa sem promessa",ok:true}]})}));`);
chmodSync(falso, 0o755);
const rodar = async (html, video = "r2-v.mp4") => {
  chamadas = []; enviados = {};
  writeFileSync(join(casa, "resposta.json"), JSON.stringify({ titulo: "Capa", resumo: "Cena 1", capa_de: "inventado", artes: capa(html) }));
  fila = [{ id: "d1", agente_id: "designer", tipo: "criar_capa", titulo: "Capa: Reels", instrucoes: "x", tentativa: 1, cliente: { nome: "Cliente", kit_visual: {} }, entrada: { post_id: "p1", video: { id: video, nome: "v", tipo: "video/mp4" } } }];
  await new Promise((ok, erro) => spawn(process.execPath, [VERIFICADOR], { stdio: "inherit", env: { ...process.env, SPECTRA_SUPABASE_URL: base, SPECTRA_SITE: base, SPECTRA_CHAVE_TESTE: "k", SPECTRA_CLAUDE_BIN: falso, SPECTRA_ESPECIALISTAS: "designer" } }).on("error", erro).on("close", ok));
  return (n) => chamadas.filter(([x]) => x === n).map(([, c]) => c);
};
const pagina = (n) => `<!DOCTYPE html><html><head><style>body{margin:0}img{width:1080px;height:1920px;object-fit:cover;display:block}</style></head><body><img src="{{quadro-${n}}}"></body></html>`;
try {
  // a capa sai com a cena escolhida, no tamanho certo, presa ao vídeo do pedido
  let de = await rodar(pagina(8)); const [e] = de("especialista_entregar"); assert.ok(e, readFileSync(join(casa, "logs", "verificador.log"), "utf8"));
  assert.equal(e.p_conteudo.capa_de, "r2-v.mp4"); assert.equal(e.p_conteudo.post_id, "p1"); assert.equal(e.p_conteudo.artes.length, 1);
  const png = Object.values(enviados)[0]; assert.deepEqual([png.readUInt32BE(16), png.readUInt32BE(20)], [1080, 1920]);
  writeFileSync(join(casa, "capa.png"), png);
  const [r, g, b] = execFileSync(ffmpeg, ["-loglevel", "error", "-i", join(casa, "capa.png"), "-vf", "scale=1:1", "-f", "rawvideo", "-pix_fmt", "rgb24", "-"]);
  assert.ok(b > 150 && r < 60 && g < 90, `a capa não usou a cena 8: ${[r, g, b]}`);
  assert.equal(JSON.parse(readFileSync(join(casa, "vistos.json"))).filter((x) => x.startsWith("quadro-")).length, 8);
  assert.match(readFileSync(join(casa, "pedido.txt"), "utf8"), /"papel": "QUADRO"/);
  assert.deepEqual(readdirSync(join(casa, "agentes", "designer", ".referencias")), []); // os quadros não ficam no Mac
  // sem quadro do vídeo, a capa é recusada e nada sobe
  de = await rodar("<!DOCTYPE html><html><body><p>uma capa só com texto, sem o vídeo</p></body></html>");
  assert.match(de("especialista_falhar")[0].p_erro, /nenhum quadro/); assert.deepEqual(enviados, {});
  // vídeo que não abre: o motivo chega à tela, sem gastar cota
  de = await rodar(pagina(1), "r2-sumiu.mp4"); assert.match(de("especialista_falhar")[0].p_erro, /não consegui abrir o vídeo/);
  // o vídeo foi trocado no meio: o pedido cancelado não vira erro
  cancelado = true; de = await rodar(pagina(1)); assert.equal(de("especialista_entregar").length, 0); assert.deepEqual(enviados, {});
  console.log("Capa do Reels (verificador): tudo certo");
} finally { servidor.close(); rmSync(casa, { recursive: true, force: true }); }
