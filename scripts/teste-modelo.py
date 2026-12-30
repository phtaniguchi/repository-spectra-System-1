"""Usar como modelo: marcar, trocar, recado, desmarcar e ver em Aprovações, com dados simulados (nada toca a produção).
Rode depois de iniciar o vite preview na porta 4173."""
import os
src=open(os.path.join(os.path.dirname(os.path.abspath(__file__)),"teste-ganchos.py")).read().split("G=[{")[0]
__file__=os.path.abspath(__file__); exec(src)
def zerar():
    TAB["posts"]=[P("m1","c1","5 erros no café coado","2026-12-08",[AP]*5,arte=True),P("m2","c1","Como guardar o café","2026-12-15",[AP]*5,arte=True),P("m3","c1","Café gelado em casa","2026-12-22",[AP,EA,AP,RA,EA])]
    for r in TAB["posts"]: r["data"]["formato"]="Carrossel"
    linha("posts","m1")["data"]["modelo"]={"em":"2026-12-09T10:00:00Z"}
    TAB["aprovacoes"]=[]; TAB["demandas"]=[]; TAB["marca_memoria"]=[]
zerar(); D=lambda i:linha("posts",i)["data"]
with sync_playwright() as p:
    b=p.chromium.launch(); ctx=b.new_context(viewport={"width":1440,"height":1000},device_scale_factor=2)
    ctx.route("**/*.supabase.co/**", handle2)
    ctx.route("https://fonts.googleapis.com/**", lambda r: r.fulfill(status=200, body="", content_type="text/css"))
    ctx.add_init_script(f"localStorage.setItem('sb-lqlnsbnafbccyesdaqhj-auth-token', {json.dumps(json.dumps(sess))});")
    pg=ctx.new_page(); pg.set_default_timeout(5000); errs=[]; pg.on("pageerror", lambda e: errs.append(str(e)[:300]))
    def ir(r): pg.goto(BASE+r); pg.wait_for_timeout(900)
    bt=lambda n:pg.get_by_role("button",name=n,exact=True)
    clicar=lambda n:(bt(n).first.click(),pg.wait_for_timeout(500))
    # só post aprovado pode ser modelo
    ir("/clientes/c1/conteudo?post=m3"); assert bt("Usar como modelo").count()==0
    # marcar: avisa quem sai, guarda o recado e desmarca o anterior
    ir("/clientes/c1/conteudo?post=m2"); antes=copy.deepcopy(D("m2")["etapas"]); clicar("Usar como modelo"); t=pg.inner_text("aside.card.soft"); assert "Hoje o modelo é 5 erros no café coado" in t and "carrosséis" in t,t
    pg.locator("aside textarea").fill("O título grande em cima e pouco texto por tela."); pg.screenshot(path="/tmp/shots/modelo-post.png")
    pg.locator("aside").get_by_role("button",name="Confirmar",exact=True).click(); pg.wait_for_timeout(600)
    assert D("m2")["modelo"]["nota"].startswith("O título grande") and D("m1")["modelo"] is None and D("m2")["etapas"]==antes and bt("É o modelo").count()==1
    # salvar o post não apaga a marca; e dá para mudar o recado
    clicar("Salvar conteúdo"); assert D("m2")["modelo"]["nota"]; pg.wait_for_timeout(500); assert pg.locator(".sp-modelo").count()==1; pg.wait_for_timeout(3500); pg.locator(".sp-modelo").scroll_into_view_if_needed(); pg.mouse.wheel(0,250); pg.wait_for_timeout(300); pg.screenshot(path="/tmp/shots/modelo-calendario.png")
    ir("/clientes/c1/conteudo?post=m2"); clicar("É o modelo"); assert bt("Salvar recado").is_disabled(); pg.locator("aside textarea").fill("Só o visual."); clicar("Salvar recado"); assert D("m2")["modelo"]["nota"]=="Só o visual."
    # desmarcar
    clicar("É o modelo"); clicar("Deixar de usar"); assert D("m2")["modelo"] is None and bt("Usar como modelo").count()==1
    # modelo que voltou para ajuste avisa que não vale
    zerar(); D("m1")["etapas"]["legenda"]["status"]="Ajuste"; ir("/clientes/c1/conteudo?post=m1"); clicar("É o modelo"); assert "Até lá" in pg.inner_text("aside.card.soft")
    # Aprovações: a entrega diz de que modelo saiu
    zerar(); TAB["aprovacoes"]=[A("n1","designer","criar_arte",{"post_id":"m3","modelos":[{"id":"m1","tipo":"Carrossel","titulo":"5 erros no café coado"}],"artes":[{"id":"nova.png","nome":"Tela 1","formato":"4:5"}]})]
    ir("/aprovacoes?post=m3"); pg.get_by_role("dialog").get_by_role("tab",name="Mídia").click(); pg.wait_for_timeout(300); assert "Feito com base no modelo “5 erros no café coado”" in pg.inner_text(".decisao"); pg.screenshot(path="/tmp/shots/modelo-aprovacoes.png")
    pg.get_by_role("dialog").get_by_role("tab",name="Legenda").click(); assert "Feito com base" not in pg.inner_text(".decisao")
    pg.set_viewport_size({"width":390,"height":844}); ir("/clientes/c1/conteudo?post=m2"); clicar("Usar como modelo"); pg.locator("aside.card.soft").scroll_into_view_if_needed(); pg.screenshot(path="/tmp/shots/modelo-cel.png"); assert pg.evaluate("document.documentElement.scrollWidth")<=391
    print("ERRS",errs); assert not errs; print("Usar como modelo: tudo certo"); b.close()
