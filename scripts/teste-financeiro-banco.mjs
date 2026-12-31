// Financeiro no banco: quem vê, quem lança, valores fora da ficha do cliente e do CRM, contrato que vem da oportunidade ganha.
// Rode numa pasta com pglite e base-banco.mjs:  node teste-financeiro-banco.mjs <pasta das migrações>
// Um cliente e uma oportunidade "antigos" entram antes da última migração, para conferir a passagem dos valores.
import fs from "fs"; import os from "os"; import path from "path"; import assert from "assert";
const dir = process.argv[2], tmp = fs.mkdtempSync(path.join(os.tmpdir(), "mig-")); const FIN = "20261231210000_v2_financeiro.sql";
for (const f of fs.readdirSync(dir)) if (f < FIN) fs.copyFileSync(path.join(dir, f), path.join(tmp, f));
process.argv[2] = tmp; const { db, q } = await import("./base-banco.mjs");
const U = { adm: "00000000-0000-0000-0000-0000000000a1", eq: "00000000-0000-0000-0000-0000000000b2", luz: "00000000-0000-0000-0000-0000000000c3", crm: "00000000-0000-0000-0000-0000000000d4", pen: "00000000-0000-0000-0000-0000000000e5" };
for (const [n, id] of Object.entries(U)) await q("insert into auth.users(id,email) values ($1,$2)", [id, n + "@x.test"]);
await db.exec("alter table public.profiles disable trigger user");
for (const [n, id] of Object.entries(U)) await q("insert into public.profiles(id,email,papel,permissoes) values ($1,$2,$3,$4) on conflict (id) do update set papel=$3, permissoes=$4", [id, n + "@x.test", n === "adm" ? "admin" : n === "pen" ? "pendente" : "equipe", n === "crm" ? { crm: "editar" } : null]);
await db.exec("alter table public.profiles enable trigger user");
await db.exec(`insert into public.clientes(id,data) values ('c1','{"nome":"Antigo","meta":{"mensalidade":500,"metaLeadsMes":3}}'),('c2','{"nome":"Legado","mrr":70,"contratos":[]}'),('c3','{"nome":"Sem valor","meta":{"mensalidade":0}}'),('c4','{"nome":"Parado","status":"Encerrado"}');
insert into public.oportunidades(id,data) values ('o1','{"nome":"Velha","estagio":"lead","valor":90,"contratos":[{"valor":1}]}');
insert into public.automacoes(nome,descricao,gatilho,passos,ativo) select 'Cobrança mensal','x','{"tipo":"agenda"}','[]',false where not exists (select 1 from public.automacoes where nome='Cobrança mensal');`);
await db.exec(fs.readFileSync(path.join(dir, FIN), "utf8"));
const um = async (s, p) => (await q(s, p))[0];
// desde quando o cliente não está ativo: quem já estava parado, sair, voltar, lixeira, e ninguém escreve por cima
const fora = async (id) => (await um("select data->'foraDe' f from clientes where id=$1", [id])).f, dia = (await um("select to_char(now() at time zone 'America/Sao_Paulo','YYYY-MM-DD') d")).d, muda = (id, j) => q("update clientes set data = data || $2::jsonb where id=$1", [id, JSON.stringify(j)]);
assert.deepEqual(await fora("c4"), [{ de: null, ate: null }]); assert.equal(await fora("c3"), null);
await muda("c3", { status: "Pausado" }); await muda("c3", { status: "Encerrado", foraDe: [] }); assert.deepEqual(await fora("c3"), [{ de: dia, ate: null }]);
await muda("c3", { status: "Ativo" }); assert.deepEqual(await fora("c3"), [{ de: dia, ate: dia }]); await muda("c3", { excluido: true }); assert.equal((await fora("c3")).length, 2); await muda("c3", { excluido: false }); await q("update clientes set data = data - 'foraDe' where id='c3'"); assert.equal((await fora("c3")).length, 2);
await q("insert into clientes(id,data) values ('c5','{\"nome\":\"Novo\",\"status\":\"Pausado\"}')"); assert.deepEqual(await fora("c5"), [{ de: null, ate: null }]); await q("delete from clientes where id in ('c4','c5')");
// passagem dos valores antigos
let c = await um("select data from clientes where id='c1'"); assert.deepEqual(c.data.meta, { metaLeadsMes: 3 });
assert.deepEqual((await q("select cliente_id c, (data->>'valor')::int v, (data->>'conferir')::bool k from fin_contratos order by 1")), [{ c: "c1", v: 500, k: true }, { c: "c2", v: 70, k: true }]);
assert.equal(Object.keys((await um("select data from clientes where id='c2'")).data).join(), "nome");
assert.deepEqual((await um("select data from oportunidades where id='o1'")).data, { nome: "Velha", estagio: "lead" }); assert.equal((await um("select data from fin_crm where id='o1'")).data.valor, 90);
const como = async (quem, f) => { await db.exec(`begin; set local role authenticated; select set_config('t.uid','${U[quem]}',true)`); try { const r = await f(); await db.exec("commit"); return r; } catch (e) { await db.exec("rollback"); throw e; } };
const nega = async (quem, s, p) => assert.rejects(como(quem, () => q(s, p)), /row-level|permission|sem_permissao/);
const TAB = ["fin_contratos", "fin_despesas", "fin_equipe", "fin_baixas", "fin_crm", "fin_config"];
const ve = async (quem) => (await Promise.resolve(como(quem, async () => { const r = []; for (const t of TAB) r.push((await q(`select count(*)::int n from ${t}`))[0].n); return r; }))).reduce((a, b) => a + b, 0);
const acesso = (quem) => como(quem, async () => (await um("select fin_acesso() a")).a);
// padrão: só o administrador
await como("adm", () => q(`insert into fin_despesas(id,data) values ('d1','{"nome":"x","valor":10}')`));
for (const p of ["eq", "luz", "crm", "pen"]) { assert.equal(await ve(p), 0, p); assert.equal(await acesso(p), "nao"); await nega(p, "insert into fin_despesas(id,data) values ('z','{}')"); await nega(p, `insert into fin_config(id,data) values ('geral','{"quemVe":"equipe"}')`); }
assert.equal(await acesso("adm"), "lancar"); assert.ok(await ve("adm") >= 4);
await db.exec("begin; set local role anon"); await assert.rejects(q("select * from fin_despesas"), /permission/); await db.exec("rollback");
// escolhidos: uma só olha, outra lança
await como("adm", () => q("insert into fin_config(id,data) values ('geral',$1)", [{ quemVe: "escolhidos", pessoas: { [U.eq]: "ver", [U.luz]: "lancar", [U.pen]: "lancar" } }]));
assert.deepEqual([await acesso("eq"), await acesso("luz"), await acesso("crm"), await acesso("pen")], ["ver", "lancar", "nao", "nao"]);
assert.ok(await ve("eq") > 0); await nega("eq", "insert into fin_baixas(id,data) values ('b','{}')"); await como("luz", () => q("insert into fin_baixas(id,data) values ('b','{}')"));
await assert.rejects(como("eq", () => q("select merge_doc('fin_despesas','d1','{\"valor\":1}')")), /nao encontrado/); await como("luz", () => q("select merge_doc('fin_despesas','d1','{\"valor\":11}')"));
await assert.rejects(como("luz", () => q("select merge_doc('fin_config','geral','{\"quemVe\":\"equipe\"}')")), /nao encontrado/);
// toda a equipe olha, só ele lança
await como("adm", () => q("select merge_doc('fin_config','geral','{\"quemVe\":\"equipe\"}')")); assert.deepEqual([await acesso("eq"), await acesso("luz"), await acesso("pen")], ["ver", "ver", "nao"]); await nega("luz", "insert into fin_baixas(id,data) values ('b2','{}')");
await como("adm", () => q("select merge_doc('fin_config','geral','{\"quemVe\":\"eu\"}')")); assert.equal(await acesso("luz"), "nao");
// a ficha do cliente não volta a guardar valor
await como("eq", () => q("select merge_doc('clientes','c1','{\"meta\":{\"mensalidade\":9,\"metaLeadsMes\":4}}')")); assert.deepEqual((await um("select data->'meta' m from clientes where id='c1'")).m, { metaLeadsMes: 4 });
// CRM: o administrador muda o valor; quem só tem CRM edita o resto e não altera nem lê valores
await como("adm", () => q("select merge_doc('oportunidades','o1',$1)", [{ valor: 1200, contratos: [
  { titulo: "Gestão", status: "Ativo", tipo: "recorrente", valor: 800, repeticoes: 12, periodicidade: "Mensal", pagamento: "PIX", primeiraCobranca: "2027-01-31" },
  { titulo: "Kit", status: "Ativo", tipo: "pontual", valor: "300", repeticoes: 1, periodicidade: "Única", inicio: "2027-02-01" }, { status: "Pendente", valor: 5, tipo: "pontual" }, { status: "Ativo", tipo: "recorrente", valor: "" }] }]));
