"""Edição automática de Reels nas telas: pedir, acompanhar, cancelar, falhar, aprovar, pedir ajuste e versão nova com a janela aberta.
Dados simulados que mudam a cada decisão (nada toca a produção). Rode com o vite preview na porta 4173."""
import os, re
src=open(os.path.join(os.path.dirname(os.path.abspath(__file__)),"teste-aprovacoes.py")).read().split("\nwith sync_playwright() as p:")[0]
exec(src)
V1={"id":"r2-"+"1"*40+".mp4","nome":"Reels (editado).mp4","tipo":"video/mp4"}; V2={**V1,"id":"r2-"+"2"*40+".mp4"}
def R(i,rot=AP,video=None,midia=RA):
    x=P(i,"c1","Reels "+i,"2027-01-08",[AP,rot,AP,midia,AP]); d=x["data"]; d["formato"]="Reels"; d["etapas"]["midia"]["itens"]=[video] if video else []; return x
def G(i,pid): return {"id":i,"data":{"clienteId":"c1","postId":pid,"nome":i+".mov","tipo":"video/quicktime","tamanho":9_000_000,"pasta":"A usar","videoId":"b"*39+i[-1]+".mov","em":agora}}
def D(i,pid,st,**k): return dem(i,st,agente_id="editor_video",tipo="editar_reels",titulo="Edição: "+pid,entrada={"post_id":pid,"etapas":["midia"]},**k)
RES={"video":V1,"resumo":"Ficou só a explicação.","fora":"As duas primeiras tentativas.","avisos":["Do roteiro, não foi gravado: o endereço"],"seg":22.7,"checagens":[{"regra":"Sem promessas","ok":True}],"decisoes":{"legenda":"grande"}}
def cenario():
    TAB["posts"]=[R("livre"),R("espera",EA),R("vazio"),R("anda"),R("falhou"),R("feito",video=V1,midia=EA),R("equipe",video={"id":"meu.mp4","nome":"meu.mp4","tipo":"video/mp4"})]
    next(x for x in TAB["posts"] if x["id"]=="livre")["data"]["etapas"]["direcao"]["texto"]="Grave sentado.\nEdição sugerida: Resposta a uma pergunta"
    TAB["arquivos"]=[G("g1","livre"),G("g2","livre"),G("g3","espera"),G("g4","anda"),G("g5","falhou"),G("g6","feito"),G("g7","equipe")]
    TAB["demandas"]=[D(1,"anda","em_producao",pego_em=agora),D(2,"falhou","erro",erro="Nenhuma gravação com som para editar."),D(3,"feito","entregue",resultado=RES,entregue_em=agora)]
    # exemplos dos estilos: um abre, o outro está quebrado e volta para o desenho
    TAB["arquivos"]+=[{"id":"ex-"+k,"data":{"clienteId":"c9","nome":n,"tipo":"video/mp4","pasta":"Exemplos de Reels","assetId":"https://exemplos.test/"+k+".mp4","em":agora}} for k,n in (("bom","Com Animac\u0327o\u0303es.mp4"),("ruim","Limpa.mp4"))]
    TAB["aprovacoes"]=[]; TAB["marca_memoria"]=[]; TAB["meta_envios"]=[]
cenario(); PEDIDOS=[]
def handle3(route):
    if "/rpc/editar_reels" in route.request.url and route.request.method=="POST":
        b=json.loads(route.request.post_data); PEDIDOS.append(b); TAB["demandas"].append(D(50+len(PEDIDOS),b["p_post"],"na_fila")); return route.fulfill(json="x")
    if "/demandas?" in route.request.url and "entrada-%3E%3Epost_id" in route.request.url or "entrada->>post_id" in route.request.url:
        return route.fulfill(json=[{"resultado":d["resultado"]} for d in TAB["demandas"] if d.get("resultado") and "eq."+d["entrada"]["post_id"] in route.request.url])
    return handle2(route)
