// Fotos escolhidas no banco do cliente, no banco de dados: quando o pedido nasce, o que o Mac recebe, a entrega e quem pode pedir, com todas as migrações num banco local.
// Uso: copie com base-banco.mjs para uma pasta com `npm i @electric-sql/pglite` e rode: node teste-fotos-banco.mjs <repo>/supabase/migrations
import assert from "node:assert/strict";
import { q } from "./base-banco.mjs";
const um = async (s, a) => Object.values((await q(s, a))[0] ?? {})[0];
await q("insert into agentes(id,nome,funcao) values('designer','D','f'),('redator','R','f'),('diretor','Di','f') on conflict do nothing"); await q("update agentes set ativo=true");
await q("insert into clientes(id,data) values('c1','{\"nome\":\"C\"}'),('c2','{\"nome\":\"D\"}')");
await q("insert into especialistas_chaves(nome,chave_hash) values('Mac',encode(extensions.digest('k','sha256'),'hex'))");
const st = (s) => ({ texto: "t", status: s });
const post = (x = {}, s = "Aprovado") => ({ clienteId: "c1", titulo: "P", formato: "Carrossel", canal: "Feed", etapas: { tema: st("Aprovado"), roteiro: st(s), direcao: st("Aprovado"), legenda: st("Aprovado"), midia: { itens: [], status: "Rascunho" } }, ...x });
const por = (id, d) => q("insert into posts(id,data) values($1,$2) on conflict (id) do update set data=excluded.data", [id, d]);
const foto = (id, x = {}) => q("insert into arquivos(id,data) values($1,$2)", [id, { clienteId: "c1", nome: id, tipo: "image/jpeg", pasta: "Novos arquivos", assetId: `${id}.jpg`, em: `2026-12-30T10:00:0${id.length}Z`, ...x }]);
const pedidos = () => q("select * from demandas where tipo='escolher_fotos' order by criado_em"), artes = () => q("select * from demandas where tipo='criar_arte'");
const dado = (id) => um("select data from posts where id=$1", [id]);

