// Isolamento do acesso de demonstração, com todas as migrações num banco local (PGlite). Nada toca a produção.
// Uso: node teste-demonstracao.mjs <pasta das migrações>   (precisa de base.mjs ao lado; ver o cabeçalho dele)
import assert from "assert"; import { db, q } from "./base-banco.mjs";
const A="a0000000-0000-0000-0000-000000000001",D="d0000000-0000-0000-0000-000000000002",E="e0000000-0000-0000-0000-000000000003",P="b0000000-0000-0000-0000-000000000004";
const fora=async()=>{await db.exec("reset role"); await q("select set_config('t.uid','',false)")};
const como=async(u)=>{await db.exec("reset role"); await q("select set_config('t.uid',$1,false)",[u]); await db.exec("set role authenticated")};
const falha=async(f,re=/./)=>{let e;try{await f()}catch(x){e=x} assert(e&&re.test(e.message),`esperava ${re}, veio ${e?.message}`)};
for (const [u,m] of [[A,"a"],[D,"d"],[E,"e"],[P,"p"]]) await q("insert into auth.users(id,email) values($1,$2)",[u,m+"@x"]);
await q("update profiles set papel='equipe',permissoes='{\"clientes\":\"ver\"}' where id=$1",[E]);
// Dados de um cliente real em TODAS as tabelas que aceitarem
const real={clienteId:"real",titulo:"SEGREDO",nome:"SEGREDO",publicacao:"Não programado",etapas:Object.fromEntries(["tema","roteiro","direcao","midia","legenda"].map(k=>[k,{status:"Aprovado",texto:"SEGREDO",itens:[{id:"r.jpg"}]}]))};
await q("insert into clientes(id,data) values('real',$1)",[JSON.stringify(real)]);
const docs=(await q("select table_name t from information_schema.columns where table_schema='public' and column_name='data' and data_type='jsonb'")).map(r=>r.t).filter(t=>!["clientes","post_conversa"].includes(t));
for (const t of docs) await q(`insert into ${t}(id,data) values('real1',$1)`,[JSON.stringify(real)]);
await q("insert into post_conversa(id,post_id,data) values('real1','real1','{\"texto\":\"SEGREDO\"}')");
await q("insert into portal_acessos(cliente_id,ativo) values('real',true),('demo-meta',true) on conflict do nothing");
const cx=async(c,r)=>(await q("insert into meta_conexoes(cliente_id,rede,via,conta_id,nome,usuario,status) values($1,$2,'facebook',$3,'N','u','ativa') returning id",[c,r,c+r]))[0].id;
const cr=await cx("real","instagram"), cd=await cx("demo-meta","instagram"), cf=await cx("demo-meta","facebook");
await q("insert into meta_tokens(conexao_id,token) values($1,'SEGREDO'),($2,'SEGREDO')",[cr,cd]);
await q("insert into meta_historico(cliente_id,evento) values('real','conectado')"); await q("insert into meta_metricas_diarias(conexao_id,cliente_id,rede,dia) values($1,'real','instagram',current_date)",[cr]);
await q("insert into meta_publicacoes(conexao_id,cliente_id,rede,midia_id) values($1,'real','instagram','1')",[cr]);
await q("insert into marca_memoria(cliente_id,texto) values('real','SEGREDO')").catch(()=>{});
const [dem]=await q("insert into demandas(agente_id,cliente_id,tipo,titulo) select id,'real','x','SEGREDO' from agentes limit 1 returning id");
const [apr]=await q("insert into aprovacoes(cliente_id,tipo,titulo) values('real','x','SEGREDO') returning id").catch(()=>[]);
await q("insert into storage.objects(bucket_id,name) values('midias','r.jpg')");
// Antes de liberar: pendente não vê nada, e só o admin libera
await como(D); assert.equal((await q("select * from clientes")).length,0); await falha(()=>q("select demo_liberar($1)",[D]),/sem_permissao/);
await como(E); await falha(()=>q("select demo_liberar($1)",[D]),/sem_permissao/);
await falha(()=>q("update profiles set permissoes=null where id=$1",[E]),/sem_permissao/); await q("update profiles set nome='Novo' where id=$1",[E]);
await como(A); await q("select demo_liberar($1)",[D]); await falha(()=>q("select demo_liberar($1)",[E]),/não está esperando/);
await falha(()=>q("update profiles set papel='equipe' where id=$1",[D]),/não pode virar equipe/);
// 1. Leitura: em nenhuma tabela aparece algo que não seja do cliente fictício ou do próprio perfil
await fora(); const antes=JSON.stringify(await foto());
await como(D); const tabelas=(await q("select c.relname t from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='public' and c.relkind='r'")).map(r=>r.t); let abertas=[];
for (const t of tabelas) { let r=[]; try { r=await q(`select * from public.${t}`) } catch(e) { assert(/permission denied/.test(e.message),t+": "+e.message); }
  if (r.length) abertas.push(t); assert(!JSON.stringify(r).includes("SEGREDO"),"vazou "+t);
  for (const x of r) assert(t==="profiles"?x.id===D:(x.cliente_id??x.id)==="demo-meta",`linha de outro em ${t}: ${JSON.stringify(x)}`); }
