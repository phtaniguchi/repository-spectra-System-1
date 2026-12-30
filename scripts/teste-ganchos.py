"""Três começos do Reels: escolher em Aprovações e na tela do post, com dados simulados (nada toca a produção).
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
G=[{"jeito":"Pergunta","fala":"Seu café esfria antes do segundo gole?","cena":"Mão empurra uma xícara cheia para longe","tela":"Café frio de novo?"},
   {"jeito":"Erro comum","fala":"Água fervendo queima o café. E quase todo mundo faz isso.","cena":"Chaleira apitando, a mão desliga o fogo","tela":"Pare de ferver"},
   {"jeito":"Resultado na tela","fala":"Olha a espuma que sobe quando a água está no ponto.","cena":"Close da água caindo no pó e a espuma subindo","tela":"O ponto certo"}]
def bloco(g): return f"GANCHO (0–3 s)\nO que aparece: {g['cena']}\nO que é dito: {g['fala']}\nTexto na tela: {g['tela']}"
RESTO="Cena 2 — Balcão, a barista de frente | “O segredo está em desligar um pouco antes.” | texto: 1. Desligue antes\n\nCena 3 — Água caindo em círculos | “Despeje devagar, do centro para fora.” | texto: 2. Devagar\n\nFinal — Xícara pronta | “Salve para fazer amanhã cedo.” | texto: Salve este vídeo"
ROT=lambda i:bloco(G[i])+"\n\n"+RESTO
def zerar():
    TAB["posts"]=[P("r1","c1","Café coado sem amargar","2027-01-08",[AP,EA,AP,RA,AP]),P("r2","c1","Roteiro antigo","2027-01-09",[AP,EA,AP,RA,AP])]
    for r in TAB["posts"]: r["data"]["formato"]="Reels"
    linha("posts","r1")["data"]["etapas"]["roteiro"].update(texto=ROT(0),ganchos=G)
    novo=lambda t,d:{"titulo":t,"data":d,"canal":"Feed","formato":"Reels","tema":t,"roteiro":ROT(0),"ganchos":G,"direcao":"D","legenda":"L"}
    TAB["aprovacoes"]=[A("n1","estrategista","gerar_calendario",{"posts":[novo("Reels um","2027-01-10"),novo("Reels dois","2027-01-12")]})]
    TAB["demandas"]=[]; TAB["marca_memoria"]=[]
zerar()
rot=lambda i:linha("posts",i)["data"]["etapas"]["roteiro"]
with sync_playwright() as p:
    b=p.chromium.launch(); ctx=b.new_context(viewport={"width":1440,"height":1000},device_scale_factor=2)
    ctx.route("**/*.supabase.co/**", handle2)
    ctx.route("https://fonts.googleapis.com/**", lambda r: r.fulfill(status=200, body="", content_type="text/css"))
    ctx.add_init_script(f"localStorage.setItem('sb-lqlnsbnafbccyesdaqhj-auth-token', {json.dumps(json.dumps(sess))});")
    pg=ctx.new_page(); pg.set_default_timeout(5000); errs=[]; pg.on("pageerror", lambda e: errs.append(str(e)[:300]))
    def ir(r): pg.goto(BASE+r); pg.wait_for_timeout(900)
    clicar=lambda n,**k:(pg.get_by_role("button",name=n,**k).first.click(),pg.wait_for_timeout(500))
    op=lambda i:pg.locator(".gc-b").nth(i)
    # post novo do calendário: abre com a sugestão, troca, aprova: o roteiro salvo é o do começo escolhido
    ir("/aprovacoes?post=n1-0"); d=pg.get_by_role("dialog"); assert pg.locator(".gc").count()==0; d.get_by_role("tab",name="Roteiro").click(); pg.wait_for_timeout(300)
    assert op(0).get_attribute("aria-pressed")=="true" and pg.locator(".gc-b").count()==3
    op(1).click(); pg.wait_for_timeout(200); assert op(1).get_attribute("aria-pressed")=="true"; t=pg.locator(".texto-etapa").inner_text(); assert G[1]["fala"] in t and G[0]["fala"] not in t and "Cena 3" in t
    pg.screenshot(path="/tmp/shots/ganchos-aprovacoes.png")
    # aprovar outra etapa antes não perde a escolha
    d.get_by_role("tab",name="Tema").click(); clicar("Aprovar tema"); pg.wait_for_timeout(500); d.get_by_role("tab",name="Roteiro").click(); assert op(1).get_attribute("aria-pressed")=="true"
    clicar("Aprovar roteiro"); assert rot("n1-0")=={"texto":ROT(1),"ganchos":G,"status":AP},rot("n1-0")
    # sem escolher nada, vale a sugestão
    ir("/aprovacoes?post=n1-1"); clicar("Aprovar as 4 etapas"); assert rot("n1-1")["texto"]==ROT(0) and rot("n1-1")["status"]==AP
    # etapa enviada pela equipe: trocar o começo não é "mudou enquanto você olhava"
    ir("/aprovacoes?post=r1"); op(2).click(); clicar("Aprovar roteiro"); assert rot("r1")=={"texto":ROT(2),"ganchos":G,"status":AP},rot("r1")
    # ajuste leva o começo escolhido
    zerar(); ir("/aprovacoes?post=r1"); op(1).click(); clicar("Pedir ajuste",exact=True); pg.locator(".modal textarea").fill("Cena 3 mais curta"); clicar("Enviar ajuste")
    n=TAB["demandas"][-1]["entrada"]; assert n["post_atual"]["etapas"]["roteiro"]["texto"]==ROT(1) and n["entrega_anterior"]["posts"][0]["ganchos"]==G
    # versão nova do Redator num post que já existe
    N=[{**x,"fala":"Novo "+str(i)} for i,x in enumerate(G)]; zerar(); TAB["aprovacoes"].append(A("n2","redator","reescrever_com_feedback",{"post_id":"r1","posts":[{"titulo":"x","roteiro":bloco(N[0])+"\n\n"+RESTO,"ganchos":N}]}))
    ir("/aprovacoes?post=r1"); op(2).click(); clicar("Aprovar roteiro"); assert rot("r1")=={"texto":bloco(N[2])+"\n\n"+RESTO,"ganchos":N,"status":AP},rot("r1")
    # roteiro sem opções continua como antes
    ir("/aprovacoes?post=r2"); assert pg.locator(".gc").count()==0
    # tela do post: trocar depois de aprovado devolve o roteiro para Aprovações
    zerar(); rot("r1")["status"]=AP; ir("/clientes/c1/conteudo?post=r1"); d=pg.get_by_role("dialog"); d.get_by_role("tab",name="Roteiro").click(); pg.wait_for_timeout(300); pg.screenshot(path="/tmp/shots/ganchos-post.png")
    assert "volta para Aprovações" in pg.inner_text(".gc"); op(1).click(); assert d.locator("textarea").first.input_value()==ROT(1); clicar("Salvar conteúdo"); assert rot("r1")=={"texto":ROT(1),"ganchos":G,"status":EA},rot("r1")
    # começo mudado à mão: avisa, e marcar um põe no lugar; sem o bloco, as opções somem
    ir("/clientes/c1/conteudo?post=r1"); d=pg.get_by_role("dialog"); d.get_by_role("tab",name="Roteiro").click(); x=d.locator("textarea").first; x.fill(ROT(1).replace("Água fervendo","Ferver")); assert "mudado à mão" in pg.inner_text(".gc"); op(0).click(); assert x.input_value()==ROT(0)
    x.fill("Tudo novo"); assert pg.locator(".gc").count()==0
    pg.set_viewport_size({"width":390,"height":844}); zerar(); ir("/aprovacoes?post=r1"); op(0).scroll_into_view_if_needed(); pg.screenshot(path="/tmp/shots/ganchos-cel.png"); assert pg.evaluate("document.documentElement.scrollWidth")<=391
    print("ERRS",errs); assert not errs; print("Três começos: tudo certo"); b.close()
