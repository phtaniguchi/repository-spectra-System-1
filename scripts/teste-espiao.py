"""Espião no onboarding: confirmar concorrentes, ver o estudo com fontes, escolher a promessa e responder sobre o logo.
Dados simulados (nada toca a produção). Rode depois de iniciar o vite preview na porta 4173."""
import os,re
exec(open(os.path.join(os.path.dirname(os.path.abspath(__file__)),"teste-aprovacoes.py")).read().split("st=lambda i:")[0])
agentes.append({**agentes[0],"id":"espiao","nome":"Espião","funcao":"Concorrentes e mercado","cor":"#2F6F6A"})
C=lambda n,**k:{"nome":n,"por_que":"Mesmo público na cidade","fonte":"https://exemplo.com/"+n[-1],**k}
TAB["posts"]=[]; TAB["demandas"]=[]; TAB["analises"]=[]; TAB["kits_visuais"]=[]
TAB["briefings"]=[{"id":"b1","data":{"clienteId":"c1","respostas":"Café especial"}}]
TAB["marca_memoria"]=[{"id":"m1","cliente_id":"c1","categoria":"posicionamento","texto":"Promessa principal: antiga","fonte":"analise","ativo":True,"criado_em":agora}]
TAB["aprovacoes"]=[A("s1","espiao","sugerir_concorrentes",{"concorrentes":[C("Conc A",citado=True,instagram="@conca"),C("Conc B",site="javascript:alert(1)"),C("Conc C"),C("Conc D")]}),
    A("a1","estrategista","gerar_analise",{"resultado":"## Resumo\nTexto","oferta":{"descricao":"Pacote inicial","trava":"Medo do preço"},"promessas":[{"texto":f"Promessa {i}","por_que":"Ninguém fala disso"} for i in (1,2,3)]})]
