"""Capa do Reels nas telas: a caminho, esperando, pronta, com erro, sem capa; Aprovações, publicação, portal e celular.
Dados simulados que mudam a cada decisão (nada toca a produção). Rode com o vite preview na porta 4173.
CAPA=/caminho/imagem.png troca a figura da capa nas capturas."""
import sys, os, re
from playwright.sync_api import expect
src=open(os.path.join(os.path.dirname(os.path.abspath(__file__)),"teste-aprovacoes.py")).read().split("\nwith sync_playwright() as p:")[0]
exec(src)
VID={"id":"r2-reels.mp4","nome":"reels-janeiro.mp4","tipo":"video/mp4"}; VID2={**VID,"id":"r2-outro.mp4","nome":"reels-v2.mp4"}
CAPA={"id":"esp-tok-1.png","nome":"Capa do Reels.png","video":VID["id"]}
def R(i,titulo,midia=EA,video=VID,capa=None,**k):
    x=P(i,"c1",titulo,_amanha,[AP,AP,AP,midia,AP],status=k.get("status",AP if midia==AP else RA)); d=x["data"]; d["formato"]="Reels"; m=d["etapas"]["midia"]; m["itens"]=[video] if video else []
    if capa: m.update(capa=capa,capaId=capa["id"])
    return x
def D(i,pid,st,**k): return dem(i,st,agente_id="designer",tipo="criar_capa",titulo="Capa: "+pid,entrada={"post_id":pid,"etapas":["midia"],"video":VID},**k)
def cenario():
    TAB["posts"]=[R("vindo","Capa a caminho"),R("chegou","Janeiro não é mês de esperar"),R("pronto","Reels pronto",AP,capa=CAPA),R("falhou","Capa que falhou",AP),R("sem","Reels sem capa",AP),R("novo","Reels sem vídeo",RA,None),R("velha","Capa de vídeo antigo",EA,VID2)]
    TAB["demandas"]=[D(1,"vindo","em_producao"),D(2,"chegou","entregue",aprovacao_id="k2"),D(4,"falhou","erro",erro="não consegui abrir o vídeo deste post para tirar a capa"),D(5,"velha","entregue",aprovacao_id="k5")]
    ent=lambda pid:{"post_id":pid,"capa_de":VID["id"],"artes":[{"id":CAPA["id"],"nome":"Capa do Reels","formato":"9:16"}]}
    TAB["aprovacoes"]=[A("k2","designer","criar_capa",ent("chegou")),A("k5","designer","criar_capa",ent("velha"))]; TAB["marca_memoria"]=[]; TAB["arquivos"]=[]; TAB["meta_envios"]=[]
