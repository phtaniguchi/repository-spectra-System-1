"""Fluxo "Publicar nas redes" com dados simulados. Rode depois de iniciar o vite preview na porta 4173."""
import sys, os
sys.argv=["x","/__none__"]
src=open(os.path.join(os.path.dirname(os.path.abspath(__file__)),"teste-telas.py")).read().split("with sync_playwright() as p:")[0]
exec(src)
with sync_playwright() as p:
    b=p.chromium.launch(); ctx=b.new_context(viewport={"width":1440,"height":1000})
    ctx.route("**/*.supabase.co/**", handle)
    ctx.route("https://fonts.googleapis.com/**", lambda r: r.fulfill(status=200, body="", content_type="text/css"))
    ctx.add_init_script(f"localStorage.setItem('sb-lqlnsbnafbccyesdaqhj-auth-token', {json.dumps(json.dumps(sess))});")
    pg=ctx.new_page(); errs=[]
    pg.on("pageerror", lambda e: errs.append(str(e)[:300]))
    def abrir(post):
        pg.goto(BASE+"/clientes/c1/conteudo?post="+post); pg.wait_for_timeout(900)
        if post=="p3": pg.get_by_role("button", name="Ver publicações").click()
        else: pg.get_by_role("button", name="Publicação do conteúdo").click(); pg.locator(".pb-opcao", has_text="Programação automática").click()
        pg.wait_for_timeout(900)
        return pg.get_by_role("dialog", name="Publicar nas redes.")
    # rascunho: não deixa publicar e diz o que falta
    d=abrir("p1"); assert "Aprovar: Tema" in d.inner_text(); assert d.get_by_role("button", name="Enviar para revisão").is_disabled(); pg.screenshot(path="/tmp/shots/publicar-rascunho.png")
    # digitar no post não perde o foco
    pg.keyboard.press("Escape"); tema=pg.get_by_label("Tema do conteúdo *"); tema.click(); pg.keyboard.press("End"); pg.keyboard.type("abc"); assert tema.input_value().endswith("abc"), tema.input_value()
    # pronto: converte para JPEG e pede
    d=abrir("p2"); pg.screenshot(path="/tmp/shots/publicar-pronto.png"); CHAMADAS.clear()
    d.get_by_role("button", name="Enviar para revisão").click(); pg.wait_for_timeout(2500)
    corpo=[json.loads(c) for u,c in CHAMADAS if "publicacao_pedir" in u]; assert len(corpo)==1, CHAMADAS
    assert corpo[0]["p_conexoes"]==["mc1"] and corpo[0]["p_midias"][0]["tipo"]=="image/jpeg" and corpo[0]["p_midias"][0]["id"].endswith(".jpg") and corpo[0]["p_quando"], corpo
    # pelo menu do post: programar com data que já passou pede outra, e a data nova vai para o post e para o pedido
    x=[r for r in TAB["posts"] if r["id"]=="p2"][0]["data"]; x["data"]="2026-12-07"
    def menu(op):
        pg.goto(BASE+"/clientes/c1/conteudo?post=p2"); pg.get_by_role("button", name="Publicação do conteúdo").click(); pg.locator(".pb-opcao", has_text=op).click(); pg.wait_for_timeout(900); return pg.get_by_role("dialog", name="Publicar nas redes.")
    d=menu("Programação automática"); assert "já passou" in d.inner_text(); ev=d.get_by_role("button", name="Enviar para revisão"); assert ev.is_disabled(); pg.screenshot(path="/tmp/shots/publicar-menu.png")
    d.get_by_label("Dia da publicação").fill(_amanha); d.get_by_label("Horário da publicação").fill("18:30"); assert ev.is_enabled(); CHAMADAS.clear(); ev.click(); pg.wait_for_timeout(2500)
    c=[json.loads(c) for u,c in CHAMADAS if "publicacao_pedir" in u]; assert len(c)==1 and c[0]["p_quando"]==_amanha+"T21:30:00.000Z", c
    m=[json.loads(c)["p_patch"] for u,c in CHAMADAS if "merge_doc" in u]; assert {"data":_amanha,"hora":"18:30","mes":_amanha[:7]} in m, m
    d=menu("Publicar agora"); assert "Publicar agora, assim que você aprovar na fila" in d.inner_text() and d.locator("input[type=radio]").count()==0; CHAMADAS.clear(); d.get_by_role("button", name="Enviar para revisão").click(); pg.wait_for_timeout(2500)
    c=[json.loads(c) for u,c in CHAMADAS if "publicacao_pedir" in u]; assert len(c)==1 and c[0]["p_quando"] is None, c
    pg.goto(BASE+"/clientes/c1/conteudo?post=p2"); pg.wait_for_timeout(900); pg.screenshot(path="/tmp/shots/publicar-post.png"); x["data"]=_amanha
    # prazo de 15 minutos: a janela diz até quando pode sair, e avisa quando o último pedido perdeu o horário
    d=menu("Programação automática"); d.get_by_label("Dia da publicação").fill(_amanha); d.get_by_label("Horário da publicação").fill("18:30"); assert "só sai até 18:45" in d.inner_text(), d.inner_text()
    TAB["meta_envios"].append({**TAB["meta_envios"][0],"id":"env","grupo":"gv","post_id":"p2","status":"cancelado","link":None,"publicado_em":None,"vencido_em":agora,"limite":agora,"erro":"Passou de 15 minutos do horário marcado e o post não saiu. Escolha outro horário."})
    d=menu("Programação automática"); assert "Este post não saiu" in d.inner_text(); d.get_by_label("Horário da publicação").fill("18:30"); d.screenshot(path="/tmp/shots/publicar-prazo.png"); TAB["meta_envios"].pop()
    # já publicado / com erro
    d=abrir("p3"); t=d.inner_text(); assert "Ver o post" in t and "Tentar de novo" in t; assert d.get_by_role("button", name="Enviar para revisão").is_disabled(); pg.screenshot(path="/tmp/shots/publicar-situacao.png")
    # fila de aprovação
    pg.goto(BASE+"/aprovacoes"); a=pg.locator("article", has_text="Publicar: Post pronto"); a.wait_for(); assert "Ao aprovar, o post fica agendado" in a.inner_text() and "Aprove até 10:15" in a.inner_text() and "Pedir ajuste" not in a.inner_text()
    a.screenshot(path="/tmp/shots/publicar-fila.png"); CHAMADAS.clear(); a.get_by_role("button", name="Aprovar e publicar").click(); pg.wait_for_timeout(800)
    assert any("/aprovacoes" in u and '"aprovado"' in (c or "") for u,c in CHAMADAS), CHAMADAS
    print("ERRS", errs); assert not errs; print("Publicar nas redes: tudo certo"); b.close()
