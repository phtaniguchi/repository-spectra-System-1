"""Corrigir o texto da arte: em Aprovações e na tela do post, com dados simulados (nada toca a produção).
Rode depois de iniciar o vite preview na porta 4173. FONTES=1 usa as letras de verdade do Google nas capturas, e VIDEO=/caminho/video.webm mostra a cena na capa."""
import os, re
src=open(os.path.join(os.path.dirname(os.path.abspath(__file__)),"teste-aprovacoes.py")).read().split("\nwith sync_playwright() as p:")[0]
exec(src)
CSS="html,body{margin:0;width:1080px;height:1350px;overflow:hidden}body{position:relative;background:#F6EFE4;color:#2B1B12;font-family:Inter,Arial,sans-serif}.f{position:absolute;right:-240px;top:-240px;width:720px;height:720px;border-radius:50%;background:#C8642F}.b{position:absolute;left:80px;bottom:240px;width:920px}h1{font-family:'Space Grotesk',Arial,sans-serif;font-size:104px;line-height:1.05;margin:0;white-space:nowrap}h1 span{color:#C8642F}p{font-size:40px;line-height:1.35;margin:36px 0 0}.r{position:absolute;left:80px;bottom:80px;font-size:28px;font-weight:600}"
def H(corpo,css=CSS): return f"<!DOCTYPE html><html lang='pt-BR'><head><meta charset='utf-8'><link rel='stylesheet' href='https://fonts.googleapis.com/css2?family=Inter:wght@400;600&family=Space+Grotesk:wght@700&display=block'><style>{css}</style></head><body>{corpo}</body></html>"
def tela(t,ap): return H(f"<div class='f'></div><div class='b'><h1>{t}</h1><p>{ap}</p></div><div class='r'>@spectra_aceleradora</div>")
T=lambda n,l="a": f"esp-{l*64}-{n}.png"
TELAS=[("Tela 1 - capa","3 erros no<br><span>café coado</span>","O segundo quase todo mundo comete."),("Tela 2 - água","Água fervendo<br><span>queima o pó</span>","Espere 30 segundo depois de desligar o fogo."),("Tela 3 - moagem","Moagem errada<br><span>amarga o café</span>","Para o coador de papel, use a média.")]
ARTES=[{"id":T(i+1),"nome":n,"formato":"4:5","html":tela(a,b)} for i,(n,a,b) in enumerate(TELAS)]
CAPA={"id":T(1,"c"),"nome":"Capa do Reels","formato":"9:16","html":H("<img src='{{quadro-3}}' style='position:absolute;width:1080px;height:1920px'><h1 style='position:absolute;left:80px;bottom:320px;color:#fff'>Cafe sem<br>amargor</h1>",CSS.replace("1350","1920"))}
VID={"id":"r2-v.mp4","nome":"v.mp4","tipo":"video/mp4"}
IT=lambda a:{"id":a["id"],"nome":a["nome"]+".png","tipo":"image/png"}
def cenario():
    TAB["posts"]=[P("n","c1","3 erros no café coado","2027-01-12",[AP,AP,AP,RA,AP]),P("a","c1","Post já aprovado","2027-01-14",[AP]*5,status=AP),P("r","c1","Reels do café","2027-01-15",[AP]*5,status=AP),P("t","c1","Arte da equipe","2027-01-16",[AP,AP,AP,EA,AP],arte=True),P("g","c1","Post programado","2027-01-18",[AP]*5,status=AP)]
    for i in "nag": linha("posts",i)["data"]["formato"]="Carrossel"
    for i in "ag": linha("posts",i)["data"]["etapas"]["midia"].update(itens=[IT(x) for x in ARTES],capaId=T(2))
    linha("posts","g")["data"]["publicacao"]="Programação automática"
    d=linha("posts","r")["data"]; d["formato"]="Reels"; d["etapas"]["midia"].update(itens=[VID],capa={"id":CAPA["id"],"nome":"Capa","video":VID["id"]},capaId=CAPA["id"])
    TAB["aprovacoes"]=[A("e1","designer","criar_arte",{"post_id":"n","artes":ARTES}),A("e0","designer","criar_arte",{"post_id":"a","artes":ARTES},status="aprovado"),A("ec","designer","criar_capa",{"post_id":"r","capa_de":VID["id"],"artes":[CAPA]},status="aprovado")]
    TAB["demandas"]=[]; TAB["marca_memoria"]=[]; TAB["arquivos"]=[]
