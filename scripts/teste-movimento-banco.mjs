// Carrossel com movimento, no banco: envio do vídeo pelo Mac, retrato do post e o que cada rede recebe, com todas as migrações num banco local.
// Uso: copie com base-banco.mjs para uma pasta com `npm i @electric-sql/pglite` e rode: node teste-movimento-banco.mjs <repo>/supabase/migrations
import assert from "node:assert/strict";
import { q } from "./base-banco.mjs";
const um = async (s, a) => Object.values((await q(s, a))[0] ?? {})[0];
await q("insert into agentes(id,nome,funcao) values('designer','D','f'),('qa','Q','f') on conflict do nothing");
await q("insert into clientes(id,data) values('c1','{\"nome\":\"C\"}')");
const dem = await um("insert into demandas(agente_id,cliente_id,tipo,titulo,instrucoes,entrada,status) values('designer','c1','criar_arte','t','i','{}','em_producao') returning id");
const tok = "a".repeat(64); await q("insert into especialistas_envios(token,demanda_id) values($1,$2)", [tok, dem]);
const ok = (n) => um("select _envio_esp_ok($1)", [n]);
assert.equal(await ok(`esp-${tok}-1.png`), true); assert.equal(await ok(`esp-${tok}-1.mp4`), true);
for (const n of [`esp-${tok}-1.mov`, `esp-${tok}-1.html`, `esp-${"b".repeat(64)}-1.mp4`, "x.mp4", null]) assert.equal(await ok(n), false, String(n));
await q("update demandas set status='entregue' where id=$1", [dem]); assert.equal(await ok(`esp-${tok}-1.mp4`), false);

const etapa = (x = {}) => ({ texto: "t", status: "Aprovado", ...x });
const post = (itens) => ({ clienteId: "c1", titulo: "P", formato: "Carrossel", canal: "Feed", status: "Aprovado", etapas: { tema: etapa(), roteiro: etapa(), direcao: etapa(), legenda: etapa({ texto: "Legenda" }), midia: { itens, status: "Aprovado", capaId: "1.png" } } });
const A = [{ id: "1.png", tipo: "image/png" }, { id: "2.png", tipo: "image/png" }], M = [{ ...A[0], video: "1.mp4" }, A[1]];
const ret = (d) => um("select _post_assinatura($1::jsonb)", [d]), antigo = (await import("node:crypto")).createHash("md5").update("Legenda|1.png,2.png|1.png|Feed|Carrossel").digest("hex");
assert.equal(await ret(post(A)), antigo); assert.notEqual(await ret(post(M)), antigo); // post sem vídeo: o mesmo retrato de sempre
await q("create or replace function public.acesso(p_area text, p_editar boolean default false) returns boolean language sql as 'select true'");
for (const n of ["1.jpg", "2.jpg", "1.mp4", "outro.mp4"]) await q("insert into storage.objects(bucket_id,name) values('midias',$1)", [n]);
const con = {}; for (const r of ["instagram", "facebook"]) con[r] = await um("insert into meta_conexoes(cliente_id,rede,via,conta_id,nome,status) values('c1',$1,'facebook',$1,$1,'ativa') returning id", [r]);
const J = [{ id: "1.jpg", tipo: "image/jpeg", video: "1.mp4" }, { id: "2.jpg", tipo: "image/jpeg" }];
let n = 0; const pedir = async (itens, midias) => { const id = `p${++n}`; await q("insert into posts(id,data) values($1,$2)", [id, post(itens)]); await q("select publicacao_pedir($1,$2::uuid[],$3::jsonb)", [id, Object.values(con), midias]); return Object.fromEntries((await q("select rede,midias,formato from meta_envios where post_id=$1", [id])).map((x) => [x.rede, x])); };
let e = await pedir(M, J);
assert.deepEqual(e.instagram.midias, [{ id: "1.mp4", tipo: "video/mp4" }, { id: "2.jpg", tipo: "image/jpeg" }]); assert.equal(e.instagram.formato, "carrossel");
assert.deepEqual(e.facebook.midias, [{ id: "1.jpg", tipo: "image/jpeg" }, { id: "2.jpg", tipo: "image/jpeg" }]);
e = await pedir(A, J.map(({ video, ...x }) => x)); assert.deepEqual(e.instagram.midias, e.facebook.midias);
await assert.rejects(pedir(M, [{ ...J[0], video: "outro.mp4" }, J[1]]), /vídeo da tela/); // só o vídeo aprovado no post
await assert.rejects(pedir(A, J), /vídeo da tela/);
console.log("Movimento no banco: tudo certo"); process.exit(0);
