"""O jeito de editar de cada cliente: guardar, abrir já marcado, mudar só um vídeo, voltar e estilo sem material.
Dados simulados (nada toca a produção). Rode com o vite preview na porta 4173."""
import os
src=open(os.path.join(os.path.dirname(os.path.abspath(__file__)),"teste-edicao.py")).read().split("\nwith sync_playwright() as p:")[0]
exec(src.replace("__file__",repr(os.path.abspath(__file__))))
_c=cenario
def cenario(): _c(); linha("posts","livre")["data"]["etapas"]["direcao"]["texto"]="Grave sentado."
cenario(); CLI=lambda: linha("clientes","c1")["data"]
with sync_playwright() as p:
    b=p.chromium.launch(); ctx=b.new_context(viewport={"width":1440,"height":950},device_scale_factor=2)
    ctx.route("**/*.supabase.co/**", handle3); ctx.route("**/api/videos/**", lambda r: r.fulfill(status=404,body=""))
    if not os.environ.get("FONTES"): ctx.route("https://fonts.googleapis.com/**", lambda r: r.fulfill(status=200, body="", content_type="text/css"))
    ctx.add_init_script(f"localStorage.setItem('sb-lqlnsbnafbccyesdaqhj-auth-token', {json.dumps(json.dumps(sess))});")
    pg=ctx.new_page(); pg.set_default_timeout(6000); errs=[]; pg.on("pageerror", lambda e: errs.append(str(e)[:300]))
    foto=lambda n: pg.screenshot(path=f"/tmp/shots/jeito-{n}.png")
    bt=lambda onde,n: onde.get_by_role("button",name=n,exact=True)
    def abrir(i="livre"):
        pg.goto(BASE+"/clientes/c1/conteudo?post="+i); d=pg.get_by_role("dialog").last; d.get_by_role("tab",name="Mídia").click(); g=pg.get_by_role("group",name="Edição do vídeo"); bt(g,"Editar de novo" if i=="feito" else "Editar vídeo").click(); w=pg.get_by_role("dialog").last; w.get_by_text("Como você quer este vídeo?").wait_for(); return w
    marcado=lambda w,n: w.get_by_role("group",name=n,exact=True).locator("[aria-pressed=true] > b").inner_text()
    # sem jeito guardado: escolhe, escreve e guarda no cliente
    w=abrir(); J=w.get_by_role("group",name="Jeito do cliente"); assert "ainda não tem um jeito guardado" in J.inner_text(); foto("vazio")
    w.get_by_role("group",name="Estilo").get_by_role("button",name="Limpa").click(); w.get_by_role("group",name="Legenda",exact=True).locator("button",has=pg.locator("b",has_text="Discreta")).click(); w.get_by_role("group",name="Gancho escrito").get_by_role("button",name="Vidro escuro").click()
    w.locator("summary",has_text="Ritmo").click(); w.get_by_role("group",name="Ritmo",exact=True).get_by_role("button",name="Calmo").click()
    w.locator("summary",has_text="Visual").click(); bt(w,"Branco").click()
    bt(J,"Guardar um jeito").click(); J.get_by_label("O que manter sempre").fill("Tom calmo"); J.get_by_label("O que não usar").fill("Zoom rápido"); foto("guardar")
    J.get_by_role("button",name="Guardar para").click(); pg.wait_for_timeout(700); e=CLI()["edicao"]; e.pop("em")
    assert e=={"estilo":"limpa","legenda":"pequena","gancho":"vidro","ritmo":"calmo","cor":"#ffffff","manter":"Tom calmo","evitar":"Zoom rápido"},e
    assert not PEDIDOS and "nome" in CLI()
    # o próximo abre com tudo marcado e o pedido leva o jeito
    w=abrir(); J=w.get_by_role("group",name="Jeito do cliente"); assert "Já está tudo marcado" in J.inner_text(),J.inner_text(); assert marcado(w,"Estilo").startswith("Limpa") and marcado(w,"Legenda").startswith("Discreta") and marcado(w,"Gancho escrito").startswith("Vidro"); foto("abre")
    w.get_by_role("group",name="Tipo de vídeo").get_by_role("button",name="Anúncio").click(); assert "Já está tudo marcado" in J.inner_text(),J.inner_text()
    # mudar só este vídeo não mexe no cliente; dá para voltar
    w.get_by_role("group",name="Estilo").get_by_role("button",name="Destaque").click(); assert "só para este vídeo" in J.inner_text(); bt(J,"Voltar ao jeito do cliente").click(); assert marcado(w,"Estilo").startswith("Limpa") and "Já está tudo marcado" in J.inner_text()
    bt(w,"Editar vídeo").click(); pg.wait_for_timeout(700); o=PEDIDOS[0]["p_opcoes"]; assert {k:o.get(k) for k in ("modelo","estilo","legenda","gancho","ritmo","cor","manter","evitar")}=={"modelo":"anuncio","estilo":"limpa","legenda":"pequena","gancho":"vidro","ritmo":"calmo","cor":"#ffffff","manter":"Tom calmo","evitar":"Zoom rápido"},o
    # estilo que pede material: com um vídeo só abre em Limpa e diz por quê; com dois, abre em Cenas reais
    cenario(); CLI()["edicao"]={"estilo":"reais","ritmo":"rapido"}; w=abrir(); assert marcado(w,"Estilo").startswith("Cenas reais")
    TAB["arquivos"]=[x for x in TAB["arquivos"] if x["id"]!="g2"]; w=abrir(); assert marcado(w,"Estilo").startswith("Limpa") and "O estilo deste cliente é Cenas reais" in w.inner_text() and bt(w,"Editar vídeo").is_enabled(); foto("sem-material")
    pg.set_viewport_size({"width":390,"height":844}); w=abrir(); bt(w,"Mudar o jeito do cliente").click(); foto("cel"); w.get_by_label("O que não usar").fill("Desenho da comida"); w.get_by_role("button",name="Guardar para").click(); pg.wait_for_timeout(600); assert CLI()["edicao"]["estilo"]=="reais" and CLI()["edicao"]["evitar"]=="Desenho da comida",CLI()["edicao"]; assert pg.evaluate("document.documentElement.scrollWidth")<=391
    print("ERRS",errs); assert not errs; print("Jeito do cliente: tudo certo"); b.close()