assert.deepEqual(abertas.sort(),["clientes","meta_conexoes","profiles"]);
assert.equal((await q("select * from storage.objects")).length,0);
// 2. Escrita direta: nada, em nenhuma tabela (inclusive as do próprio cliente fictício)
for (const t of tabelas) { const col=(await q("select attname c from pg_attribute where attrelid=('public.'||$1)::regclass and attnum>0 and attgenerated='' and not attisdropped order by (attname='data') desc, attnum desc limit 1",[t]))[0].c;
  const n=async(s)=>{try{return (await db.query(s)).affectedRows??0}catch{return 0}};
  if (t!=="profiles") assert.equal(await n(`update public.${t} set ${col}=${col}`),0,"alterou "+t);
  assert.equal(await n(`delete from public.${t}`),0,"apagou "+t); }
for (const t of docs) await falha(()=>q(`insert into ${t}(id,data) values('x','{"clienteId":"demo-meta"}')`),/row-level security|permission denied/);
await falha(()=>q("insert into storage.objects(bucket_id,name) values('midias','x')"),/row-level security/);
for (const s of ["papel='admin'","papel='equipe'","permissoes='{}'","suspenso=true"]) await falha(()=>q(`update profiles set ${s} where id=$1`,[D]),/sem_permissao|row-level|virar equipe/);
// 3. Funções com alvo real: todas negam
const chama=[["select automacao_executar(gen_random_uuid(),'real')"],["select automacoes_evento('oportunidade_criada','real')"],["select gerar_chave_especialista('x')"],["select meta_iniciar('real','facebook')"],["select meta_desconectar($1)",[cr]],
 ["select publicacao_pedir('real1',$1,'[]')",[[cr]]],["select publicacao_cancelar(gen_random_uuid())"],["select publicacao_repetir(gen_random_uuid())"],["select merge_doc('posts','real1','{}')"],["select merge_doc('clientes','real','{}')"],["select merge_doc('clientes','demo-meta','{}')"],
 ["select demo_salvar_post('real1','t','l','demo-cafe-1.jpg')"],["select demo_salvar_post(null,'t','l','r.jpg')"],["select demo_publicar('real1',$1)",[[cd]]],["select demo_liberar($1)",[P]],
 ["select especialista_pegar('x',array['qa'])"],["select diretor_contexto('x',gen_random_uuid())"]];
for (const [s,p] of chama) await falha(()=>q(s,p));
assert.deepEqual((await q("select meta_resumo('real',30) r"))[0].r,[]);
assert.equal((await q("select is_team() a,is_admin() b,acesso('clientes') c,acesso_completo() d"))[0].a,false);
// Outro pedido de conexão, aberto para o cliente real, não abre nem confirma
await fora(); const [er]=await q("insert into meta_oauth_estados(cliente_id,via,retorno,status,contas,expira_em) values('real','facebook','/','autorizado','[]',now()+interval '1 hour') returning id");
await como(D); assert.equal((await q("select meta_candidatas($1) r",[er.id]))[0].r,null); await falha(()=>q("select meta_confirmar($1,array['1'])",[er.id]),/sem_permissao/);
await fora(); await q("delete from meta_oauth_estados"); assert.equal(JSON.stringify(await foto()),antes,"algo do cliente real mudou");
// 4. O que precisa funcionar
await como(D); await q("select meta_iniciar('demo-meta','facebook','/redes')");
const pid=(await q("select demo_salvar_post(null,'Café novo','Olá **mundo**','demo-cafe-1.jpg') r"))[0].r; await q("select demo_salvar_post($1,'Café','Texto final','demo-cafe-2.jpg')",[pid]);
await falha(()=>q("select demo_publicar($1,$2)",[pid,[cr]]),/conta conectada/); await falha(()=>q("select demo_publicar($1,$2)",[pid,[cd,cr]]),/conta conectada/);
await q("select demo_publicar($1,$2)",[pid,[cd,cf]]); await falha(()=>q("select demo_publicar($1,$2)",[pid,[cd]]),/já foi enviado/); await falha(()=>q("select demo_salvar_post($1,'a','b','demo-cafe-1.jpg')",[pid]),/já foi enviado/);
assert.equal((await q("select * from meta_envios")).length,2);
await fora(); assert.equal((await q("select count(*)::int n from demandas"))[0].n,1,"criou trabalho para o Mac"); assert.equal((await q("select _envios_pegar(5) x"))[0].x.length,2);
await como(D); await q("select meta_desconectar($1)",[cd]); await fora(); assert.equal((await q("select * from meta_tokens")).length,1);
// 5. Desliga: suspenso, vencido, cliente que deixou de ser fictício
const cego=async(m)=>{await como(D); assert.equal((await q("select * from clientes")).length,0,m); await falha(()=>q("select demo_salvar_post(null,'t','l','demo-cafe-1.jpg')"),/sem_permissao/); await falha(()=>q("select meta_iniciar('demo-meta','facebook')"),/sem_permissao/); await fora()};
await q("update profiles set suspenso=true where id=$1",[D]); await cego("suspenso"); await q("update profiles set suspenso=false where id=$1",[D]);
await q("update demo_acessos set expira_em=now()"); await cego("vencido"); await q("update demo_acessos set expira_em=now()+interval '1 day'");
await q("update demo_acessos set cliente_id='real'"); await cego("apontado para cliente real");
// Equipe e admin seguem como antes
await como(E); assert.equal((await q("select * from clientes")).length,2); await falha(()=>q("select meta_iniciar('real','facebook')"),/sem_permissao/); await como(A); await q("select meta_iniciar('real','facebook')");
console.log("Acesso de demonstração: tudo certo ("+tabelas.length+" tabelas conferidas)");
async function foto(){const o={};for(const t of (await q("select c.relname t from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='public' and c.relkind='r' order by 1")).map(r=>r.t)){if(t==="profiles"||t==="demo_acessos")continue;o[t]=await q(`select * from public.${t} order by 1`)}return o}
