"""Falar com o Diretor: pedir, responder, corrigir e ver as partes, com dados simulados (nada toca a produção).
Rode depois de iniciar o vite preview na porta 4173."""
import os
exec(open(os.path.join(os.path.dirname(os.path.abspath(__file__)),"teste-aprovacoes.py")).read().split("st=lambda i:")[0])
agentes.append({**agentes[0],"id":"diretor","nome":"Diretor","funcao":"Centro da operação","descricao":"Distribui","autonomia":{"distribuir":"sozinho"},"cor":"#15131D"})
batimento[0]["info"]["especialistas"].append("diretor")
def D(i,st,texto,**k): return dem(i,st,agente_id="diretor",tipo="distribuir",titulo=texto,instrucoes=texto,**k)
TAB["demandas"]=[
    D(20,"entregue","3 posts de Natal e as cobranças do mês. Não usar emoji.",resultado={"resumo":"Posts com o Redator e cobranças com o Financeiro.","aviso":"Anúncios ainda não têm quem faça.","memorias":[{"categoria":"regra","texto":"Sem emoji"}]}),
    dem(21,"na_fila",origem_id="d20",motivo="Escrever posts é com o Redator.",titulo="Posts de Natal"),dem(22,"em_producao",agente_id="designer",tipo="criar_arte",origem_id="d20",motivo="Arte é com o Designer.",titulo="Arte de Natal"),
    D(23,"aguardando_resposta","Faz um post da promoção",cliente_id=None,resultado={"pergunta":"De qual cliente é a promoção?"}),
    dem(24,"entregue",agente_id="designer",tipo="criar_arte",titulo="Arte: Post da equipe",motivo="Os textos deste post foram aprovados.",entrada={"post_id":"q1","automatico":True})]
