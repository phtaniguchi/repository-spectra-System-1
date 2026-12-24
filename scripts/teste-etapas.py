"""Visual e Datas estratégicas como etapas do Onboarding: sem abas próprias, links antigos, editar, salvar e recolher.
Dados simulados (nada toca a produção). Rode depois de iniciar o vite preview na porta 4173."""
import os
exec(open(os.path.join(os.path.dirname(os.path.abspath(__file__)),"teste-aprovacoes.py")).read().split("st=lambda i:")[0])
for t in ("posts","demandas","analises","kits_visuais","aprovacoes","marca_memoria","briefings","datas_estrategicas"): TAB[t]=[]
# etapas 03 e 04 prontas: a ordem em si está em teste-trilha.py
TAB["briefings"]=[{"id":"b1","data":{"clienteId":"c1","respostas":"Café especial"}}]; TAB["analises"]=[{"id":"v1","data":{"clienteId":"c1","versao":1,"aprovada":True,"em":agora,"documento":"## Resumo"}}]
TAB["kits_visuais"]=[{"id":"c1-kit","data":{"clienteId":"c1","cores":[{"hex":"#112233"}],"fontes":[{"familia":"Inter"}],"conceitoLogo":"Grão"}}]
TAB["datas_estrategicas"]=[{"id":"d0","data":{"clienteId":"c1","ano":2020,"data":"2020-01-02","nome":"Antiga"}}]
with sync_playwright() as p:
    b=p.chromium.launch(); ctx=b.new_context(viewport={"width":1440,"height":1000},device_scale_factor=2)
    ctx.route("**/*.supabase.co/**", handle2)
    ctx.route("https://fonts.googleapis.com/**", lambda r: r.fulfill(status=200, body="", content_type="text/css"))
    ctx.add_init_script(f"localStorage.setItem('sb-lqlnsbnafbccyesdaqhj-auth-token', {json.dumps(json.dumps(sess))});")
    pg=ctx.new_page(); pg.set_default_timeout(5000); errs=[]; pg.on("pageerror", lambda e: errs.append(str(e)[:300]))
    def ir(r): pg.goto(BASE+"/margem"); pg.goto(BASE+r); pg.wait_for_timeout(2500)
    vis=pg.locator("#visual"); dat=pg.locator("#datas"); trilha=pg.locator("ol").first
    def no_topo(s):
        y=s.evaluate("e=>e.getBoundingClientRect().top"); h=pg.evaluate("document.querySelector('header').getBoundingClientRect().bottom"); f=pg.evaluate("innerHeight+scrollY>=document.documentElement.scrollHeight-2")
        assert h<=y<h+60 or (f and h<=y<pg.viewport_size["height"]-100),(y,h,f)
    # sem abas próprias; concluídas, as duas etapas começam recolhidas
    ir("/clientes/c1"); nav=pg.get_by_role("navigation",name="Abas do cliente").inner_text(); assert "Visual" not in nav and "Datas" not in nav and "Onboarding" in nav,nav
    assert pg.locator("#visual-campos").count()==0 and "de 7 seções" in vis.inner_text() and "Nenhuma data salva" in dat.inner_text(); pg.screenshot(path="/tmp/shots/etapas-trilha.png",full_page=True)
    # cartões da trilha abrem e rolam até a etapa
    pg.get_by_role("link",name="Abrir datas").click(); pg.wait_for_timeout(1700); no_topo(dat)
    ano=pg.evaluate("new Date().getFullYear()"); dat.get_by_label("Data",exact=True).fill(f"{ano}-10-01"); dat.get_by_label("Nome",exact=True).fill("Dia do Café"); dat.get_by_role("button",name="Adicionar data").click(); pg.wait_for_timeout(500)
    assert TAB["datas_estrategicas"][-1]["data"]["nome"]=="Dia do Café",TAB["datas_estrategicas"]
    pg.evaluate("scrollTo(0,0)"); pg.get_by_role("link",name="Abrir Visual").click(); pg.wait_for_timeout(1700); no_topo(vis)
    # recolher não perde o que foi digitado, e o aviso de não salvo continua
    vis.get_by_label("Essência da marca").fill("Café com história"); vis.get_by_role("button",name="Recolher").click(); assert pg.locator("#visual-campos").count()==0 and "não salvas" in vis.inner_text().lower(),vis.inner_text()
    vis.get_by_role("button",name="Ver e editar").click(); assert vis.get_by_label("Essência da marca").input_value()=="Café com história"
    vis.get_by_role("button",name="Salvar kit").first.click(); pg.wait_for_timeout(500); k=TAB["kits_visuais"]; assert len(k)==1 and k[0]["data"]["essencia"]=="Café com história",k
    # trilha e resumos refletem o que está salvo
    ir("/clientes/c1"); t=trilha.inner_text(); assert t.count("Concluída")==6 and "1 data(s)" in t and "1 data(s)" in dat.inner_text() and "de 7 seções" in vis.inner_text(),t
    # endereços antigos, no computador e no celular
    for w,h in ((1440,1000),(390,844)):
        pg.set_viewport_size({"width":w,"height":h})
        for r,s in (("visual",vis),("datas",dat)):
            ir("/clientes/c1/"+r); assert pg.url.endswith("/clientes/c1#"+r) and pg.locator(f"#{r}-campos").is_visible(),pg.url
            no_topo(s); assert pg.evaluate("document.documentElement.scrollWidth")<=391 or w>400,pg.evaluate("document.documentElement.scrollWidth"); pg.screenshot(path=f"/tmp/shots/etapas-{r}-{w}.png")
    print("ERRS",errs); assert not errs; print("Etapas: tudo certo"); b.close()
