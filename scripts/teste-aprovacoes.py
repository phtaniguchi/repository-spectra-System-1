"""Aprovação por etapa: tudo com dados simulados que mudam de verdade a cada decisão (nada toca a produção).
Rode depois de iniciar o vite preview na porta 4173."""
import sys, os, copy
from urllib.parse import urlparse, parse_qs
sys.argv=["x","/__none__"]
src=open(os.path.join(os.path.dirname(os.path.abspath(__file__)),"teste-telas.py")).read().split("with sync_playwright() as p:")[0]
exec(src)
E=["tema","roteiro","direcao","midia","legenda"]
def P(i,cli,titulo,data,st,**k):
    d=copy.deepcopy(post["data"]); d.update(clienteId=cli,titulo=titulo,data=data,mes=data[:7],status=k.get("status","Rascunho"))
    for e,s in zip(E,st): d["etapas"][e]["status"]=s
    d["etapas"]["tema"]["texto"]=titulo
    for e in ("roteiro","direcao","legenda"): d["etapas"][e]["texto"]=f"{e} original"
    if k.get("arte"): d["etapas"]["midia"]["itens"]=[{"id":"arte.png","nome":"arte.png","tipo":"image/png"}]
    return {"id":i,"data":d}
def A(i,ag,tipo,cont,**k):
    return {"id":i,"execucao_id":None,"agente_id":ag,"cliente_id":"c1","tipo":tipo,"titulo":i,"resumo":None,"conteudo":cont,"checagens":[{"regra":"Sem promessas","ok":True}],"status":"pendente","prioridade":"normal","feedback":None,"decidido_por":None,"decidido_em":None,"criado_em":agora,**k}
AP,EA,RA="Aprovado","Em aprovação","Rascunho"
def zerar():
    TAB["posts"]=[P("q1","c1","Post da equipe","2026-12-22",[EA,EA,EA,EA,EA],arte=True),P("q2","c1","Post com versão nova","2026-12-28",[AP,AP,AP,RA,"Ajuste"]),
                  P("q3","c2","Post do outro cliente","2027-01-05",[AP,EA,RA,RA,RA]),P("q4","c1","Post em rascunho","2026-12-29",[RA]*5)]
    TAB["aprovacoes"]=[A("n1","redator","reescrever_com_feedback",{"post_id":"q2","posts":[{"titulo":"Post com versão nova","tema":"outro","roteiro":"roteiro original","direcao":"direcao original","legenda":"legenda NOVA"}]}),
        A("n2","designer","criar_arte",{"post_id":"q2","artes":[{"id":"nova.png","nome":"Arte nova","formato":"4:5"}]}),
        A("n3","estrategista","gerar_calendario",{"posts":[{"titulo":"Ideia um","data":"2027-01-10","hora":"11:00","canal":"Feed","formato":"Carrossel","tema":"Ideia um","roteiro":"R1","direcao":"D1","legenda":"L1"},{"titulo":"Ideia dois","data":"2027-01-12","canal":"Feed","formato":"Reels","tema":"Ideia dois","roteiro":"R2","legenda":"L2"}]}),
        A("n4","estrategista","gerar_briefing",{"resultado":"1. Pergunta"})]
    TAB["demandas"]=[dem(9,"entregue",tipo="reescrever_com_feedback",aprovacao_id="n1",entrada={"post_id":"q2","etapas":["legenda"]})]
    TAB["marca_memoria"]=[]
zerar()
def linha(t,i): return next((r for r in TAB[t] if r["id"]==i),None)
def handle2(route):
    rq=route.request; u=urlparse(rq.url); m=rq.method
    if "/rest/v1/" not in rq.url or m=="OPTIONS": return handle(route)
    nome=u.path.split("/rest/v1/")[1]; q=parse_qs(u.query)
    if nome=="rpc/merge_doc":
        b=json.loads(rq.post_data); linha(b["p_table"],b["p_id"])["data"].update(b["p_patch"]); return route.fulfill(json=None)
    if nome.startswith("rpc/") or nome in ("profiles","meta_envios"): return handle(route)
    rows=TAB.setdefault(nome,[]); idq=q.get("id",[""])[0]
    if m=="POST":
        b=json.loads(rq.post_data)
        for r in (b if isinstance(b,list) else [b]):
            v=linha(nome,r["id"]) if r.get("id") else None
            if v: v.update(r)
            else: rows.append({"id":f"g{len(rows)}","criado_em":agora,"status":"na_fila","aprovacao_id":None,**r} if nome=="demandas" else {"id":f"g{len(rows)}",**r})
        return route.fulfill(status=201,json=[])
    if m=="PATCH":
        mud=[r for r in rows if "eq."+str(r["id"])==idq]
        for r in mud: r.update(json.loads(rq.post_data))
        return route.fulfill(json=mud)
    sai=[r for r in rows if not idq.startswith("eq.") or "eq."+str(r["id"])==idq]
    for c in ("status","aprovacao_id","agente_id","criado_por"):
        if c in q: sai=[r for r in sai if q[c][0]!="neq."+str(r.get(c))] if q[c][0].startswith("neq.") else [r for r in sai if "eq."+str(r.get(c))==q[c][0]]
    if q.get("order",[""])[0]=="criado_em.desc": sai=sorted(sai,key=lambda r:r.get("criado_em") or "",reverse=True)
    if "cliente_id" in q: sai=[r for r in sai if "eq."+str(r.get("cliente_id") or r.get("data",{}).get("clienteId"))==q["cliente_id"][0]]
    if "vnd.pgrst.object" in rq.headers.get("accept",""): return route.fulfill(json=sai[0] if sai else None)
    return route.fulfill(json=sai,headers={"content-range":f"0-{len(sai)}/{len(sai)}"})
