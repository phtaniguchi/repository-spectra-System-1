"""Andamento dos pedidos: aviso ao enviar, caminho até Aprovações, falha, Mac desligado e volta à página, com dados simulados
(nada toca a produção). Rode depois de iniciar o vite preview na porta 4173."""
import os, datetime as dt
exec(open(os.path.join(os.path.dirname(os.path.abspath(__file__)),"teste-aprovacoes.py")).read().split("st=lambda i:")[0])
agentes.append({**agentes[0],"id":"diretor","nome":"Diretor","ativo":True}); batimento[0]["info"]["especialistas"]+=["diretor","espiao"]
ha=lambda m: (dt.datetime.now(dt.timezone.utc)-dt.timedelta(minutes=m)).strftime("%Y-%m-%dT%H:%M:%SZ")
def handle3(route):
    # o banco preenche quem pediu, a hora e as colunas calculadas; o simulador faz o mesmo aqui
    for r in TAB["demandas"]:
        r.setdefault("criado_por",uid); r.setdefault("tentativas",0); r.setdefault("atualizado_em",agora); r.setdefault("origem_id",None); r.setdefault("entregue_em",None); r.setdefault("pego_em",None); r.setdefault("erro",None)
        r["automatico"]=(r.get("entrada") or {}).get("automatico"); res=r.get("resultado") or {}
        for c in ("pergunta","resumo","aviso","memorias"): r[c]=res.get(c)
    st=parse_qs(urlparse(route.request.url).query).get("status",[""])[0]
    if st.startswith("in.(") and "/demandas?" in route.request.url: return route.fulfill(json=[r for r in TAB["demandas"] if r["status"] in st[4:-1].split(",")])
    return handle2(route)
