// Editar/apagar no Facebook e leitura dos posts da página, com a Meta e o banco simulados. Nada toca a produção.
// Uso: node teste-facebook.mjs <raiz do repositório> <pasta com esbuild>   (base-banco.mjs ao lado; ver o cabeçalho dele)
import fs from "fs"; import assert from "assert"; import { createRequire } from "module";
const raiz=process.argv[2], esbuild=createRequire(process.argv[3]+"/package.json")("esbuild"); process.argv[2]=raiz+"/supabase/migrations";
const { db: pg, q }=await import("./base-banco.mjs"); const real=globalThis.fetch;
const carrega=(f,extra="")=>{ let h; globalThis.Deno={env:{get:k=>({SUPABASE_URL:"https://x",SUPABASE_ANON_KEY:"anon",SUPABASE_SERVICE_ROLE_KEY:"srv"})[k]},serve:x=>{h=x}};
  const s=fs.readFileSync(`${raiz}/supabase/functions/${f}/index.ts`,"utf8").replace(/import \{ createClient \}.*\n/,"const createClient=globalThis.__cc;\n")+extra; new Function(esbuild.transformSync(s,{loader:"ts",target:"es2022"}).code)(); return h; };
// Banco de verdade (PGlite) por trás do cliente falso
const A="a0000000-0000-0000-0000-000000000001",D="d0000000-0000-0000-0000-000000000002",V="b0000000-0000-0000-0000-000000000003";
const fora=async()=>{await pg.exec("reset role");await q("select set_config('t.uid','',false)")};
const como=async u=>{await fora();await q("select set_config('t.uid',$1,false)",[u]);await pg.exec("set role authenticated")};
globalThis.__cc=(_u,_k,o)=>{ const u=o?.global?.headers?.Authorization?.slice(7);
  return { rpc:async(n,a)=>{ if(u) await como(u); else await fora(); const ks=Object.keys(a); try{ const r=await q(`select public.${n}(${ks.map((k,i)=>`${k}=>$${i+1}`)}) r`,ks.map(k=>a[k])); return{data:r[0].r} }catch(e){return{error:{message:e.message}}} finally{await fora()} },
    from:t=>({select:c=>({eq:(k,v)=>({maybeSingle:async()=>({data:(await q(`select ${c} from ${t} where ${k}=$1`,[v]))[0]??null})})})}) } };
for (const [u,m] of [[A,"a"],[D,"d"],[V,"v"]]) await q("insert into auth.users(id,email) values($1,$2)",[u,m]);
await q("update profiles set papel='equipe',permissoes='{\"clientes\":\"ver\"}' where id=$1",[V]);
await como(A); await q("select demo_liberar($1)",[D]); await fora();
await q("insert into clientes(id,data) values('real','{\"nome\":\"R\"}')");
const novo=async(cli,rede,formato="imagem",status="publicado")=>{ const pid="p"+Math.random().toString(36).slice(2); await q("insert into posts(id,data) values($1,$2)",[pid,JSON.stringify({clienteId:cli,publicacao:"Programação automática"})]);
  const [c]=await q("insert into meta_conexoes(cliente_id,rede,via,conta_id,nome,status) values($1,$2,'facebook',$3,'N','ativa') on conflict do nothing returning id",[cli,rede,cli+rede+pid]); await q("insert into meta_tokens(conexao_id,token) values($1,'TK')",[c.id]);
  const [e]=await q("insert into meta_envios(grupo,cliente_id,post_id,conexao_id,rede,formato,legenda,midias,assinatura,status,midia_id,link) values(gen_random_uuid(),$1,$2,$3,$4,$5,'antes','[]','x',$6,$7,'L') returning id",[cli,pid,c.id,rede,formato,status,"M"+pid]);
  await q("insert into meta_publicacoes(conexao_id,cliente_id,rede,midia_id,legenda) values($1,$2,$3,$4,'antes')",[c.id,cli,rede,"M"+pid]); return {id:e.id,pid}; };