with sync_playwright() as p:
    b=p.chromium.launch(); ctx=b.new_context(viewport={"width":1440,"height":950},device_scale_factor=2)
    ctx.route("**/*.supabase.co/**", handle3); ctx.route("**/api/videos/**", lambda r: r.fulfill(status=404,body=""))
    ctx.route("https://exemplos.test/**", lambda r: r.fulfill(path=os.environ["EXEMPLO"],content_type="video/mp4") if "bom" in r.request.url and os.environ.get("EXEMPLO") else r.fulfill(status=404,body=""))
    if not os.environ.get("FONTES"): ctx.route("https://fonts.googleapis.com/**", lambda r: r.fulfill(status=200, body="", content_type="text/css"))
    ctx.add_init_script(f"localStorage.setItem('sb-lqlnsbnafbccyesdaqhj-auth-token', {json.dumps(json.dumps(sess))});")
    pg=ctx.new_page(); pg.set_default_timeout(6000); errs=[]; pg.on("pageerror", lambda e: errs.append(str(e)[:300]))
    foto=lambda n: pg.screenshot(path=f"/tmp/shots/edicao-{n}.png")
    bt=lambda onde,n: onde.get_by_role("button",name=n,exact=True)
    def abrir(i):
        pg.goto(BASE+"/clientes/c1/conteudo?post="+i); d=pg.get_by_role("dialog").last; d.get_by_role("tab",name="Mídia").click(); g=pg.get_by_role("group",name="Edição do vídeo"); g.scroll_into_view_if_needed(); pg.wait_for_timeout(500); return g
    # cada situação diz o que falta e só oferece o que dá para fazer
    g=abrir("vazio"); assert "Envie as gravações" in g.inner_text() and g.get_by_role("button").count()==0,g.inner_text()
    g=abrir("espera"); assert "roteiro e a direção forem aprovados" in g.inner_text() and g.get_by_role("button").count()==0
    g=abrir("equipe"); assert "já tem um arquivo pronto" in g.inner_text() and g.get_by_role("button").count()==0
    g=abrir("livre"); assert "2 gravações enviadas" in g.inner_text(); foto("livre"); bt(g,"Editar vídeo").click(); w=pg.get_by_role("dialog").last; w.get_by_text("Como você quer este vídeo?").wait_for(); assert not PEDIDOS
    # escolhas: a sugestão do Redator vem marcada; trocar o modelo muda as opções; o que falta trava o envio
    S=w.get_by_role("group",name="Estilo"); assert S.locator("[aria-pressed=true] > b").inner_text().startswith("Com animações") and S.get_by_role("button").count()==8 and [re.sub(r"^\d\s*","",x.inner_text()) for x in w.locator("h3").all()]==["Estilo","Legenda","Gancho","Tipo de vídeo","Mais opções"],w.inner_text()
    M=w.get_by_role("group",name="Tipo de vídeo"); on=lambda: M.locator("[aria-pressed=true] > b").inner_text(); assert on()=="Resposta a uma pergunta" and "Sugestão do Redator" in M.inner_text(),on()
    env=bt(w,"Editar vídeo"); assert env.is_disabled() and "Escreva a pergunta" in w.inner_text(); foto("escolhas"); w.get_by_label("Qual é a pergunta?").fill("Dói muito?"); assert env.is_enabled()
    L=w.get_by_role("group",name="Legenda",exact=True); assert L.get_by_role("button").count()==10; L.get_by_role("button",name="Impacto").click()
    if os.environ.get("EXEMPLO"): v=S.get_by_role("button",name="Com animações").locator("video"); v.wait_for(); pg.wait_for_function("(v)=>v.currentTime>0.2",arg=v.element_handle()); assert v.evaluate("v=>v.muted&&v.loop"); assert S.locator("video").count()==1 and S.get_by_role("button",name="Limpa").locator(".dm-p").count()==1
    K=lambda n: S.get_by_role("button",name=n).click(); K("Tela verde"); assert env.is_disabled() and "usa fotos no fundo" in w.inner_text() and w.get_by_text("Enviar imagens").count()==1; K("Cenas reais"); C=w.get_by_role("group",name="Cenas de apoio"); assert env.is_disabled() and "quais vídeos são cenas" in w.inner_text() and C.locator("button").count()==2; pg.wait_for_timeout(2600); foto("cenas"); C.get_by_role("button",name="g1.mov").click(); assert env.is_enabled(); C.get_by_role("button",name="g2.mov").click(); assert env.is_disabled() and "quem fala" in w.inner_text(); C.get_by_role("button",name="g2.mov").click(); assert env.is_enabled(); K("Destaque"); assert env.is_enabled() and "Legenda: impacto · Gancho: palavra forte" in w.inner_text() and w.get_by_text("Letra da palavra forte").count()==1; foto("destaque"); K("Limpa"); assert w.get_by_text("Letra da palavra forte").count()==0; assert env.is_enabled(); w.get_by_text("O que aparece na tela").click(); assert w.get_by_role("group",name="Marque quantos quiser").get_by_role("button").count()==1; w.get_by_text("O que aparece na tela").click(); K("Tela dividida"); pg.wait_for_timeout(1500); S.scroll_into_view_if_needed(); foto("estilos")
    M.get_by_role("button",name="Anúncio").click(); assert w.get_by_role("group",name="Gancho escrito").get_by_role("button").count()==9; w.get_by_role("group",name="Gancho escrito").get_by_role("button",name="Tarjas").click(); foto("ganchos"); M.get_by_role("button",name="Resposta a uma pergunta").click(); w.get_by_label("Qual é a pergunta?").fill("Dói muito?"); w.get_by_text("O que aparece na tela").click(); bt(w,"Chamada no final").click(); w.get_by_label("Algo mais, do seu jeito").fill("sem pressa"); foto("escolhas-opcoes")
    env.click(); pg.wait_for_timeout(700); o=PEDIDOS[0]["p_opcoes"]
    assert "cenas" not in PEDIDOS[0]["p_opcoes"]; assert len(PEDIDOS)==1 and PEDIDOS[0]["p_ajuste"] is None and PEDIDOS[0]["p_continuar"] is False and o["modelo"]=="pergunta" and o["detalhe"]=="Dói muito?" and o["estilo"]=="dividida" and o["legenda"]=="impacto" and "final" in o["elementos"] and "imagens" in o["elementos"] and o["livre"]=="sem pressa" and "ritmo" not in o,PEDIDOS
    assert "Na fila" in g.inner_text() and bt(g,"Editar vídeo").count()==0,(PEDIDOS,g.inner_text())
    g=abrir("anda"); assert "está trabalhando" in g.inner_text(); foto("anda"); bt(g,"Cancelar edição").click(); pg.wait_for_timeout(500); assert linha("demandas","d1")["status"]=="cancelada" and bt(g,"Editar vídeo").count()==1
    g=abrir("falhou"); assert "Nenhuma gravação com som" in g.inner_text() and bt(g,"Tentar de novo").count()==1; foto("falhou")
    g=abrir("feito"); assert "com 23 segundos" in g.inner_text() and bt(g,"Editar de novo").count()==1; foto("feito")
    # amostra: ver, seguir ou mudar o estilo; outras aberturas em Arquivos
    linha("demandas","d3")["resultado"]={**RES,"amostra":True}; linha("posts","feito")["data"]["etapas"]["midia"]["itens"]=[]; PEDIDOS.clear()
    g=abrir("feito"); assert "amostra ficou pronta" in g.inner_text() and g.get_by_role("link",name="Ver a amostra").count()==1 and bt(g,"Mudar o estilo").count()==1; foto("amostra"); bt(g,"Fazer o vídeo inteiro").click(); pg.wait_for_timeout(600); assert PEDIDOS==[{"p_post":"feito","p_ajuste":None,"p_opcoes":None,"p_continuar":True}],PEDIDOS
    cenario(); linha("demandas","d3")["resultado"]={**RES,"outras":[{"video":V2,"gancho":"E se doer?"}]}; g=abrir("feito"); assert "Outras aberturas, em Arquivos: E se doer?" in g.inner_text()
    # versão nova chega com a janela aberta: troca o vídeo, não soma, e salvar não traz o antigo de volta
    linha("demandas","d3")["entregue_em"]=agora; TAB["demandas"].append(D(4,"feito","entregue",resultado={**RES,"video":V2},entregue_em=agora)); linha("posts","feito")["data"]["etapas"]["midia"]["itens"]=[V2]
    bt(pg,"Salvar conteúdo").click(); pg.wait_for_timeout(800); assert [m["id"] for m in linha("posts","feito")["data"]["etapas"]["midia"]["itens"]]==[V2["id"]],linha("posts","feito")["data"]["etapas"]["midia"]
    # Aprovações: recado, o que faltou, revisão e ajuste de volta para o Editor
    cenario(); PEDIDOS.clear(); pg.goto(BASE+"/aprovacoes?post=feito"); d=pg.get_by_role("dialog"); d.wait_for(); pg.wait_for_timeout(700); t=d.inner_text()
    assert "Ficou só a explicação." in t and "não foi gravado: o endereço" in t and "Sem promessas" in t,t; foto("aprovar")
    bt(d,"Pedir ajuste").click(); bt(d,"Está parado").click(); d.get_by_label("Do segundo").fill("0:12"); d.locator("textarea").fill("Legenda maior"); foto("ajuste"); bt(d,"Enviar ajuste").click(); pg.wait_for_timeout(900)
    assert PEDIDOS==[{"p_post":"feito","p_ajuste":"Está parado. Trecho: de 0:12 até o fim. Legenda maior","p_opcoes":None,"p_continuar":False}] and linha("posts","feito")["data"]["etapas"]["midia"]["status"]=="Ajuste",PEDIDOS
    # celular
    pg.set_viewport_size({"width":390,"height":844}); cenario(); g=abrir("livre"); foto("cel"); bt(g,"Editar vídeo").click(); pg.wait_for_timeout(500); foto("cel-escolhas"); assert pg.evaluate("document.documentElement.scrollWidth")<=391
    print("ERRS",errs); assert not errs; print("Edição de Reels: tudo certo"); b.close()
