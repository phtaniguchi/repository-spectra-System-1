"""Material do post, dia de gravação e logo como foto de perfil, com dados simulados. Rode com o vite preview na porta 4173."""
import sys, os
sys.argv=["x","/__none__"]
src=open(os.path.join(os.path.dirname(os.path.abspath(__file__)),"teste-telas.py")).read().split("with sync_playwright() as p:")[0]
exec(src)
reel=_pronto("r1"); d=reel["data"]; d.update(titulo="Reel dos bastidores",formato="Reels",status="Em aprovação"); d["etapas"]["midia"]={"itens":[],"status":"Rascunho"}; d["etapas"]["roteiro"]["texto"]="Cena 1: porta abre"; d["etapas"]["direcao"]["texto"]="Luz natural"
TAB["posts"].append(reel)
TAB["arquivos"].append({"id":"ar9","data":{"clienteId":"c1","postId":"r1","nome":"bastidor.png","tipo":"image/png","pasta":"A usar","assetId":"bastidor.png","em":agora}})
batimento[0]["info"]["gravacoes"]={"r1":{"pasta":"~/Spectra/Gravações/Spectra/Reel dos bastidores (a1b2c3)","videos":2}}
img={"name":"logo-novo.png","mimeType":"image/png","buffer":PNG}
with sync_playwright() as p:
    b=p.chromium.launch(); ctx=b.new_context(viewport={"width":1440,"height":950},device_scale_factor=2)
    ctx.route("**/*.supabase.co/**", handle)
    ctx.route("https://fonts.googleapis.com/**", lambda r: r.fulfill(status=200, body="", content_type="text/css"))
    ctx.add_init_script(f"localStorage.setItem('sb-lqlnsbnafbccyesdaqhj-auth-token', {json.dumps(json.dumps(sess))});")
    ctx.grant_permissions(["clipboard-read","clipboard-write"])
    pg=ctx.new_page(); pg.set_default_timeout(5000); errs=[]; pg.on("pageerror", lambda e: errs.append(str(e)[:300]))
    def ir(r): pg.goto(BASE+r); pg.wait_for_timeout(900)
    corpos=lambda parte: [json.loads(c) for u,c in CHAMADAS if parte in u and c]
    # dia de gravação
    ir("/clientes/c1/conteudo"); pg.get_by_role("tab",name="Gravação").click(); pg.wait_for_timeout(300); t=pg.inner_text("main"); assert "Reel dos bastidores" in t and "2 vídeos na pasta" in t and "Post pronto p2" not in t; pg.screenshot(path="/tmp/shots/mat-gravacao.png",full_page=True)
    pg.get_by_role("button",name="Copiar lista com roteiros").click(); pg.wait_for_timeout(200); assert "Cena 1: porta abre" in pg.evaluate("navigator.clipboard.readText()")
    # material dentro do post
    pg.get_by_role("button",name="Abrir o post").click(); d=pg.get_by_role("dialog"); d.get_by_role("tab",name="Mídia").or_(d.get_by_role("button",name="Mídia")).first.click(); m=d.get_by_label("Material deste post"); m.scroll_into_view_if_needed(); assert "Gravações/Spectra" in m.inner_text() and "em construção" in m.inner_text()
    pg.screenshot(path="/tmp/shots/mat-post.png"); m.get_by_role("button",name="Usar").click(); assert "Na mídia" in m.inner_text()
    m.locator("input[type=file]").set_input_files({**img,"name":"foto.png"}); pg.wait_for_timeout(600); a=corpos("/rest/v1/arquivos")[-1]; assert a["data"]["postId"]=="r1" and a["data"]["pasta"]=="A usar",a
    n=len(CHAMADAS); m.locator("input[type=file]").set_input_files({"name":"grande.png","mimeType":"image/png","buffer":b"0"*(26*1024*1024)}); pg.wait_for_timeout(500); assert len(CHAMADAS)==n and "passa de 25 MB" in pg.inner_text("body")
    ir("/arquivos?cliente=c1"); assert "material de post" in pg.inner_text("main").lower()
    # logo enviado vira a foto de perfil
    ir("/clientes/c1/visual"); pg.get_by_role("tab",name="Logo e elementos").or_(pg.get_by_role("button",name="Logo e elementos")).first.click(); pg.locator("label",has_text="Enviar outro arquivo de logo").locator("input").set_input_files(img); pg.wait_for_timeout(800)
    k=corpos("/rest/v1/kits_visuais")[-1]["data"]["logoId"]; c=corpos("merge_doc")[-1]; assert c["p_table"]=="clientes" and c["p_patch"]=={"fotoId":k},c; pg.screenshot(path="/tmp/shots/mat-logo.png")
    # salvar sem trocar o logo não mexe na foto
    ir("/clientes/c1/visual"); n=len(corpos("merge_doc")); pg.get_by_role("button",name="Salvar kit").first.click(); pg.wait_for_timeout(500); assert len(corpos("merge_doc"))==n
    pg.set_viewport_size({"width":390,"height":844}); ir("/clientes/c1/conteudo"); pg.get_by_role("tab",name="Gravação").click(); pg.wait_for_timeout(300); assert pg.evaluate("document.documentElement.scrollWidth")<=391; pg.screenshot(path="/tmp/shots/mat-cel.png")
    print("ERRS",errs); assert not errs; print("Material, gravação e logo: tudo certo"); b.close()