with sync_playwright() as p:
    b=p.chromium.launch(); ctx=b.new_context(viewport={"width":1440,"height":950},device_scale_factor=2)
    ctx.route("**/*.supabase.co/**", handle3)
    ctx.route("https://fonts.googleapis.com/**", lambda r: r.fulfill(status=200, body="", content_type="text/css"))
    ctx.add_init_script(f"localStorage.setItem('sb-lqlnsbnafbccyesdaqhj-auth-token', {json.dumps(json.dumps(sess))});")
    pg=ctx.new_page(); pg.set_default_timeout(5000); errs=[]; pg.on("pageerror", lambda e: errs.append(str(e)[:300]))
    an=pg.get_by_label("Andamento dos seus pedidos"); botao=an.locator(".an-botao"); itens=an.locator("#andamento-lista > li")
    def ir(r): pg.goto(BASE+r); pg.wait_for_timeout(900)
    def novo(*d): TAB["demandas"]=list(d)
    def ver(r="/"):
        ir(r); botao.click(); pg.wait_for_timeout(200); return an.inner_text()
    foto=lambda n: pg.screenshot(path=f"/tmp/shots/andamento-{n}.png")
    # sem pedido, nada aparece
    novo(); ir("/"); assert an.count()==0
    # pela barra do Diretor: confirma na hora, na própria tela, e recolhe sozinho
    campo=pg.get_by_label("Conversa com o Diretor").locator("textarea"); campo.fill("Post de Ano Novo"); campo.press("Enter"); an.wait_for()
    pg.wait_for_timeout(300); t=an.inner_text(); assert "Pedido enviado" in t and "Post de Ano Novo" in t and "Na fila. Começa em até 5 minutos." in t and an.locator(".spin").count()==2,t; foto("enviado")
    pg.wait_for_timeout(9500); assert itens.count()==0 and "1 pedido em andamento" in botao.inner_text(); foto("recolhido")
    # troca de tela e recarrega: continua ali
    pg.get_by_role("link",name="Clientes",exact=True).first.click(); pg.wait_for_timeout(500); assert "1 pedido em andamento" in botao.inner_text()
    ir("/tarefas"); assert "1 pedido em andamento" in botao.inner_text() and itens.count()==0
    # do Onboarding, da aba Conteúdo e do post: o mesmo aviso
    novo(); ir("/clientes/c1/conteudo?post=q4"); pg.get_by_role("dialog").last.get_by_role("button",name="Falar com o Diretor").click(); pg.get_by_role("dialog").last.locator("textarea").fill("Crie a arte"); pg.get_by_role("button",name="Enviar ao Diretor").click(); an.wait_for(); pg.wait_for_timeout(300)
    assert "Crie a arte" in an.inner_text() and an.evaluate("e=>getComputedStyle(e).zIndex")=="70"; foto("no-post")
    novo(); ir("/tarefas"); pg.get_by_role("button",name="Planejar a semana").first.click() if pg.get_by_role("button",name="Planejar a semana").count() else pg.locator("button:has(svg.lucide-send)").nth(1).click()
    an.wait_for(); pg.wait_for_timeout(300); assert TAB["demandas"][-1]["agente_id"]=="gerente" and "Pedido enviado" in an.inner_text(),an.inner_text()
    # repassado: uma parte pronta e outra em produção
    D=lambda **k: dem(1,"entregue",**{**dict(agente_id="diretor",tipo="distribuir",titulo="Posts da semana e a arte de Natal",criado_em=ha(14),resultado={"resumo":"ok"}),**k})
    TAB["aprovacoes"].append(A("ap1","redator","escrever_post",{}))
    novo(D(),dem(2,"entregue",origem_id="d1",aprovacao_id="ap1",criado_em=ha(10)),dem(3,"em_producao",agente_id="designer",tipo="criar_arte",origem_id="d1",criado_em=ha(10)),
         dem(4,"em_producao",titulo="Legenda do Reels",criado_em=ha(6)),dem(5,"na_fila",titulo="Calendário de janeiro",agente_id="estrategista",criado_em=ha(2)),dem(6,"na_fila",titulo="De outra pessoa",criado_por="outra",criado_em=ha(5)))
    t=ver("/clientes/c1"); assert itens.count()==3 and "1 de 2 partes prontas. Designer está trabalhando." in t and "Redator está trabalhando." in t and "com 1 pedido na frente" in t and "De outra pessoa" not in t,t; foto("andando")
    # chegou: leva a Aprovações, e some quando a entrega é decidida
    linha("demandas","d3").update(status="entregue",aprovacao_id=None); linha("demandas","d4").update(status="entregue",aprovacao_id="ap1")
    t=ver(); assert "As 2 partes chegaram." in t and "Chegou em Aprovações." in t,t; foto("pronto")
    itens.filter(has_text="Legenda do Reels").get_by_role("link",name="Abrir em Aprovações").click(); pg.wait_for_timeout(500); assert "/aprovacoes?cliente=c1" in pg.url and itens.count()==0
    linha("aprovacoes","ap1")["status"]="aprovado"; [x.update(entregue_em=ha(5)) for x in TAB["demandas"]]; t=ver(); assert "Legenda do Reels" not in t and "Posts da semana" not in t,t
    # falhou: para de girar, explica e deixa tentar de novo; dispensar vale depois de recarregar
    novo(dem(7,"erro",titulo="Arte da promoção",erro="Parou no meio 3 vezes.",criado_em=ha(60))); t=ver(); assert "Parou no meio 3 vezes." in t and "1 pedido não deu certo" in t and an.locator(".spin").count()==0,t; foto("erro")
    an.get_by_role("button",name="Tentar de novo").click(); pg.wait_for_timeout(500); assert linha("demandas","d7")["status"]=="na_fila" and an.locator(".spin").count()==2
    linha("demandas","d7")["status"]="erro"; ver(); an.get_by_label("Tirar da lista").click(); pg.wait_for_timeout(200); assert an.count()==0; ir("/"); assert an.count()==0
    # Mac desligado: guardado, sem girar
    batimento[0]["visto_em"]=ha(40); novo(dem(8,"na_fila",titulo="Logo da clínica",agente_id="designer",tipo="criar_logo",criado_em=ha(3))); t=ver(); assert "Começa quando o Mac do Pedro ligar." in t and an.locator(".spin").count()==0 and "1 pedido esperando" in t,t; foto("mac-desligado")
    # trabalho longo: o sinal envelhece, mas o Mac está ocupado e continua contando como ligado
    TAB["demandas"].append(dem(9,"em_producao",criado_por="outra",pego_em=ha(20))); t=ver(); assert "Na fila" in t and "Mac do Pedro online" in pg.locator("header").inner_text(),t
    linha("demandas","d9")["pego_em"]=ha(50); t=ver(); assert "Mac do Pedro ligar" in t,t; batimento[0]["visto_em"]=agora
    # limite da assinatura, pergunta do Diretor, agente em pausa e nova tentativa
    novo(dem(10,"aguardando_cota",criado_em=ha(9)),D(id="d11",status="aguardando_resposta",resultado={"pergunta":"De qual cliente?"}),dem(12,"na_fila",erro="x",criado_em=ha(8))); t=ver()
    assert "chegou ao limite" in t and "O Diretor pergunta: De qual cliente?" in t and "O Diretor tem uma pergunta" in t and "tentativa 1. Vai tentar de novo" in t,t
    next(a for a in agentes if a["id"]=="redator")["ativo"]=False; assert "Redator está em pausa" in ver(); next(a for a in agentes if a["id"]=="redator")["ativo"]=True
    # celular
    pg.set_viewport_size({"width":390,"height":844}); novo(dem(4,"em_producao",titulo="Legenda do Reels",criado_em=ha(6)),dem(5,"na_fila",titulo="Calendário de janeiro",agente_id="estrategista",criado_em=ha(2))); ver("/clientes/c1"); foto("cel"); assert "É o próximo, assim que o trabalho atual terminar." in an.inner_text(); assert pg.evaluate("document.documentElement.scrollWidth")<=391
    assert not errs,errs; print("andamento ok"); b.close()