let ch=[],resp=()=>({success:true}); globalThis.fetch=async(u,i={})=>{ ch.push({u:String(u),m:i.method??"GET",b:new URLSearchParams(i.body??"")}); const r=resp(ch.at(-1)); if(r==="rede") throw new TypeError("x"); return {ok:!r.error,status:r.error?400:200,json:async()=>r}; };
const h=carrega("meta-post"); const pede=async(u,b)=>{ch=[];const r=await h(new Request("http://x",{method:"POST",headers:u?{Authorization:"Bearer "+u}:{},body:JSON.stringify(b)}));return{s:r.status,...await r.json()}};
const env=async id=>(await q("select * from meta_envios where id=$1",[id]))[0];
// Quem não pode: sem sessão, equipe só leitura, demonstração em cliente real. A Meta nem é chamada.
let r1=await novo("real","facebook"); for (const u of [null,V,D]) for (const acao of ["editar","apagar"]) { const r=await pede(u,{envio:r1.id,acao,texto:"x"}); assert([401,403].includes(r.s),JSON.stringify(r)); assert.equal(ch.length,0); }
assert.equal((await env(r1.id)).legenda,"antes");
for (const b of [{envio:r1.id,acao:"outra"},{envio:r1.id,acao:"editar",texto:"  "}]) assert.equal((await pede(A,b)).s,400);
// Editar: muda só a legenda no Facebook e guarda quem mudou
assert.equal((await pede(A,{envio:r1.id,acao:"editar",texto:" Novo & bom "})).ok,true); assert.equal(ch[0].m,"POST"); assert(ch[0].u.endsWith("/M"+r1.pid)); assert.equal(ch[0].b.get("message"),"Novo & bom");
let e=await env(r1.id); assert.equal(e.legenda,"Novo & bom"); assert.equal(e.editado_por,A); assert.equal(e.status,"publicado"); assert.equal((await q("select legenda from meta_publicacoes where midia_id=$1",["M"+r1.pid]))[0].legenda,"Novo & bom");
const rl=await novo("real","facebook","reels"); await pede(A,{envio:rl.id,acao:"editar",texto:"R"}); assert.equal(ch[0].b.get("description"),"R");
// Recusa ou silêncio da Meta: nada muda aqui
for (const x of [{error:{message:"nope"}},"rede",{success:false}]) { resp=()=>x; assert.equal((await pede(A,{envio:r1.id,acao:"apagar"})).s,502); assert.equal((await env(r1.id)).status,"publicado"); } resp=()=>({success:true});
// Apagar: some dos números, libera o post para sair de novo
assert.equal((await pede(A,{envio:r1.id,acao:"apagar"})).ok,true); assert.equal(ch[0].m,"DELETE"); e=await env(r1.id); assert.equal(e.status,"cancelado"); assert.equal(e.apagado_por,A); assert.equal(e.link,null);
assert.equal((await q("select count(*)::int n from meta_publicacoes where midia_id=$1",["M"+r1.pid]))[0].n,0); assert.equal((await q("select data->>'publicacao' p from posts where id=$1",[r1.pid]))[0].p,"Não programado");
assert.equal((await pede(A,{envio:r1.id,acao:"apagar"})).s,403); assert.equal(ch.length,0);
// Instagram e post que ainda não saiu: não
for (const x of [await novo("real","instagram"),await novo("real","facebook","imagem","agendado")]) { assert.equal((await pede(A,{envio:x.id,acao:"apagar"})).s,403); assert.equal(ch.length,0); }
// Demonstração: pode no cliente fictício
const f=await novo("demo-meta","facebook"); assert.equal((await pede(D,{envio:f.id,acao:"editar",texto:"Hi"})).ok,true); assert.equal((await pede(D,{envio:f.id,acao:"apagar"})).ok,true);
for (const u of [A,D]) { await como(u); await assert.rejects(q("select _publicacao_mexida($1,'x',$2)",[r1.id,A]),/permission denied/); } await fora();
// Leitura dos posts da página: sem a permissão de comentários, lê o resto
globalThis.__cc=()=>({}); globalThis.__pf=null; carrega("meta-metricas","\nglobalThis.__pf=publicacoesFacebook;");
const post={id:"1",created_time:new Date().toISOString(),message:"m"}; const nega=re=>c=>re.test(decodeURIComponent(c.u))?{error:{code:10,message:"(#10)"}}:{data:[{...post,...(/reactions/.test(c.u)?{reactions:{summary:{total_count:3}}}:{})}]};
const le=async f=>{ch=[];resp=f;return globalThis.__pf({id:"c",cliente_id:"r",conta_id:"9"},"T")};
let l=await le(nega(/comments/)); assert.equal(l.length,1); assert.equal(l[0].curtidas,3); assert.equal(l[0].comentarios,null); assert.equal(ch.length,2);
l=await le(nega(/comments|reactions/)); assert.equal(l[0].legenda,"m"); assert.equal(ch.length,3); l=await le(nega(/nunca/)); assert.equal(ch.length,1);
await assert.rejects(le(()=>({error:{code:190,message:"exp"}})),/exp/); assert.equal(ch.length,1); await assert.rejects(le(()=>({error:{code:10,message:"(#10)"}})),/#10/);
globalThis.fetch=real; console.log("Facebook (editar, apagar e ler): tudo certo");
