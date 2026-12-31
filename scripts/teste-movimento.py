"""Carrossel com movimento: escolher no material, ver em Aprovações, ligar e tirar, publicar (Instagram e Facebook) e portal. Dados simulados.
Rode depois de iniciar o vite preview na porta 4173. Com MIDIA_TESTE=<pasta com 1.png, 1.mp4, 2.png, 2.mp4…> as capturas mostram telas de verdade."""
import os,base64,re as _re
src=open(os.path.join(os.path.dirname(os.path.abspath(__file__)),"teste-ganchos.py")).read().split("G=[{")[0]
__file__=os.path.abspath(__file__); exec(src)
PASTA=os.environ.get("MIDIA_TESTE"); E1,E2="esp-"+"a"*64+"-","esp-"+"b"*64+"-"
TAB["posts"]=[P("s1","c1","Escolher no material","2027-01-08",[AP,AP,AP,RA,AP]),P("s4","c1","Antes de anunciar em 2027","2027-01-11",[AP,AP,AP,RA,AP]),P("s5","c1","Pronto para publicar","2027-01-12",[AP]*5),P("s6","c1","Estático","2027-01-13",[AP,AP,AP,RA,AP])]
for r in TAB["posts"]: r["data"]["formato"]="Estático" if r["id"]=="s6" else "Carrossel"; r["data"]["material"]=None
D=lambda i:linha("posts",i)["data"]
def foto(i,post): return {"id":i,"data":{"clienteId":"c1","postId":post,"nome":i+".png","tipo":"image/png","pasta":"A usar","assetId":i+".png","em":agora}}
TAB["arquivos"]=[foto("a1","s1"),foto("a6","s6")]; TAB["demandas"]=[]; TAB["marca_memoria"]=[]
D("s4")["material"]={"fotos":[{"id":"f.png"}],"em":agora,"movimento":True}
def telas(e,mov): return [{"id":f"{e}{i}.png","nome":f"Tela {i}","formato":"4:5","html":"<!DOCTYPE html><html><head></head><body><h1>Oi</h1></body></html>",**({"video":f"{e}{i}.mp4"} if mov else {})} for i in (1,2,3)]
TAB["aprovacoes"]=[A("n1","designer","criar_arte",{"post_id":"s4","estilo":{"id":"caminho","nome":"Caminho"},"movimento":{"telas":3,"paradas":0},"artes":telas(E1,True)})]
D("s5")["etapas"]["midia"]={"itens":[{"id":f"{E2}{i}.png","nome":f"Tela {i}","tipo":"image/png","video":f"{E2}{i}.mp4"} for i in (1,2)],"status":"Aprovado","capaId":E2+"1.png"}; D("s5")["etapas"]["legenda"]["texto"]="Legenda"
def midia_real(route):
    m=_re.search(r"-(\d)\.(png|mp4)$",route.request.url.split("?")[0])
    if m and PASTA and os.path.exists(f"{PASTA}/{m[1]}.{m[2]}"): return route.fulfill(status=200,body=open(f"{PASTA}/{m[1]}.{m[2]}","rb").read(),content_type="image/png" if m[2]=="png" else "video/mp4",headers={"Access-Control-Allow-Origin":"*"})
    return handle2(route)