TAB["aprovacoes"].append(A("ob","diretor","registrar_observacao",{"titulo":"Guardar no cérebro da marca","memorias":[{"categoria":"recusa","texto":"Não usar emoji"}]})); TAB["aprovacoes"][-1]["titulo"]="Guardar no cérebro da marca"
with sync_playwright() as p:
    b=p.chromium.launch(); ctx=b.new_context(viewport={"width":1440,"height":950},device_scale_factor=2)
    ctx.route("**/*.supabase.co/**", handle2)
    ctx.route("https://fonts.googleapis.com/**", lambda r: r.fulfill(status=200, body="", content_type="text/css"))
    ctx.add_init_script(f"localStorage.setItem('sb-lqlnsbnafbccyesdaqhj-auth-token', {json.dumps(json.dumps(sess))});")
    pg=ctx.new_page(); pg.set_default_timeout(5000); errs=[]; pg.on("pageerror", lambda e: errs.append(str(e)[:300]))
    def ir(r): pg.goto(BASE+r); pg.wait_for_timeout(900)
    dlg=lambda: pg.get_by_role("dialog").last
    def clicar(n,onde=None,**k): (onde or pg).get_by_role("button",name=n,**k).first.click(); pg.wait_for_timeout(500)
    ult=lambda: TAB["demandas"][-1]
    # menu: um botão só para os agentes; abre ao clicar, fica aberto dentro deles e fecha ao sair
    ir("/"); menu=pg.get_by_role("navigation",name="Navegação principal"); ag=menu.get_by_role("button",name="Agentes"); op=menu.locator("#menu-agentes a")
    assert ag.get_attribute("aria-expanded")=="false" and not op.first.is_visible() and ag.locator(".nav-badge").count()==1; assert ag.bounding_box()["y"]>menu.get_by_text("Inteligência").bounding_box()["y"]; pg.screenshot(path="/tmp/shots/menu-fechado.png")
    ag.click(); assert [x.split("\n")[0] for x in op.all_inner_texts()]==["Central de agentes","Diretor e pedidos","Automações","Execuções e custos","Editor de vídeos","Designer"],op.all_inner_texts()
    pg.wait_for_timeout(250); pg.screenshot(path="/tmp/shots/menu-aberto.png"); op.nth(2).click(); pg.wait_for_timeout(400); assert pg.url.endswith("/automacoes") and op.first.is_visible()
    menu.get_by_role("link",name="Clientes").click(); pg.wait_for_timeout(300); assert not op.first.is_visible()
    pg.set_viewport_size({"width":390,"height":844}); ir("/"); pg.locator("header button, .topbar button").first.click(); pg.wait_for_timeout(400); ag.click(); pg.wait_for_timeout(250); pg.screenshot(path="/tmp/shots/menu-cel.png"); op.nth(1).click(); pg.wait_for_timeout(400); assert pg.url.endswith("/agentes/especialistas"); pg.set_viewport_size({"width":1440,"height":950})
    # do topo, sem escolher agente; na tela do cliente os botões não aparecem
    ir("/"); clicar("Falar com o Diretor"); t=dlg().inner_text(); assert not any(x in t for x in ("Redator","Designer","Especialista")),t
    dlg().locator("textarea").fill("Organize a semana\ne prepare as cobranças"); pg.screenshot(path="/tmp/shots/dir-pedir.png"); clicar("Enviar ao Diretor")
    d=ult(); assert (d["agente_id"],d["tipo"],d["cliente_id"],d["titulo"])==("diretor","distribuir",None,"Organize a semana") and "cobranças" in d["instrucoes"],d
    for r in ("/clientes/c1","/clientes/c2/cerebro"):
        ir(r); assert all(pg.get_by_role("button",name=n,exact=True).count()==0 for n in ("Falar com o Diretor","Pedidos")),r
    ir("/clientes/c1"); pg.screenshot(path="/tmp/shots/cliente-topo.png")
    # no Quartel-general: escreve na barra, Enter envia, e a conversa continua ali
    ir("/"); bar=pg.get_by_label("Conversa com o Diretor"); campo=bar.locator("textarea"); assert "De qual cliente é a promoção?" in bar.inner_text()
    pg.screenshot(path="/tmp/shots/dir-quartel-pergunta.png"); clicar("Fazer outro pedido",bar); n=len(TAB["demandas"])
    campo.fill("Post sobre volta às aulas"); campo.press("Shift+Enter"); assert len(TAB["demandas"])==n; campo.press("Enter"); pg.wait_for_timeout(500)
    d=ult(); assert len(TAB["demandas"])==n+1 and (d["agente_id"],d["cliente_id"],d["instrucoes"])==("diretor",None,"Post sobre volta às aulas") and campo.input_value()=="",d
    q=linha("demandas","d23"); q["criado_por"]="outra"; d.update(criado_por=uid,criado_em=agora); ir("/"); t=bar.inner_text(); assert "volta às aulas" in t and "Diretor: Recebi." in t,t; pg.screenshot(path="/tmp/shots/dir-quartel.png")
    sel=bar.get_by_label("Cliente do pedido"); nome=sel.locator("option").nth(2).inner_text(); cid=sel.locator("option").nth(2).get_attribute("value"); sel.select_option(cid); campo.fill("Post da semana")
    cx=[x.bounding_box() for x in (sel,campo,bar.get_by_role("button",name="Enviar"))]; assert max(x["y"] for x in cx)-min(x["y"] for x in cx)<1 and max(x["height"] for x in cx)-min(x["height"] for x in cx)<1,cx
    pg.screenshot(path="/tmp/shots/dir-quartel-cliente.png"); campo.press("Enter"); pg.wait_for_timeout(500)
    d=ult(); assert (d["cliente_id"],d["instrucoes"])==(cid,"Post da semana"),d; d.update(criado_por=uid,criado_em="2099-01-01T00:00:00Z"); ir("/"); assert f"Você ({nome}):" in bar.inner_text(),bar.inner_text()
    pg.set_viewport_size({"width":390,"height":844}); ir("/"); bar.scroll_into_view_if_needed(); pg.screenshot(path="/tmp/shots/dir-quartel-cliente-cel.png"); assert pg.evaluate("document.documentElement.scrollWidth")<=391; pg.set_viewport_size({"width":1440,"height":950})
    # anexo: quadrado ao lado do cliente, recusa o que passa do limite, e segue com o pedido
    anexo=bar.get_by_label("Anexar arquivo"); entrada=bar.locator("input[type=file]"); cx=anexo.bounding_box(); cs=sel.bounding_box(); assert cx["width"]==cx["height"]==44 and abs(cx["y"]-cs["y"])<1 and 0<cx["x"]-cs["x"]-cs["width"]<12,(cx,cs)
    import tempfile; tmp=tempfile.mkdtemp(); grande=os.path.join(tmp,"grande.mp4"); open(grande,"wb").truncate(51*1024*1024)
    entrada.set_input_files(grande); pg.wait_for_timeout(200); assert "passa de 50 MB" in pg.inner_text("body") and bar.locator("li").count()==0
    entrada.set_input_files({"name":"nota.txt","mimeType":"text/plain","buffer":b"x"}); assert bar.locator("li").count()==0
    entrada.set_input_files([{"name":"gravação do café.mov","mimeType":"video/quicktime","buffer":b"x"*3000000},{"name":"capa.png","mimeType":"image/png","buffer":b"x"*90000}]); assert bar.locator("li").count()==2
    sel.select_option(cid); campo.fill("Edite este vídeo para o Reels"); pg.wait_for_timeout(6000); pg.screenshot(path="/tmp/shots/dir-anexo.png")
    pg.set_viewport_size({"width":390,"height":844}); pg.wait_for_timeout(500); campo.fill("Edite este vídeo para o Reels, uns 30 segundos"); bar.evaluate("e=>e.scrollIntoView({block:'end'})"); pg.screenshot(path="/tmp/shots/dir-anexo-cel.png"); assert pg.evaluate("document.documentElement.scrollWidth")<=391; pg.set_viewport_size({"width":1440,"height":950})
    clicar("Tirar capa.png",bar); campo.press("Enter"); pg.wait_for_timeout(600); d=ult(); an=d["entrada"]["anexos"]
    assert d["agente_id"]=="diretor" and [x["nome"] for x in an]==["gravação do café.mov"] and an[0]["id"].endswith(".mov") and an[0]["tipo"]=="video/quicktime" and bar.locator("li").count()==0,d
    d.update(criado_por=uid,criado_em="2099-01-02T00:00:00Z"); ir("/"); assert bar.get_by_role("link",name="gravação do café.mov").count()==1
    ir("/agentes/especialistas"); assert pg.locator("article.pedido",has_text="Edite este vídeo").get_by_role("link",name="gravação do café.mov").count()==1
    # aprovar o pedido do Editor põe material e direção em Editor de vídeos
    TAB["aprovacoes"].append(A("ev","editor_video","preparar_pedido",{"titulo":"Edição do café","resultado":"## Objetivo","pedido":{"formato":"Stories","enquadramento":"9:16"},"anexos":an})); TAB["aprovacoes"][-1]["titulo"]="Edição do café"
    ir("/aprovacoes"); c=pg.locator("article",has_text="Edição do café"); clicar("Ver o que o agente fez",c); assert c.get_by_role("link",name="gravação do café.mov").count()==1; clicar("Aprovar",c)
    v=TAB["pedidos_video"][-1]["data"]; assert v["formato"]=="Stories" and v["status"]=="Na fila" and v["anexos"]["brutos"]==an and v["direcionamento"]=="## Objetivo",v
    ir("/agentes/video"); assert pg.get_by_role("link",name="gravação do café.mov").count()==1 and "50 MB" in pg.inner_text("main") and "90 MB" not in pg.inner_text("main"); pg.screenshot(path="/tmp/shots/dir-video.png",full_page=True)
    d["criado_por"]="outra"
    q["criado_por"]=uid; ir("/"); assert bar.get_by_label("Cliente do pedido").count()==0; campo.fill("Café Serra"); campo.press("Enter"); pg.wait_for_timeout(500); assert q["status"]=="na_fila" and q["entrada"]["respostas"][0]["resposta"]=="Café Serra",q
    q.update(status="aguardando_resposta",entrada={}); pg.set_viewport_size({"width":390,"height":844}); ir("/"); bar.scroll_into_view_if_needed(); pg.screenshot(path="/tmp/shots/dir-quartel-cel.png"); assert pg.evaluate("document.documentElement.scrollWidth")<=391; pg.set_viewport_size({"width":1440,"height":950})
    ir("/crm"); assert pg.get_by_role("button",name="Falar com o Diretor").count()==0 and pg.get_by_role("button",name="Ajuda do módulo").count()==0; pg.screenshot(path="/tmp/shots/crm-sem-diretor.png")
    # no post: um botão só, o post salvo vai junto
    ir("/clientes/c1/conteudo?post=q4"); t=dlg().inner_text(); assert "Redator" not in t and "Designer" not in t,t
    clicar("Falar com o Diretor",dlg()); clicar("Crie a arte deste post.",dlg()); pg.screenshot(path="/tmp/shots/dir-post.png"); clicar("Enviar ao Diretor")
    d=ult(); assert d["agente_id"]=="diretor" and d["entrada"]["post_id"]=="q4" and d["cliente_id"]=="c1",d
    assert "O Diretor está com um pedido" in dlg().inner_text() and "Em produção" not in dlg().inner_text()
    # acompanhamento: partes dentro do pedido, pergunta em primeiro, correção devolvida
    ir("/agentes/especialistas"); pg.screenshot(path="/tmp/shots/dir-pedidos.png",full_page=True); c=pg.locator("article.pedido"); assert "O Diretor pergunta" in c.first.inner_text()
    nat=c.filter(has_text="3 posts de Natal"); t=nat.inner_text(); assert all(x in t for x in ("Redator","Designer","Por quê","Anúncios ainda não têm")),t; assert c.filter(has_text="Arte: Post da equipe").filter(has_text="Passagem automática").count()==1
    c.first.get_by_label("Sua resposta ao Diretor").fill("Café Serra"); clicar("Responder"); d=linha("demandas","d23"); assert d["status"]=="na_fila" and d["entrada"]["respostas"]==[{"pergunta":"De qual cliente é a promoção?","resposta":"Café Serra"}],d
    clicar("Mandou para o agente errado",nat); assert nat.get_by_role("button",name="Mandou para o agente errado").count()==0  # o que já começou não volta
    nat.locator("textarea").fill("Isso é calendário"); pg.screenshot(path="/tmp/shots/dir-corrigir.png"); clicar("Devolver ao Diretor"); assert linha("demandas","d21")["status"]=="cancelada"
    d=ult(); assert d["agente_id"]=="diretor" and d["entrada"]["correcao"]["agente_errado"]=="Redator" and d["entrada"]["correcao"]["o_que_a_pessoa_disse"]=="Isso é calendário",d
    # a observação só entra no cérebro com o ok
    assert not TAB["marca_memoria"]; ir("/aprovacoes"); a=pg.locator("article",has_text="Guardar no cérebro da marca"); clicar("Ver o que o agente fez",a); pg.screenshot(path="/tmp/shots/dir-observacao.png",full_page=True); clicar("Aprovar",a)
    assert [m["texto"] for m in TAB["marca_memoria"]]==["Não usar emoji"] and linha("aprovacoes","ob")["status"]=="aprovado"
    # nenhum botão pede a um agente pelo nome
    for r in ("/agentes","/tarefas","/margem","/agentes/video","/agentes/designer","/agentes/especialistas","/clientes/c1","/clientes/c1/visual"):
        ir(r); bt=[x for x in pg.get_by_role("button").all_inner_texts() if "Pedir" in x and any(y in x for y in ("Redator","Designer","Gerente","Financeiro","Editor","specialista","trabalho"))]; assert not bt,(r,bt)
    pg.set_viewport_size({"width":390,"height":844}); ir("/agentes/especialistas"); pg.screenshot(path="/tmp/shots/dir-cel.png"); assert pg.evaluate("document.documentElement.scrollWidth")<=391,"sobra largura no celular"
    print("ERRS",errs); assert not errs; print("Diretor: tudo certo"); b.close()