await como("crm", () => q("select merge_doc('oportunidades','o1','{\"valor\":1,\"notas\":\"oi\",\"estagio\":\"ganho\"}')"));
assert.equal((await um("select data from fin_crm where id='o1'")).data.valor, 1200); assert.deepEqual((await um("select data from oportunidades where id='o1'")).data, { nome: "Velha", estagio: "ganho", notas: "oi" });
assert.equal((await como("crm", () => q("select * from fin_crm"))).length, 0);
// ganhou: os contratos entram uma vez só, com o término certo
for (let i = 0; i < 2; i++) assert.equal((await como("crm", () => um("select fin_contratos_do_crm('o1','c3') n"))).n, 2);
const k = (await q("select data from fin_contratos where cliente_id='c3' order by id")).map((r) => r.data);
assert.equal(k.length, 2); assert.deepEqual([k[0].cada, k[0].dia, k[0].fim, k[0].valor], [1, 31, "2027-12-31", 800]); assert.deepEqual([k[1].cada, k[1].inicio, k[1].fim], [0, "2027-02-01", undefined]);
await nega("pen", "select fin_contratos_do_crm('o1','c3')");
await como("crm", () => q("delete from oportunidades where id='o1'")); assert.equal((await q("select * from fin_crm where id='o1'")).length, 0);
// contrato assinado: só quem vê o Financeiro
await como("adm", () => q("insert into storage.objects(bucket_id,name) values ('financeiro','a.pdf')")); assert.equal((await como("eq", () => q("select * from storage.objects where bucket_id='financeiro'"))).length, 0); await nega("eq", "insert into storage.objects(bucket_id,name) values ('financeiro','b.pdf')");
// o pedido automático de cobrança não leva valores
const e = (await um("select _entrada_automatica('preparar_cobranca', null) e")).e; assert.deepEqual(e.clientes, []); assert.ok(e.aviso); assert.ok((await um("select _entrada_automatica('planejar_semana', null) e")).e.tarefas_abertas);
console.log("ok: financeiro no banco"); process.exit(0);
