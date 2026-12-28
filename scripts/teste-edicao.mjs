// Edição de Reels no banco: pedido, autorização de envio, entrega, ajuste e recusas, com todas as migrações aplicadas num banco local.
// Uso: copie com base-banco.mjs para uma pasta com `npm i @electric-sql/pglite` e rode: node teste-edicao.mjs <repo>/supabase/migrations
import { db as pg, q } from "./base-banco.mjs";
const um=async(s,a)=>Object.values((await q(s,a))[0]??{})[0];
const U="00000000-0000-0000-0000-000000000001";
await q("insert into auth.users(id,email) values($1,'a@b.c')",[U]); await q("insert into profiles(id,papel) values($1,'admin') on conflict (id) do update set papel='admin'",[U]);
await q("insert into agentes(id,nome,funcao) values('editor_video','Editor de vídeo','f'),('designer','Designer','f'),('diretor','Diretor','f') on conflict do nothing");
await q("update agentes set ativo=true");
await q("insert into clientes(id,data) values('c1','{\"nome\":\"C\"}')");
await q("insert into especialistas_chaves(nome,chave_hash) values('Mac',encode(extensions.digest('k','sha256'),'hex'))");
let bons=0,ruins=0; const ok=(c,t)=>{c?bons++:(ruins++,console.log("FALHOU",t))}; const recusa=async(s,a,re)=>{try{await q(s,a);ok(false,"devia recusar "+re)}catch(e){ok(re.test(e.message),e.message)}};
const post=(x={},et={})=>({clienteId:"c1",titulo:"T",formato:"Reels",canal:"Feed",status:"Rascunho",etapas:{tema:{texto:"t",status:"Aprovado"},roteiro:{texto:"r",status:"Aprovado"},direcao:{texto:"d\nLegenda na tela: pequena",status:"Aprovado"},legenda:{texto:"l",status:"Aprovado"},midia:{itens:[],status:"Rascunho"},...et},...x});
await q("insert into posts values('p1',$1)",[post()]);
const E="select editar_reels('p1')";
await recusa(E,[],/sem_permissao/); await pg.exec("set t.uid='00000000-0000-0000-0000-000000000001'");
await recusa(E,[],/envie as gravações/);
await q("insert into arquivos values('a1',$1),('a2',$2),('a3',$3)",[{clienteId:"c1",postId:"p1",videoId:"b".repeat(40)+".mov",nome:"1.mov",em:"2"},{clienteId:"c1",postId:"p1",assetId:"x.mp4",tipo:"video/mp4",nome:"2.mp4",em:"1"},{clienteId:"c1",postId:"p1",assetId:"f.png",tipo:"image/png",nome:"f",em:"0"}]);
await recusa("select editar_reels('p1','muda')",[],/ainda não há/);
const id=await um(E); let d=(await q("select * from demandas where id=$1",[id]))[0];
ok(d.entrada.videos.length===2&&d.entrada.videos[0].onde==="midias"&&d.entrada.videos[1].onde==="r2","videos"); ok(d.entrada.post.direcao.includes("pequena"),"direcao");
await recusa(E,[],/já está sendo/);
ok(await um("select especialista_seguir('k',$1)",[id])===false,"seguir fora"); await recusa("select especialista_autorizar_envio('k',$1)",[id],/nao autorizado/);
await q("update demandas set status='em_producao',tentativas=1,pego_em=now() where id=$1",[id]);
ok(await um("select especialista_seguir('k',$1)",[id])===true,"seguir"); await recusa("select especialista_seguir('z',$1)",[id],/chave invalida/);
const tk=await um("select especialista_autorizar_envio('k',$1)",[id]); ok(await um("select envio_de_video_ok($1)",[tk]),"token"); ok(!(await um("select envio_de_video_ok('x')")),"token ruim");
const v=(c)=>({id:c.repeat(40)+".mp4",nome:"T.mp4",tamanho:10});
const ent=(i,c)=>um("select especialista_entregar_reels('k',$1,$2,$3)",[i,v(c),{resumo:"r",decisoes:{legenda:"pequena"}}]);
await recusa("select especialista_entregar_reels('k',$1,$2,'{}')",[id,{id:"../x"}],/video invalido/);
ok(await ent(id,"1")==="ok","entrega"); let p=await um("select data from posts where id='p1'");
ok(p.etapas.midia.itens[0].id==="r2-"+"1".repeat(40)+".mp4"&&p.etapas.midia.status==="Em aprovação"&&p.status==="Rascunho"&&p.etapas.roteiro.texto==="r","post"); ok(!(await um("select envio_de_video_ok($1)",[tk])),"token morre");
ok(+(await um("select count(*) from demandas where tipo='criar_capa'"))===1,"capa pedida"); ok((await um("select data from arquivos where id like 'video-%'")).postId===null,"arquivo");
// ajuste
await q(`update posts set data=jsonb_set(data,'{etapas,midia}',data->'etapas'->'midia'||'{"status":"Ajuste","capa":{"id":"c","video":"x"},"capaId":"c"}')`);
const id2=await um("select editar_reels('p1','legenda maior')"); d=(await q("select * from demandas where id=$1",[id2]))[0]; ok(d.entrada.ajuste_pedido==="legenda maior"&&d.entrada.decisoes_anteriores.legenda==="pequena"&&d.entrada.videos.length===2,"ajuste");
await q("update demandas set status='em_producao',tentativas=1 where id=$1",[id2]); ok(await ent(id2,"2")==="ok","entrega2"); p=await um("select data from posts where id='p1'");
ok(p.etapas.midia.itens.length===1&&p.etapas.midia.itens[0].id.includes("2222")&&!p.etapas.midia.capa&&!p.etapas.midia.capaId,"troca"); ok(+(await um("select count(*) from demandas where tipo='criar_capa' and status='na_fila'"))===1,"capa nova, velha cancelada");
// escolhas: guardadas no pedido, mantidas no ajuste, com imagens, referência, música e vídeo aprovado
ok(JSON.stringify(d.entrada.opcoes)==="{}"&&d.entrada.imagens.length===1&&d.entrada.imagens[0].id==="f.png","imagens do post");
const P=(o,x={})=>["select editar_reels('p1',$1,$2,$3)",[x.a??null,o,!!x.c]];
for (const [o,re] of [[[1],/escolhas inválidas/],[{x:"a".repeat(30000)},/escolhas inválidas/],[{modelo:"referencia"},/vídeo de referência/],[{modelo:"referencia",referencia:"a3"},/vídeo de referência/],[{musica:"arquivo",musica_arquivo:"a2"},/arquivo da música/],[{modelo:"aprovado",aprovado:"x"},/qual vídeo aprovado/]]) await recusa(...P(o),re);
await recusa(...P(null,{c:1}),/não há amostra/);
await q("insert into arquivos values('s1',$1),('s2',$2)",[{clienteId:"c1",assetId:"m.mp3",tipo:"audio/mpeg",nome:"m.mp3"},{clienteId:"c2",assetId:"n.mp3",tipo:"audio/mpeg",nome:"n"}]);
await recusa(...P({musica:"arquivo",musica_arquivo:"s2"}),/arquivo da música/);
const id4=await um(...P({modelo:"aprovado",aprovado:id2,musica:"arquivo",musica_arquivo:"s1",entrega:"amostra"})); d=(await q("select * from demandas where id=$1",[id4]))[0];
ok(d.entrada.opcoes.modelo==="aprovado"&&d.entrada.musica.id==="m.mp3"&&d.entrada.modelo_aprovado.legenda==="pequena"&&!d.entrada.decisoes_anteriores,"escolhas");
await q("update demandas set status='em_producao',tentativas=1 where id=$1",[id4]);
ok(await um("select especialista_entregar_reels('k',$1,$2,$3)",[id4,v("4"),{amostra:true,decisoes:{legenda:"grande"}}])==="ok","amostra"); p=await um("select data from posts where id='p1'"); ok(p.etapas.midia.itens[0].id.includes("2222"),"amostra fora da mídia");
const id5=await um(...P(null,{c:1})); d=(await q("select * from demandas where id=$1",[id5]))[0]; ok(d.entrada.continuar===true&&d.entrada.opcoes.modelo==="aprovado"&&d.entrada.musica.id==="m.mp3"&&d.entrada.decisoes_anteriores.legenda==="grande"&&!("ajuste_pedido" in d.entrada),"continuar");
await q("update demandas set status='em_producao',tentativas=1 where id=$1",[id5]);
await recusa("select especialista_entregar_reels('k',$1,$2,$3)",[id5,v("5"),{outras:[{video:{id:"r2-../x"}}]}],/video invalido/);
ok(await um("select especialista_entregar_reels('k',$1,$2,$3)",[id5,v("5"),{outras:[{video:{id:"r2-"+"6".repeat(40)+".mp4",nome:"T (abertura 2).mp4"}}]}])==="ok","outras"); ok((await um("select data from arquivos where id=$1",["video-"+"6".repeat(40)+".mp4"])).postId===null,"abertura em Arquivos");
await q(`update posts set data=jsonb_set(data,'{etapas,midia,itens,0,id}',to_jsonb('r2-${"6".repeat(40)}.mp4'::text)) where id='p1'`); 
// equipe pôs outro no meio
const id3=await um(E); await q("update demandas set status='em_producao',tentativas=1 where id=$1",[id3]); await q(`update posts set data=jsonb_set(data,'{etapas,midia,itens}','[{"id":"meu.mp4","tipo":"video/mp4"}]')`);
ok(await ent(id3,"3")==="fora","fora"); ok((await um("select data from posts where id='p1'")).etapas.midia.itens[0].id==="meu.mp4","intacto"); await recusa(E,[],/já tem um arquivo pronto/);
// falhas
for (const [m,s] of [["erro","na_fila"],["definitivo","erro"],["cota","aguardando_cota"]]) { const x=await um("insert into demandas(agente_id,tipo,titulo,instrucoes,status,tentativas) values('editor_video','x','t','i','em_producao',1) returning id"); await q("select especialista_falhar('k',$1,$2,'e')",[x,m]); ok(await um("select status from demandas where id=$1",[x])===s,m); }
await q("insert into posts values('p2',$1),('p3',$2),('p4',$3)",[post({formato:"Estático"}),post({},{roteiro:{texto:"r",status:"Em aprovação"}}),post({publicacao:"Publicado"})]);
await recusa("select editar_reels('p2')",[],/só para Reels/);await recusa("select editar_reels('p3')",[],/aprove o roteiro/);await recusa("select editar_reels('p4')",[],/já foi publicado/);
console.log(bons,"ok",ruins,"falhas"); process.exit(ruins?1:0);
