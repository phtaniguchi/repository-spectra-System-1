"""Briefing como etapa do Onboarding: sem aba própria, link antigo, editar, salvar e recolher.
Dados simulados (nada toca a produção). Rode depois de iniciar o vite preview na porta 4173."""
import os
exec(open(os.path.join(os.path.dirname(os.path.abspath(__file__)),"teste-aprovacoes.py")).read().split("st=lambda i:")[0])
for t in ("posts","demandas","analises","kits_visuais","aprovacoes","marca_memoria","briefings"): TAB[t]=[]
with sync_playwright() as p:
    b=p.chromium.launch(); ctx=b.new_context(viewport={"width":1440,"height":1000},device_scale_factor=2)
    ctx.route("**/*.supabase.co/**", handle2)
    ctx.route("https://fonts.googleapis.com/**", lambda r: r.fulfill(status=200, body="", content_type="text/css"))
    ctx.add_init_script(f"localStorage.setItem('sb-lqlnsbnafbccyesdaqhj-auth-token', {json.dumps(json.dumps(sess))});")
    pg=ctx.new_page(); pg.set_default_timeout(5000); errs=[]; pg.on("pageerror", lambda e: errs.append(str(e)[:300]))
    def ir(r): pg.goto(BASE+"/margem"); pg.goto(BASE+r); pg.wait_for_timeout(1200)
    sec=pg.locator("#briefing"); resp=sec.get_by_label("Respostas do briefing"); topo=lambda: sec.evaluate("e=>e.getBoundingClientRect().top")
    barra=lambda: pg.evaluate("document.querySelector('header').getBoundingClientRect().bottom")
    # sem aba própria; sem respostas, a etapa já vem aberta
    ir("/clientes/c1"); assert pg.get_by_role("navigation",name="Abas do cliente").get_by_text("Briefing").count()==0
    assert resp.is_visible() and "EM ANDAMENTO" in sec.inner_text()
    resp.fill("Vendemos café especial."); assert sec.get_by_text("Alterações não salvas").is_visible()
    # recolher não perde o que foi digitado
    sec.get_by_role("button",name="Recolher").click(); assert resp.count()==0; sec.get_by_role("button",name="Ver e editar").click(); assert resp.input_value()=="Vendemos café especial."
    sec.get_by_role("button",name="Salvar briefing").click(); pg.wait_for_timeout(600)
    assert len(TAB["briefings"])==1 and TAB["briefings"][0]["data"]["respostas"]=="Vendemos café especial.",TAB["briefings"]
    # com respostas, vem recolhida; o cartão da trilha abre e rola até ela, mesmo clicando duas vezes
    ir("/clientes/c1"); assert resp.count()==0 and "CONCLUÍDA" in sec.inner_text(); pg.screenshot(path="/tmp/shots/briefing-recolhido.png")
    for _ in range(2):
        pg.get_by_role("link",name="Abrir briefing").click(); pg.wait_for_timeout(500); assert resp.input_value()=="Vendemos café especial." and barra()<=topo()<barra()+60,topo()
        sec.get_by_role("button",name="Recolher").click(); pg.evaluate("scrollTo(0,0)")
    # endereço antigo leva à etapa
    ir("/clientes/c1/briefing"); assert pg.url.endswith("/clientes/c1#briefing") and resp.is_visible() and barra()<=topo()<barra()+60,(pg.url,topo()); pg.screenshot(path="/tmp/shots/briefing-aberto.png")
    pg.set_viewport_size({"width":390,"height":844}); ir("/clientes/c1/briefing"); assert pg.evaluate("document.documentElement.scrollWidth")<=391 and barra()<=topo()<barra()+60,(barra(),topo()); pg.screenshot(path="/tmp/shots/briefing-cel.png")
    print("ERRS",errs); assert not errs; b.close()