cenario(); M=lambda i:linha("posts",i)["data"]["etapas"]["midia"]
def entregar(novo):
    """O que o Mac faz com o pedido (conferido em teste-texto-arte.mjs)."""
    d=next(x for x in TAB["demandas"] if x["status"]=="na_fila"); c=d["entrada"]["correcao"]; velho=c["artes"][0]["id"]
    d.update(status="entregue",aprovacao_id="e9"); troca=[{"nome":c["artes"][0]["nome"],"de":t["de"],"para":t["para"]} for t in c["trocas"]]
    TAB["aprovacoes"].append(A("e9","designer","criar_arte",{"post_id":d["entrada"]["post_id"],"artes":[{**c["artes"][0],"id":novo},*c["junto"]],"correcao":{"trocas":troca,"sai":c["sai"],"itens":[{**x,"id":novo if x["id"]==velho else x["id"]} for x in c["itens"]]}},resumo="Só o texto mudou."))
with sync_playwright() as p:
    b=p.chromium.launch(); fontes=os.environ.get("FONTES")
    f=b.new_page(viewport={"width":1080,"height":1350}); FIG={}
    for a in ARTES+[{**ARTES[1],"id":T(1,"b"),"html":ARTES[1]["html"].replace("30 segundo ","30 segundos ")}]: f.set_content(a["html"]); f.wait_for_timeout(700 if fontes else 50); FIG[a["id"]]=f.screenshot()
    f.close(); ctx=b.new_context(viewport={"width":1440,"height":1000},device_scale_factor=2)
    ctx.route("**/*.supabase.co/**", handle2); ctx.route("**/api/videos/**", lambda r: r.fulfill(body=open(os.environ["VIDEO"],"rb").read(),content_type="video/webm") if os.environ.get("VIDEO") else r.fulfill(status=404,body=""))
    ctx.route(re.compile(r"public/midias/esp-"), lambda r: r.fulfill(body=FIG.get(r.request.url.split("/")[-1],_png(1080,1920)),content_type="image/png"))
    if not fontes: ctx.route("https://fonts.googleapis.com/**", lambda r: r.fulfill(status=200, body="", content_type="text/css"))
    ctx.add_init_script(f"localStorage.setItem('sb-lqlnsbnafbccyesdaqhj-auth-token', {json.dumps(json.dumps(sess))});")
    pg=ctx.new_page(); pg.set_default_timeout(6000); errs=[]; pg.on("pageerror", lambda e: errs.append(str(e)[:300]))
    def ir(r): pg.goto(BASE+r); pg.wait_for_timeout(900)
    J=lambda n="Corrigir o texto da arte": pg.get_by_role("dialog",name=n)
    abrir=lambda: (pg.get_by_role("button",name="Corrigir texto",exact=True).click(),pg.wait_for_timeout(900))
    corpo=lambda: pg.frame_locator(".ct-arte iframe").locator("body").inner_text()
    foto=lambda n: (pg.wait_for_timeout(600),pg.screenshot(path=f"/tmp/shots/texto-{n}.png"))
    # Aprovações: a arte que espera decisão
    ir("/aprovacoes?post=n"); pg.get_by_role("dialog").get_by_role("tab",name="Mídia").click(); foto("1-botao"); abrir(); j=J()
    assert j.get_by_role("button",name="Enviar correção").is_disabled() and j.locator(".ct-telas button").count()==3
    j.get_by_role("tab",name="Tela 2").click(); pg.wait_for_timeout(700); t=j.get_by_label("Texto 2",exact=True); assert t.input_value()=="Espere 30 segundo depois de desligar o fogo."
    t.fill("Espere 30 segundos depois de desligar o fogo."); pg.wait_for_timeout(500); assert "30 segundos" in corpo() and "Antes: Espere 30 segundo depois" in j.inner_text() and "não caber" not in j.inner_text(); foto("2-corrigindo")
    # texto grande demais avisa; voltar tira o aviso
    j.get_by_label("Texto 1",exact=True).fill("Água fervendo de verdade queima\nqueima o pó"); pg.wait_for_timeout(600); assert "parece não caber na tela 2" in j.inner_text(); foto("3-nao-cabe")
    j.get_by_role("button",name="Voltar o texto 1 como era").click(); pg.wait_for_timeout(600); assert "não caber" not in j.inner_text() and "1 texto mudou" in j.inner_text()
    # nada digitado vira código
    j.get_by_label("Texto 3",exact=True).fill("<img src=x onerror=alert(1)>"); pg.wait_for_timeout(400); assert "<img src=x" in corpo() and pg.frame_locator(".ct-arte iframe").locator("img").count()==0; j.get_by_role("button",name="Voltar o texto 3 como era").click()
    # Esc fecha só a janela de cima
    pg.keyboard.press("Escape"); pg.wait_for_timeout(300); assert J().count()==0 and pg.get_by_role("dialog").count()==1; abrir(); j.get_by_role("tab",name="Tela 2").click(); j.get_by_label("Texto 2",exact=True).fill("Espere 30 segundos depois de desligar o fogo."); pg.wait_for_timeout(300)
    j.get_by_role("button",name="Enviar correção").click(); pg.wait_for_timeout(900)
    d=TAB["demandas"][-1]; c=d["entrada"]["correcao"]; assert (d["tipo"],d["prioridade"],d["entrada"]["etapas"])==("criar_arte","alta",["midia"]) and c["trocas"]==[{"arte":T(2),"i":1,"de":"Espere 30 segundo depois de desligar o fogo.","para":"Espere 30 segundos depois de desligar o fogo."}],c["trocas"]
    assert [x["id"] for x in c["artes"]]==[T(2)] and [x["id"] for x in c["junto"]]==[T(1),T(3)] and c["sai"]==[T(2)] and [x["id"] for x in c["itens"]]==[T(1),T(2),T(3)]
    assert linha("aprovacoes","e1")["status"]=="ajuste" and "Texto corrigido pela equipe" in linha("aprovacoes","e1")["feedback"] and M("n")["status"]=="Ajuste" and M("n")["itens"]==[]
    # volta para Aprovações, na mesma ordem, dizendo o que mudou
    entregar(T(1,"b")); ir("/aprovacoes?post=n"); pg.get_by_role("dialog").get_by_role("tab",name="Mídia").click(); pg.wait_for_timeout(300); x=pg.inner_text(".decisao"); assert "Só o texto mudou" in x and "Recado do agente" not in x,x
    pg.get_by_role("button",name="Próxima mídia").click(); foto("4-voltou")
    pg.get_by_role("button",name="Aprovar mídia").click(); pg.wait_for_timeout(900); assert [x["id"] for x in M("n")["itens"]]==[T(1),T(1,"b"),T(3)] and M("n")["status"]==AP and linha("posts","n")["data"]["status"]==AP and len(TAB["arquivos"])==3
    # post aprovado: corrige na tela do post, a arte sai de "aprovada" e volta no mesmo lugar, com a capa do carrossel certa
    cenario(); ir("/clientes/c1/conteudo?post=a"); pg.get_by_role("dialog").get_by_role("tab",name="Mídia").click(); pg.get_by_role("button",name="Corrigir texto",exact=True).scroll_into_view_if_needed(); foto("5-post"); abrir(); j.get_by_role("tab",name="Tela 2").click()
    j.get_by_label("Texto 2",exact=True).fill("Espere 30 segundos."); j.get_by_role("button",name="Enviar correção").click(); pg.wait_for_timeout(900)
    c=TAB["demandas"][-1]["entrada"]["correcao"]; assert c["junto"]==[] and c["sai"]==[T(2)] and M("a")["status"]=="Ajuste" and linha("posts","a")["data"]["status"]!=AP; assert pg.get_by_role("button",name="Corrigir texto",exact=True).count()==0
    entregar(T(1,"b")); ir("/aprovacoes?post=a"); pg.get_by_role("button",name="Aprovar mídia").click(); pg.wait_for_timeout(900); assert [x["id"] for x in M("a")["itens"]]==[T(1),T(1,"b"),T(3)] and M("a")["capaId"]==T(1,"b") and linha("posts","a")["data"]["status"]==AP and len(TAB["arquivos"])==1
    # capa do Reels: mesma janela, e o post continua aprovado (a publicação já espera a capa)
    ir("/clientes/c1/conteudo?post=r"); pg.get_by_role("dialog").get_by_role("tab",name="Mídia").click(); abrir(); k=J("Corrigir o texto da capa"); k.get_by_label("Texto 1",exact=True).fill("Café sem\namargor"); pg.wait_for_timeout(500); assert "Café sem" in corpo() and ("Não deu para mostrar a cena" in k.inner_text())==(not os.environ.get("VIDEO")); foto("6-capa"); k.get_by_role("button",name="Enviar correção").click(); pg.wait_for_timeout(700)
    d=TAB["demandas"][-1]; assert d["tipo"]=="criar_capa" and d["entrada"]["video"]["id"]==VID["id"] and M("r")["status"]==AP
    # sem botão: arte enviada pela equipe e post programado
    ir("/aprovacoes?post=t"); pg.wait_for_timeout(300); assert pg.get_by_role("button",name="Corrigir texto",exact=True).count()==0
    ir("/clientes/c1/conteudo?post=g"); pg.get_by_role("dialog").get_by_role("tab",name="Mídia").click(); assert pg.get_by_role("button",name="Corrigir texto",exact=True).count()==0
    # celular
    cenario(); pg.set_viewport_size({"width":390,"height":844}); ir("/aprovacoes?post=n"); pg.get_by_role("dialog").get_by_role("tab",name="Mídia").click(); abrir(); foto("7-cel"); assert pg.evaluate("document.documentElement.scrollWidth")<=391
    print("ERRS",errs); assert not errs; print("Corrigir texto da arte: tudo certo"); b.close()