with sync_playwright() as p:
    b=p.chromium.launch(channel="chrome" if PASTA else None); ctx=b.new_context(viewport={"width":1440,"height":1000},device_scale_factor=2)
    ctx.route("**/*.supabase.co/**", handle2); ctx.route("**/storage/v1/object/public/midias/esp-*", midia_real)
    ctx.route("https://fonts.googleapis.com/**", lambda r: r.fulfill(status=200, body="", content_type="text/css"))
    ctx.add_init_script(f"localStorage.setItem('sb-lqlnsbnafbccyesdaqhj-auth-token', {json.dumps(json.dumps(sess))});")
    pg=ctx.new_page(); pg.set_default_timeout(6000); errs=[]; pg.on("pageerror", lambda e: errs.append(str(e)[:300]))
    def midia(i): pg.goto(BASE+f"/clientes/c1/conteudo?post={i}"); pg.wait_for_timeout(700); pg.get_by_role("dialog").get_by_role("tab",name="Mídia").click(); pg.wait_for_timeout(300)
    seg=pg.get_by_role("group",name="Movimento do carrossel"); 
    if not seg.count(): seg=pg.get_by_label("Movimento do carrossel")
    # material: começa parado; quem escolhe é a equipe
    midia("s1"); assert "Cada tela é uma imagem" in pg.get_by_role("dialog").inner_text()
    pg.get_by_role("button",name="Com movimento").or_(pg.get_by_role("tab",name="Com movimento")).or_(pg.get_by_role("radio",name="Com movimento")).first.click(); assert "vídeo de 5 segundos, com som" in pg.get_by_role("dialog").inner_text()
    pg.get_by_text("Cada tela vira um vídeo").scroll_into_view_if_needed(); pg.wait_for_timeout(300); pg.screenshot(path="/tmp/shots/movimento-escolha.png")
    pg.get_by_role("button",name="Confirmar 1 foto").click(); pg.wait_for_timeout(500); assert D("s1")["material"]["movimento"] is True and "com movimento" in pg.get_by_role("group",name="Confirmação do material").inner_text()
    midia("s6"); assert "Com movimento" not in pg.get_by_role("dialog").inner_text()
    # Aprovações: o vídeo toca na prévia
    pg.goto(BASE+"/aprovacoes?post=s4"); pg.wait_for_timeout(900); d=pg.get_by_role("dialog"); d.get_by_role("tab",name="Mídia").click(); v=d.locator("figure.previa video"); assert v.get_attribute("src").endswith(E1+"1.mp4") and v.get_attribute("poster").endswith(E1+"1.png"); assert "Com movimento e som" in d.inner_text()
    if PASTA: v.evaluate("async v=>{v.muted=true;await v.play();await new Promise(k=>setTimeout(k,900));v.pause()}")
    pg.wait_for_timeout(300); pg.screenshot(path="/tmp/shots/movimento-aprovacoes.png")
    # tirar o movimento: pedido próprio, sem refazer a arte
    d.get_by_role("button",name="Deixar parado").click(); pg.wait_for_timeout(900)
    x=[r for r in TAB["demandas"] if r["tipo"]=="criar_arte"]; assert len(x)==1,x; c=x[0]["entrada"]["correcao"]; assert c["movimento"] is False and c["trocas"]==[] and len(c["artes"])==3 and len(c["itens"])==3 and len(c["sai"])==3,c; assert D("s4")["material"]["movimento"] is False and D("s4")["material"]["fotos"]
    # ligar numa arte parada, e o ajuste comum mantém o que já era
    TAB["demandas"]=[]; TAB["aprovacoes"]=[A("n2","designer","criar_arte",{"post_id":"s4","movimento":{"telas":0,"paradas":3},"artes":telas(E1,False)})]; D("s4")["etapas"]["midia"]={"itens":[],"status":"Rascunho"}
    pg.goto(BASE+"/aprovacoes?post=s4"); pg.wait_for_timeout(900); d.get_by_role("tab",name="Mídia").click(); assert "não deu certo em 3 telas" in d.inner_text(); d.get_by_role("button",name="Pôr movimento").click(); pg.wait_for_timeout(900); assert TAB["demandas"][0]["entrada"]["correcao"]["movimento"] is True and D("s4")["material"]["movimento"] is True
    TAB["demandas"]=[]; TAB["aprovacoes"]=[A("n3","designer","criar_arte",{"post_id":"s4","artes":telas(E1,True)})]
    pg.goto(BASE+"/aprovacoes?post=s4"); pg.wait_for_timeout(900); d.get_by_role("tab",name="Mídia").click(); d.get_by_role("button",name="Pedir ajuste").click(); d.get_by_label("O que precisa mudar em Mídia").fill("Título maior"); d.get_by_role("button",name="Enviar ajuste").click(); pg.wait_for_timeout(900); assert TAB["demandas"][0]["entrada"]["movimento"] is True
    # aprovar: o post guarda imagem e vídeo, e o vídeo fica em Arquivos
    TAB["demandas"]=[]; TAB["aprovacoes"]=[A("n4","designer","criar_arte",{"post_id":"s4","artes":telas(E1,True)})]; D("s4")["etapas"]["midia"]={"itens":[],"status":"Rascunho"}
    pg.goto(BASE+"/aprovacoes?post=s4"); pg.wait_for_timeout(900); d.get_by_role("tab",name="Mídia").click(); d.get_by_role("button",name="Aprovar mídia").click(); pg.wait_for_timeout(1200)
    m=D("s4")["etapas"]["midia"]; assert [(i["id"],i["video"]) for i in m["itens"]]==[(f"{E1}{k}.png",f"{E1}{k}.mp4") for k in (1,2,3)] and m["status"]==AP; assert sum(1 for r in TAB["arquivos"] if r["data"].get("tipo")=="video/mp4")==3
    # fila de publicação: o que cada rede recebe
    pub=lambda *redes:{"grupo":"g","contas":[{"rede":r,"conta":"@spectra"} for r in redes],"formato":"carrossel","legenda":"L","quando":None,"midias":[{"id":f"{E2}{i}.png","tipo":"image/jpeg","video":f"{E2}{i}.mp4"} for i in (1,2)]}
    for redes,frase,vid in ((("instagram","facebook"),"No Facebook, que só aceita imagens",2),(("facebook",),"este vai parado",0)):
        TAB["aprovacoes"]=[A("pub","qa","revisar_publicacao",{"post_id":"s5","publicacao":pub(*redes)})]; pg.goto(BASE+"/aprovacoes"); pg.wait_for_timeout(900)
        if not pg.locator(".pub").count(): pg.get_by_role("button",name=_re.compile("Ver|Abrir|Publicar")).first.click(); pg.wait_for_timeout(400)
        t=pg.locator(".pub"); assert frase in t.inner_text(),t.inner_text(); assert t.locator("video").count()==vid
    print("ERRS",errs); assert not errs; print("Carrossel com movimento: tudo certo"); b.close()