// sem foto no banco, nada é pedido; arte de agente, Marca, Usados, foto de post, HEIC e de outro cliente não contam
await foto("logo", { pasta: "Marca" }); await foto("arte", { assetId: "esp-1.png" }); await foto("usada", { pasta: "Usados" }); await foto("dopost", { postId: "zz" }); await foto("heic", { tipo: "image/heic" }); await foto("alheia", { clienteId: "c2" });
await por("a", post()); assert.equal((await pedidos()).length, 0); assert.equal(await um("select count(*)::int from _banco_de_fotos('c1')"), 0);
// com foto: o post que fica pronto entra sozinho, os seguintes vão para o mesmo pedido
await foto("f1"); await foto("f22", { pasta: "Gravação de janeiro" }); await foto("f333");
await por("b", post({}, "Rascunho")); assert.equal((await pedidos()).length, 0);
await por("b", post()); await por("c", post({ formato: "Estático", canal: "Stories" })); await por("r", post({ formato: "Reels" })); await por("m", post({ material: { fotos: [{ id: "x.jpg" }], em: "x" } }));
let p = await pedidos(); assert.equal(p.length, 1); assert.deepEqual([...p[0].entrada.posts].sort(), ["b", "c"]); assert.equal(p[0].entrada.automatico, true); assert.equal(p[0].titulo, "Escolher as fotos de 2 posts");
await por("b", { ...post(), titulo: "outro" }); assert.equal((await pedidos()).length, 1);
// a tela pede: entram os que ainda esperavam, menos o que a equipe já está montando à mão
await q("insert into auth.users(id,email) values('11111111-1111-1111-1111-111111111111','a@b.c')"); await q("update profiles set papel='admin'");
await foto("minha", { postId: "g" }); await por("g", post());
await assert.rejects(q("select pedir_fotos('c1')"), /sem_permissao/);
await q("select set_config('t.uid','11111111-1111-1111-1111-111111111111',false)");
assert.equal(await um("select pedir_fotos('c1')"), 1); p = await pedidos(); assert.deepEqual([...p[0].entrada.posts].sort(), ["a", "b", "c"]);
assert.equal(await um("select pedir_fotos('c1')"), 0); assert.equal(await um("select pedir_fotos('c2','a')"), 0);
// o Mac
const pegar = async () => { for (;;) { const x = await um("select especialista_pegar('k',array['designer'])"); if (!x || x.tipo === "escolher_fotos") return x; } };
const d = await pegar(); assert.equal(d.tipo, "escolher_fotos");
await assert.rejects(q("select especialista_fotos('errada',$1)", [d.id]));
let v = await um("select especialista_fotos('k',$1)", [d.id]); assert.deepEqual(v.fotos.map((f) => f.id), ["f333", "f22", "f1"]); assert.equal(v.posts.length, 3); assert.equal(v.fotos[0].arquivo, "f333.jpg");
assert.equal(await um("select especialista_fotos_vistas('k',$1,$2)", [d.id, JSON.stringify([{ id: "f1", desc: "equipe na mesa", qualidade: "boa" }, { id: "f22", desc: "x".repeat(900), qualidade: "ótima" }, { id: "alheia", desc: "não" }, { id: "f333", desc: " " }])]), 2);
v = await um("select especialista_fotos('k',$1)", [d.id]); assert.equal(v.fotos[2].olhar.desc, "equipe na mesa"); assert.equal(v.fotos[1].olhar.desc.length, 400); assert.equal(v.fotos[1].olhar.qualidade, "regular");
assert.equal((await q("select data from arquivos where id='f1'"))[0].data.nome, "f1");
await por("c", post({ formato: "Estático", canal: "Stories", material: { fotos: [{ id: "daequipe.jpg" }], em: "x" } })); const antes = (await artes()).length;
const r = await um("select especialista_entregar_fotos('k',$1,$2)", [d.id, JSON.stringify([{ post: "a", fotos: ["f22", "f1", "f22", "alheia", "logo"], motivo: "porque sim" }, { post: "b", fotos: [], falta: "Falta a recepção" }, { post: "c", fotos: ["f1"] }, { post: "r", fotos: ["f1"] }])]);
assert.deepEqual(r, { com_fotos: 1, sem_fotos: 1 });
let a = await dado("a"); assert.deepEqual(a.material.fotos.map((f) => [f.id, f.banco]), [["f22.jpg", true], ["f1.jpg", true]]); assert.equal(a.material.agente, "porque sim");
assert.equal((await dado("b")).escolha.falta, "Falta a recepção"); assert.equal((await dado("c")).material.fotos[0].id, "daequipe.jpg"); assert.equal((await dado("r")).material, undefined);
// foto escolhida pede a arte sozinha, com as fotos; quem ficou sem foto não pede arte
const nova = (await artes()).slice(antes); assert.equal(nova.length, 1); assert.equal(nova[0].entrada.post_id, "a"); assert.equal(nova[0].entrada.material.fotos.length, 2);
await assert.rejects(q("select especialista_entregar_fotos('k',$1,'[]')", [d.id]), /nao esta em producao/);
assert.equal((await q("select status,resultado from demandas where id=$1", [d.id]))[0].status, "entregue");
// sem foto que combine: mexer no post não repete o pedido; fotos novas (ou o botão) repetem
const n = (await pedidos()).length; await por("b", { ...(await dado("b")), titulo: "mexi" }); assert.equal((await pedidos()).length, n);
assert.equal(await um("select pedir_fotos('c1')"), 1); p = await pedidos(); assert.deepEqual(p.at(-1).entrada.posts, ["b"]); assert.equal(p.at(-1).titulo, "Escolher as fotos de 1 post");
const dd = await pegar();
v = await um("select especialista_fotos('k',$1)", [dd.id]); assert.equal(v.fotos.find((f) => f.id === "f1").usos, 1); assert.equal(v.fotos.find((f) => f.id === "f333").usos, 0);
await q("select especialista_entregar_fotos('k',$1,$2)", [dd.id, JSON.stringify([{ post: "b", fotos: ["f333"] }])]); const b = await dado("b"); assert.equal(b.escolha, undefined); assert.equal(b.material.fotos.length, 1);
await q("set role anon"); for (const s of ["_banco_de_fotos('c1')", "_pedir_fotos('c1',array['a'],true)", "pedir_fotos('c1')"]) await assert.rejects(q(`select ${s}`), /permission denied/);
console.log("Fotos do banco (dados): tudo certo"); process.exit(0);
