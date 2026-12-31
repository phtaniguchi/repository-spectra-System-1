// Peça aprovada vira modelo, no banco: o que especialista_pegar manda, com todas as migrações num banco local.
// Uso: copie com base-banco.mjs para uma pasta com `npm i @electric-sql/pglite` e rode: node teste-modelo-banco.mjs <repo>/supabase/migrations
import assert from "node:assert/strict";
import { q } from "./base-banco.mjs";
const um = async (s, a) => Object.values((await q(s, a))[0] ?? {})[0];
await q("insert into agentes(id,nome,funcao) values('redator','R','f'),('designer','D','f'),('estrategista','E','f'),('analista','A','f') on conflict do nothing"); await q("update agentes set ativo=true");
await q("insert into clientes(id,data) values('c1','{\"nome\":\"C\"}'),('c2','{\"nome\":\"D\"}')");
await q("insert into especialistas_chaves(nome,chave_hash) values('Mac',encode(extensions.digest('k','sha256'),'hex'))");
const post = (titulo, x = {}, midia = [], st = "Aprovado", capa) => ({ clienteId: "c1", titulo, formato: "Carrossel", canal: "Feed", status: "Aprovado", ...x,
  etapas: { tema: { texto: "t", status: "Aprovado" }, roteiro: { texto: `roteiro ${titulo}`, status: st }, direcao: { texto: "d", status: "Aprovado" }, legenda: { texto: "l", status: "Aprovado" }, midia: { itens: midia, ...(capa ? { capa } : {}), status: "Aprovado" } } });
const img = (id) => ({ id, nome: id, tipo: "image/png" }), marca = (em, nota) => ({ modelo: { em, ...(nota ? { nota } : {}) } });
const por = (id, d) => q("insert into posts(id,data) values($1,$2) on conflict (id) do update set data=excluded.data", [id, d]);
await por("a", post("antigo", marca("2026-12-01"), [img("a1.png")]));
await por("b", post("novo", marca("2026-12-20", "título grande"), [img("b1.png"), img("b2.png"), { id: "v.mp4", tipo: "video/mp4" }]));
await por("c", post("em ajuste", { formato: "Estático", ...marca("2026-12-20") }, [], "Ajuste"));
await por("d", post("reels", { formato: "Reels", ...marca("2026-12-20") }, [{ id: "r.mp4", tipo: "video/mp4" }], "Aprovado", { id: "capa.png", nome: "Capa", video: "r.mp4" }));
await por("e", post("story", { canal: "Stories", ...marca("2026-12-20") }, []));
await por("f", post("sem marca", { formato: "Estático", modelo: null }));
await por("g", post("outro cliente", { clienteId: "c2", ...marca("2026-12-29") }));
await q("insert into aprovacoes(agente_id,cliente_id,tipo,titulo,conteudo,status) values('designer','c1','criar_arte','x',$1,'aprovado'),('redator','c1','escrever_post','y','{\"posts\":[]}','aprovado'),('designer','c2','criar_arte','z',$2,'aprovado')",
  [{ artes: [{ id: "b1.png", html: "<p>um</p>" }, { id: "b2.png", html: "<p>dois</p>" }] }, { artes: [{ id: "a1.png", html: "de outro cliente" }] }]);
await q("update demandas set status='cancelada'"); // as passagens automáticas dos posts acima não interessam aqui
const pegar = async (ag, tipo) => { await q("insert into demandas(agente_id,cliente_id,tipo,titulo,instrucoes,entrada) values($1,'c1',$2,'t','i','{}')", [ag, tipo]); return um("select especialista_pegar('k',array[$1])", [ag]); };
let d = await pegar("redator", "escrever_post"), m = Object.fromEntries(d.cliente.modelos.map((x) => [x.tipo, x]));
assert.deepEqual(Object.keys(m).sort(), ["Carrossel", "Reels", "Stories"]); // em ajuste, sem marca e de outro cliente ficam fora
assert.equal(m.Carrossel.id, "b"); assert.equal(m.Carrossel.nota, "título grande"); assert.equal(m.Carrossel.roteiro, "roteiro novo");
assert.deepEqual(m.Carrossel.artes.map((x) => [x.id, x.html]), [["b1.png", "<p>um</p>"], ["b2.png", "<p>dois</p>"]]);
assert.deepEqual(m.Reels.artes, [{ id: "capa.png", nome: "Capa", html: null }]); assert.deepEqual(m.Stories.artes, []);
assert.equal(d.cliente.nome, "C"); assert.ok("kit_visual" in d.cliente && "concorrencia" in d.cliente);
assert.equal((await pegar("estrategista", "gerar_calendario")).cliente.modelos.length, 3);
assert.equal((await pegar("estrategista", "gerar_briefing")).cliente.modelos, null); assert.equal((await pegar("analista", "analisar_resultados")).cliente.modelos, null);
// desmarcado: volta ao outro só se ele ainda estiver marcado; arte de outro cliente nunca vem
await q("update posts set data=data||'{\"modelo\":null}' where id='b'"); d = await pegar("designer", "criar_arte"); const a = d.cliente.modelos.find((x) => x.tipo === "Carrossel");
assert.equal(a.id, "a"); assert.equal(a.artes[0].html, null);
await q("set role anon"); await assert.rejects(q("select _modelos_do_cliente('c1')"), /permission denied/);
console.log("Modelo no banco: tudo certo"); process.exit(0);