cenario()
FIG=open(os.environ["CAPA"],"rb").read() if os.environ.get("CAPA") else _png(1080,1920)
midia=lambda i: linha("posts",i)["data"]["etapas"]["midia"]
with sync_playwright() as p:
    b=p.chromium.launch(); ctx=b.new_context(viewport={"width":1440,"height":950},device_scale_factor=2)
    ctx.route("**/*.supabase.co/**", handle2)
    ctx.route(re.compile(r"public/midias/esp-tok"), lambda r: r.fulfill(body=FIG,content_type="image/png",headers={"access-control-allow-origin":"*"}))
    ctx.route("**/api/videos/**", lambda r: r.fulfill(status=404,body=""))
    if not os.environ.get("FONTES"): ctx.route("https://fonts.googleapis.com/**", lambda r: r.fulfill(status=200, body="", content_type="text/css"))
    ctx.add_init_script(f"localStorage.setItem('sb-lqlnsbnafbccyesdaqhj-auth-token', {json.dumps(json.dumps(sess))});")
    pg=ctx.new_page(); pg.set_default_timeout(6000); errs=[]; pg.on("pageerror", lambda e: errs.append(str(e)[:300]))
    foto=lambda n: pg.screenshot(path=f"/tmp/shots/capa-{n}.png")
    def abrir(i):
        pg.goto(BASE+"/clientes/c1/conteudo?post="+i); d=pg.get_by_role("dialog").last; d.get_by_role("tab",name="Mídia").click(); c=pg.get_by_role("region",name="Capa do Reels"); c.scroll_into_view_if_needed(); pg.wait_for_timeout(500); return d,c
    bt=lambda onde,n: onde.get_by_role("button",name=n,exact=True)
    clicar=lambda onde,n:(bt(onde,n).click(),pg.wait_for_timeout(600))
    def janela(i): pg.goto(BASE+"/aprovacoes?post="+i); d=pg.get_by_role("dialog"); d.wait_for(); pg.wait_for_timeout(600); return d

    # tela do post: cada situação diz o que está acontecendo e só oferece o que dá para fazer
    d,c=abrir("vindo"); assert "a caminho" in c.inner_text() and bt(c,"Seguir sem capa").count()==1 and bt(c,"Criar capa").count()==0; foto("vindo")
    clicar(c,"Seguir sem capa"); assert linha("demandas","d1")["status"]=="cancelada"
    d,c=abrir("chegou"); assert "Falta aprovar" in c.inner_text() and c.get_by_role("link",name="Abrir em Aprovações").count()==1 and c.locator("img").count()==1; foto("chegou")
    d,c=abrir("falhou"); assert "não consegui abrir o vídeo" in c.inner_text(); foto("falhou"); clicar(c,"Pedir de novo"); n=TAB["demandas"][-1]; assert n["agente_id"]=="designer" and n["tipo"]=="criar_capa" and n["entrada"]["video"]["id"]==VID["id"] and n["entrada"]["post_id"]=="falhou",n
    d,c=abrir("sem"); assert "sem capa" in c.inner_text() and bt(c,"Criar capa").count()==1
    d,c=abrir("novo"); assert "criada sozinha" in c.inner_text() and c.get_by_role("button").count()==0
    d,c=abrir("velha"); assert "Falta aprovar" not in c.inner_text(), c.inner_text()  # capa de um vídeo que saiu não aparece
    d,c=abrir("pronto"); assert "Vai junto com o vídeo" in c.inner_text() and d.get_by_role("button",name="Usar como capa").count()==0; foto("pronto")
    # tirar a capa e salvar; trocar por uma pronta
    clicar(c,"Tirar"); clicar(pg,"Salvar conteúdo"); assert not midia("pronto").get("capa") and not midia("pronto").get("capaId"),midia("pronto")
    d,c=abrir("sem"); c.locator("input[type=file]").set_input_files({"name":"minha.png","mimeType":"image/png","buffer":PNG}); expect(c).to_contain_text("Salve o post para valer"); clicar(pg,"Salvar conteúdo"); assert midia("sem")["capa"]["video"]==VID["id"] and midia("sem")["capaId"]==midia("sem")["capa"]["id"],midia("sem")
    # tirar o vídeo leva a capa junto
    cenario(); d,c=abrir("pronto"); clicar(d,"Remover mídia"); clicar(pg,"Salvar conteúdo"); assert midia("pronto")["itens"]==[] and not midia("pronto").get("capa"),midia("pronto")

    # Aprovações: capa e vídeo juntos, uma decisão só
    cenario(); pg.goto(BASE+"/aprovacoes"); pg.wait_for_timeout(900); foto("fila")
    d=janela("vindo"); assert "ainda está sendo feita" in d.inner_text()
    d=janela("chegou"); assert d.locator("img[alt='Capa do Reels']").count()>=1 and "aprovados juntos" in d.inner_text(); foto("aprovar")
    clicar(d,"Aprovar mídia"); m=midia("chegou"); assert m["status"]==AP and m["capa"]=={**CAPA} and m["capaId"]==CAPA["id"] and [x["id"] for x in m["itens"]]==[VID["id"]],m
    assert linha("aprovacoes","k2")["status"]=="aprovado" and linha("posts","chegou")["data"]["status"]==AP; foto("aprovado")
    # ajuste na capa: volta para o Designer com a capa anterior; ajuste no vídeo: a equipe troca
    cenario(); d=janela("chegou"); clicar(d,"Pedir ajuste"); foto("ajuste"); d.locator("textarea").fill("Frase menor"); clicar(d,"Enviar ajuste"); n=TAB["demandas"][-1]
    assert n["tipo"]=="criar_capa" and n["entrada"]["ajuste_pedido"]=="Frase menor" and n["entrada"]["entrega_anterior"]["artes"][0]["id"]==CAPA["id"],n; assert linha("aprovacoes","k2")["status"]=="ajuste",linha("aprovacoes","k2")
    cenario(); q=len(TAB["demandas"]); d=janela("chegou"); clicar(d,"Pedir ajuste"); d.get_by_role("tab",name="O vídeo",exact=True).click(); d.locator("textarea").fill("Cortar o final"); clicar(d,"Enviar ajuste"); assert len(TAB["demandas"])==q and midia("chegou")["status"]=="Ajuste" and linha("aprovacoes","k2")["status"]!="pendente"
    # recusar a capa não mexe no vídeo
    cenario(); d=janela("chegou"); clicar(d,"Recusar a capa"); d.locator("textarea").fill("Não gostei"); clicar(d,"Recusar"); assert linha("aprovacoes","k2")["status"]=="rejeitado" and not midia("chegou").get("capa") and midia("chegou")["itens"]==[VID]

    # publicação: espera a capa que está a caminho e leva a capa pronta
    def publicar(i):
        pg.goto(BASE+"/clientes/c1/conteudo?post="+i); pg.get_by_role("button",name="Publicação do conteúdo").click(); pg.locator(".pb-opcao",has_text="Publicar agora").click(); pg.wait_for_timeout(700); return pg.get_by_role("dialog",name="Publicar nas redes.")
    cenario(); linha("demandas","d1")["entrada"]["post_id"]="sem"; d=publicar("sem"); assert "Esperar a capa do Reels" in d.inner_text() and bt(d,"Enviar para revisão").is_disabled(); foto("publicar-espera")
    d=publicar("pronto"); assert "capa do Reels" not in d.inner_text() and d.locator("img[alt='Capa do Reels']").count()==1; foto("publicar"); CHAMADAS.clear()
    pg.evaluate("()=>{Object.defineProperty(HTMLMediaElement.prototype,'duration',{get:()=>21});Object.defineProperty(HTMLMediaElement.prototype,'src',{set(){setTimeout(()=>this.dispatchEvent(new Event('loadedmetadata')))}})}")  # o navegador de teste não abre MP4
    bt(d,"Enviar para revisão").click(); pg.wait_for_timeout(2500)
    c=[json.loads(x) for u,x in CHAMADAS if "publicacao_pedir" in u]; assert len(c)==1 and c[0]["p_capa"].endswith(".jpg") and c[0]["p_midias"][0]["id"]==VID["id"],c

    # portal do cliente
    x=linha("posts","pronto")["data"]; RPC["portal_dados"]={"cliente":{"id":"c1","nome":"Spectra"},"ideias":[],"arquivos":[],"posts":[{"id":"pronto","titulo":x["titulo"],"data":x["data"],"hora":"10:00","mes":agora[:7],"formato":"Reels","canal":"Feed","status":EA,"versao":"v","etapas":x["etapas"],"conversa":[]}]}
    pg.goto(BASE+"/p/tok"); pg.get_by_role("button",name="Reels pronto").click(); pg.wait_for_timeout(500); assert pg.get_by_role("dialog").locator("img[alt='Capa do vídeo']").count()==1; foto("portal")
    # celular
    pg.set_viewport_size({"width":390,"height":844}); cenario()
    for i in ("vindo","pronto"): abrir(i); assert pg.evaluate("document.documentElement.scrollWidth")<=391; foto("cel-"+i)
    janela("chegou"); foto("cel-aprovar"); assert pg.evaluate("document.documentElement.scrollWidth")<=391
    print("ERRS",errs); assert not errs; print("Capa do Reels: tudo certo"); b.close()