with sync_playwright() as p:
    b=p.chromium.launch(); ctx=b.new_context(viewport={"width":1440,"height":1000},device_scale_factor=2)
    ctx.route("**/*.supabase.co/**", handle2)
    ctx.route("https://fonts.googleapis.com/**", lambda r: r.fulfill(status=200, body="", content_type="text/css"))
    ctx.add_init_script(f"localStorage.setItem('sb-lqlnsbnafbccyesdaqhj-auth-token', {json.dumps(json.dumps(sess))});")
    pg=ctx.new_page(); pg.set_default_timeout(5000); errs=[]; pg.on("pageerror", lambda e: errs.append(str(e)[:300]))
    def ir(r): pg.goto(BASE+"/margem"); pg.goto(BASE+r); pg.wait_for_timeout(900)
    card=lambda t: pg.locator("article.card").filter(has=pg.get_by_role("heading",name=t,exact=True))
    # onboarding avisa que falta confirmar
    ir("/clientes/c1#analise"); sec=pg.locator("#concorrentes"); assert sec.get_by_text("Falta confirmar os concorrentes.").is_visible()
    sec.get_by_role("link",name="Confirmar em Aprovações").click(); pg.wait_for_timeout(600)
    # confirmar: no máximo três, com um nome incluído pela equipe
    s=card("s1"); ok=s.get_by_role("button",name="Confirmar e estudar"); assert ok.is_disabled()
    assert s.locator('a[href^="javascript"]').count()==0
    for n in ("Conc A","Conc B"): s.get_by_label("Confirmar "+n).check()
    s.get_by_label("Nome do concorrente").fill("Conc E"); s.get_by_label("Instagram ou site do concorrente").fill("@conce"); s.get_by_role("button",name="Incluir").click()
    assert s.get_by_label("Confirmar Conc E").is_checked(); s.get_by_label("Confirmar Conc C").click(); assert not s.get_by_label("Confirmar Conc C").is_checked()
    s.get_by_label("Instagram de Conc B",exact=True).fill("https://www.instagram.com/ConcB/?hl=pt"); s.get_by_label("Instagram de Conc A",exact=True).fill("conca.certo")
    s.screenshot(path="/tmp/shots/espiao-confirmar.png"); ok.click(); pg.wait_for_timeout(700)
    d=linha("analises","c1-concorrentes")["data"]; assert [x["nome"] for x in d["confirmados"]]==["Conc A","Conc B","Conc E"] and [x.get("instagram") for x in d["confirmados"]]==["@conca.certo","@concb","@conce"] and d["confirmadosEm"] and linha("aprovacoes","s1")["status"]=="aprovado",d
    # análise: só aprova com uma promessa escolhida; ela vai para o cérebro e a antiga é pausada
    ir("/aprovacoes"); a=card("a1"); ap=a.get_by_role("button",name="Aprovar",exact=True); assert ap.is_disabled(); a.get_by_label("Promessa 2").check(); a.screenshot(path="/tmp/shots/espiao-promessa.png")
    ap.click(); pg.wait_for_timeout(800)
    an=[r["data"] for r in TAB["analises"] if r["data"].get("documento")]; assert len(an)==1 and an[0]["promessa"]=="Promessa 2" and an[0]["versao"]==1 and an[0]["oferta"]["trava"],an
    novas=[m for m in TAB["marca_memoria"] if m["id"]!="m1"]; assert any("Promessa principal: Promessa 2"==m["texto"] for m in novas) and any(m["categoria"]=="oferta" for m in novas),novas
    assert an[0]["escritaEm"] and "pesquisa" not in an[0],an[0]
    # estudo pronto no onboarding
    F=lambda t:{"texto":t,"fonte":"https://exemplo.com/a"}
    d.update(estudoEm=agora,alerta=False,estudo={"resumo":"Os três falam de preço.","mudou":[F("Conc A lançou curso")],"espaco_livre":[{"texto":"Ninguém mostra bastidores","base":"Vi os três","fontes":["https://exemplo.com/a"]}],
        "referencias":["@ref"],"conteudos":[{"link":"https://www.instagram.com/p/a/","tema":"Erros comuns no agendamento","perfil":"@ref","data":"2026-11-10","tipo":"REELS","curtidas":4200,"comentarios":80,"visualizacoes":90500,"vezes":4.2,"gancho":"Começa por um erro que todo mundo comete","por_que":"Dúvida comum","ideia":"Mostrar o erro no balcão"},{"link":"https://exemplo.com/b","tema":"Guia do setor"}],
        "concorrentes":[{"nome":n,"promete":[F("Entrega rápida")],"publica":[F("Reels")],"funciona":[],"anuncios":[],"nao_encontrado":["anúncios ativos"]} for n in ("Conc A","Conc B","Conc E")]})
    # estudo antigo, sem os posts: a tela explica como trazer
    ir("/clientes/c1#analise"); assert sec.get_by_text("ainda não traz os posts dos concorrentes").is_visible()
    PO=lambda i,**k:{"link":f"https://www.instagram.com/p/c{i}/","tema":f"Bastidor da equipe {i}","data":"2026-12-01","tipo":"REELS","curtidas":91-i,"comentarios":4,"visualizacoes":5200,**k}
    es=d["estudo"]; es["mercado"]=[F("Procura cresce no verão")]; es["tendencias"]=[F("Vídeo curto com gente real <script>alert(1)</script>")]
    es["concorrentes"][0].update(instagram="@conca",posts_lidos=50,posts_normal=20,posts=[PO(1,vezes=4.6,gancho="Piada interna",por_que="Rosto da equipe"),PO(2)]); es["concorrentes"][1].update(posts_lidos=25,posts_normal=3,posts=[PO(3)])
    TAB["analises"].append({"id":"v2","data":{"clienteId":"c1","versao":2,"aprovada":False,"em":"2027-12-30T12:00:00Z","escritaEm":"2026-01-01T00:00:00Z","documento":"## Resumo\nTexto **forte**\n\n- um\n- dois","pesquisa":es,"pesquisaEm":agora}})
    ir("/clientes/c1#analise"); assert sec.get_by_text("Ninguém mostra bastidores").is_visible(); aba=lambda n: sec.get_by_role("tab",name=n).click(); aba("Conteúdos do nicho"); assert sec.get_by_text("4,2x o normal do perfil").is_visible() and sec.get_by_text("4.200 curtidas · 80 comentários · 90.500 visualizações").is_visible() and sec.get_by_text("Achado na busca, sem números").is_visible(); aba(re.compile("^Concorrentes")); assert sec.get_by_text("Não encontrado:").first.is_visible()
    assert pg.get_by_text("Promessa escolhida:").is_visible(); sec.screenshot(path="/tmp/shots/espiao-estudo.png")
    # pesquisa e análise são partes da mesma etapa, com os posts dos concorrentes, o mercado e as tendências
    et=pg.locator("#analise"); assert et.locator(".parte").count()==3 and et.locator("#concorrentes").count()==1 and "Público, mercado e tendências".lower() in et.inner_text().lower()
    aba("Posts dos concorrentes"); po=sec.locator("#posts-concorrentes"); t=po.inner_text(); assert "Bastidor da equipe 1" in t and "4,6x o normal" in t and "entre os 50 posts lidos" in t and "Não consegui ler os posts" in t,t
    aba("Visão geral"); assert sec.get_by_text("Procura cresce no verão").is_visible() and sec.get_by_text("Vídeo curto com gente real").is_visible(); et.screenshot(path="/tmp/shots/estrategia-etapa.png")
    # arquivo único: a pesquisa completa e a análise, na tela e no download
    assert et.get_by_text("A pesquisa foi atualizada depois").count()>=1
    et.get_by_role("button",name="Abrir",exact=True).first.click(); dl=pg.get_by_role("dialog"); t=dl.inner_text()
    for x in ("Parte 1 · Pesquisa","Bastidor da equipe 1","Procura cresce no verão","Ninguém mostra bastidores","Erros comuns no agendamento","Parte 2 · Análise","Texto"): assert x in t,(x,t)
    assert dl.locator("script").count()==0 and "##" not in t and "**" not in t; pg.screenshot(path="/tmp/shots/estrategia-arquivo.png"); pg.keyboard.press("Escape"); pg.wait_for_timeout(300)
    with pg.expect_download() as baixou: et.get_by_role("button",name="Baixar").first.click()
    arq=open(baixou.value.path(),encoding="utf-8").read(); assert baixou.value.suggested_filename.endswith(".html") and "Bastidor da equipe 1" in arq and "<strong>" in arq and "<script" not in arq
    pg.get_by_role("group",name="O cliente tem logo?").get_by_role("button",name="Sim").click(); pg.wait_for_timeout(400)
    assert linha("analises","c1-materiais")["data"]["temLogo"]=="sim" and pg.get_by_role("link",name="Enviar o logo no Visual").is_visible()
    sec.get_by_role("button",name="Atualizar estudo").click(); pg.wait_for_timeout(500); u=TAB["demandas"][-1]; assert u["agente_id"]=="espiao" and u["tipo"]=="estudar_concorrentes",u
    TAB["demandas"].clear(); antes=d["confirmadosEm"]; ir("/clientes/c1#analise"); sec.get_by_role("button",name="Corrigir Instagram").click(); c=sec.get_by_label("Instagram de Conc A",exact=True); salvar=sec.get_by_role("button",name="Salvar e estudar de novo")
    c.fill("não sei qual é"); assert salvar.is_disabled(); c.fill("@novo.a"); sec.screenshot(path="/tmp/shots/espiao-corrigir.png"); salvar.click(); pg.wait_for_timeout(700)
    d2=linha("analises","c1-concorrentes")["data"]; assert d2["confirmados"][0]["instagram"]=="@novo.a" and d2["confirmadosEm"]!=antes and d2["estudo"],d2["confirmados"]
    pg.set_viewport_size({"width":390,"height":844}); ir("/clientes/c1#analise"); assert pg.evaluate("document.documentElement.scrollWidth")<=391,pg.evaluate("document.documentElement.scrollWidth"); sec.screenshot(path="/tmp/shots/espiao-cel.png")
    print("ERRS",errs); assert not errs; b.close()