st=lambda i:[linha("posts",i)["data"]["etapas"][e]["status"] for e in E]
with sync_playwright() as p:
    b=p.chromium.launch(); ctx=b.new_context(viewport={"width":1440,"height":950},device_scale_factor=2)
    ctx.route("**/*.supabase.co/**", handle2)
    ctx.route("https://fonts.googleapis.com/**", lambda r: r.fulfill(status=200, body="", content_type="text/css"))
    ctx.add_init_script(f"localStorage.setItem('sb-lqlnsbnafbccyesdaqhj-auth-token', {json.dumps(json.dumps(sess))});")
    pg=ctx.new_page(); pg.set_default_timeout(5000); errs=[]; pg.on("pageerror", lambda e: errs.append(str(e)[:300]))
    def ir(r): pg.goto(BASE+r); pg.wait_for_timeout(900)
    clicar=lambda n,**k:(pg.get_by_role("button",name=n,**k).first.click(),pg.wait_for_timeout(500))
    cards=lambda:pg.locator(".cartao-post").count()
    # filtros
    ir("/aprovacoes"); assert cards()==5,cards(); assert "Para decidir 6" in pg.inner_text("main"); pg.screenshot(path="/tmp/shots/ap-lista.png",full_page=True)
    assert "6" in pg.locator(".nav-badge").first.inner_text()
    pg.get_by_label("Filtrar cliente").select_option("c2"); pg.wait_for_timeout(200); assert cards()==1 and "outro cliente" in pg.inner_text(".cartao-post")
    pg.get_by_label("Filtrar cliente").select_option(""); pg.get_by_label("Data do post, de").fill("2026-12-20"); pg.get_by_label("Data do post, até").fill("2026-12-28"); pg.wait_for_timeout(200); assert cards()==2,cards()
    assert pg.locator("#entregas").count()==0 and pg.get_by_role("button",name="0 Outras entregas").is_disabled(); clicar("Limpar filtros"); assert cards()==5
    # etapa por etapa, com a versão do agente
    pg.locator(".cartao-post",has_text="versão nova").click(); pg.wait_for_timeout(500); d=pg.get_by_role("dialog"); pg.screenshot(path="/tmp/shots/ap-janela.png")
    assert d.get_by_role("tab",name="Legenda").get_attribute("data-s")==EA and d.get_by_role("tab",name="Roteiro").get_attribute("data-s")==AP
    d.get_by_role("tab",name="Legenda").click(); assert "legenda NOVA" in d.inner_text()
    clicar("Aprovar legenda"); assert linha("posts","q2")["data"]["etapas"]["legenda"]=={"texto":"legenda NOVA","status":AP}; assert linha("aprovacoes","n1")["status"]=="aprovado"
    assert linha("posts","q2")["data"]["status"]==RA  # o cliente ainda não vê
    pg.wait_for_timeout(500); clicar("Aprovar mídia"); assert st("q2")==[AP]*5 and linha("posts","q2")["data"]["status"]==AP; assert linha("aprovacoes","n2")["status"]=="aprovado"
    assert "Post aprovado!" in pg.inner_text("body"); pg.screenshot(path="/tmp/shots/ap-festa.png")
    # ajuste numa etapa enviada pela equipe
    ir("/aprovacoes?post=q1"); d=pg.get_by_role("dialog"); d.get_by_role("tab",name="Legenda").click(); clicar("Pedir ajuste",exact=True); pg.locator("dialog textarea, .modal textarea").fill("Mais curta"); pg.screenshot(path="/tmp/shots/ap-ajuste.png"); clicar("Enviar ajuste")
    assert st("q1")==[EA,EA,EA,EA,"Ajuste"]; n=TAB["demandas"][-1]; assert n["agente_id"]=="redator" and n["entrada"]["etapas"]==["legenda"] and n["entrada"]["post_id"]=="q1",n
    assert TAB["marca_memoria"][-1]["texto"]=="Mais curta"; pg.wait_for_timeout(500); assert d.get_by_role("tab",name="Legenda").get_attribute("data-s")=="Em produção"
    # ajuste na arte vai para o Designer
    d.get_by_role("tab",name="Mídia").click(); clicar("Pedir ajuste",exact=True); pg.locator(".modal textarea").fill("Fundo claro"); clicar("Enviar ajuste"); n=TAB["demandas"][-1]; assert n["agente_id"]=="designer" and n["entrada"]["entrega_anterior"]["artes"][0]["id"]=="arte.png"
    # a nova arte entra no lugar da antiga
    n.update(aprovacao_id="n5",status="entregue"); TAB["aprovacoes"].append(A("n5","designer","criar_arte",{"post_id":"q1","artes":[{"id":"v2.png","nome":"v2","formato":"4:5"}]}))
    ir("/aprovacoes?post=q1"); pg.get_by_role("dialog").get_by_role("tab",name="Mídia").click(); clicar("Aprovar mídia"); assert [x["id"] for x in linha("posts","q1")["data"]["etapas"]["midia"]["itens"]]==["v2.png"]
    # o conteúdo mudou enquanto a pessoa olhava: não aprova
    ir("/aprovacoes?post=q1"); linha("posts","q1")["data"]["etapas"]["tema"]["texto"]="mudou"; pg.get_by_role("dialog").get_by_role("tab",name="Tema").click(); clicar("Aprovar tema"); assert st("q1")[0]==EA and "mudou enquanto" in pg.inner_text("body")
    # post novo proposto: nasce na primeira decisão, uma vez só; o recusado não nasce
    ir("/aprovacoes?post=n3-0"); clicar("Aprovar tema"); assert st("n3-0")==[AP,EA,EA,RA,EA] and linha("posts","n3-0")["data"]["status"]==RA; assert linha("aprovacoes","n3")["status"]=="pendente"
    pg.wait_for_timeout(500); clicar("Aprovar as 3 etapas"); assert st("n3-0")==[AP,AP,AP,RA,AP]; assert len([x for x in TAB["posts"] if x["id"].startswith("n3")])==1
    ir("/aprovacoes?post=n3-1"); clicar("Recusar o post"); pg.locator(".modal textarea").fill("Fora do foco"); clicar("Recusar",exact=True); assert not linha("posts","n3-1") and linha("aprovacoes","n3")["status"]=="aprovado",linha("aprovacoes","n3")
    # post de calendário, só com tema e direção: o que está vazio não é aprovado; o Redator é chamado pelo banco
    zerar(); TAB["aprovacoes"].append(A("n6","estrategista","gerar_calendario",{"posts":[{"titulo":"Só o plano","data":"2027-01-14","canal":"Feed","formato":"Reels","tema":"Só o plano","direcao":"D3"}]}))
    ir("/aprovacoes?post=n6-0"); d=pg.get_by_role("dialog"); assert "o Redator escreve o roteiro e a legenda" in d.inner_text(); pg.screenshot(path="/tmp/shots/ap-plano.png")
    clicar("Aprovar as 2 etapas"); assert st("n6-0")==[AP,RA,AP,RA,RA] and linha("aprovacoes","n6")["status"]=="aprovado",st("n6-0")
    # tela do post: sem aprovar; salvar respeita o que foi decidido fora; editar etapa aprovada devolve para Aprovações
    zerar(); ir("/clientes/c1/conteudo?post=q1"); d=pg.get_by_role("dialog"); t=d.inner_text(); pg.screenshot(path="/tmp/shots/ap-post.png"); assert "Aprovar" not in t.replace("Aprovar e pedir ajuste acontece","") and "Abrir em Aprovações" in t,t
    linha("posts","q1")["data"]["etapas"]["roteiro"]["status"]=AP; d.get_by_role("tab",name="Legenda").click(); d.get_by_label("Legenda",exact=True).last.fill("mexi"); clicar("Salvar conteúdo")
    assert st("q1")==[EA,AP,EA,EA,EA] and linha("posts","q1")["data"]["etapas"]["legenda"]["texto"]=="mexi",st("q1")
    linha("posts","q2")["data"]["etapas"]["legenda"]["status"]=AP; TAB["aprovacoes"]=[]; ir("/clientes/c1/conteudo?post=q2"); d=pg.get_by_role("dialog"); d.get_by_role("tab",name="Roteiro").click(); d.locator("textarea").first.fill("editado"); clicar("Salvar conteúdo"); assert st("q2")[1]==EA,st("q2")
    ir("/clientes/c1/conteudo?post=q4"); clicar("Enviar para aprovação"); assert st("q4")==[EA,EA,EA,RA,EA],st("q4"); clicar("Fechar janela"); pg.mouse.move(5,5)
    n=len(TAB["posts"]); clicar("Novo conteúdo"); d=pg.get_by_role("dialog"); d.get_by_label("Tema do conteúdo *").fill("Post novo"); clicar("Enviar para aprovação"); clicar("Salvar conteúdo"); assert len(TAB["posts"])==n+1
    ir("/clientes/c1/conteudo"); pg.locator(".semana-post",has_text="Post da equipe").first.hover(); pg.wait_for_timeout(300); pg.screenshot(path="/tmp/shots/ap-calendario.png")
    pg.set_viewport_size({"width":390,"height":844}); zerar(); ir("/aprovacoes"); pg.screenshot(path="/tmp/shots/ap-cel-lista.png"); ir("/aprovacoes?post=q1"); pg.screenshot(path="/tmp/shots/ap-cel.png")
    assert pg.evaluate("document.documentElement.scrollWidth")<=391, "sobra largura no celular"
    print("ERRS",errs); assert not errs; print("Aprovação por etapa: tudo certo"); b.close()
