"""Fotos do post antes da arte, com dados simulados. Rode com o vite preview na porta 4173."""
import sys, os
sys.argv=["x","/__none__"]
src=open(os.path.join(os.path.dirname(os.path.abspath(__file__)),"teste-telas.py")).read().split("with sync_playwright() as p:")[0]
exec(src)
def sem_midia(i,titulo,**k):
    q=_pronto(i); d=q["data"]; d.update(titulo=titulo,status="Rascunho",**k); d["etapas"]["midia"]={"itens":[],"status":"Rascunho"}; d["etapas"]["roteiro"]["texto"]="Slide 1: antes de tudo"; d["etapas"]["direcao"]["texto"]="Foto da equipe na mesa"; return q
TAB["posts"]+=[sem_midia("m1","Carrossel da equipe",formato="Carrossel"),sem_midia("m2","Reel qualquer",formato="Reels"),sem_midia("m3","Já confirmado",material={"fotos":[{"id":"x.png"}],"em":agora})]
def foto(i,post): return {"id":i,"data":{"clienteId":"c1","postId":post,"nome":i+".png","tipo":"image/png","pasta":"A usar","assetId":i+".png","em":agora}}
TAB["arquivos"]+=[foto("x","m3")]
with sync_playwright() as p:
    b=p.chromium.launch(); ctx=b.new_context(viewport={"width":1440,"height":950},device_scale_factor=2)
    ctx.route("**/*.supabase.co/**", handle)
    ctx.route("https://fonts.googleapis.com/**", lambda r: r.fulfill(status=200, body="", content_type="text/css"))
    ctx.add_init_script(f"localStorage.setItem('sb-lqlnsbnafbccyesdaqhj-auth-token', {json.dumps(json.dumps(sess))});")
    pg=ctx.new_page(); pg.set_default_timeout(5000); errs=[]; pg.on("pageerror", lambda e: errs.append(str(e)[:300]))
    def ir(): pg.goto(BASE+"/clientes/c1/conteudo"); pg.wait_for_timeout(900)
    ir(); assert "1 post espera fotos" in pg.inner_text("main"); pg.get_by_role("button",name="Ver material").click(); pg.wait_for_timeout(300)
    t=pg.inner_text("main"); assert "Carrossel da equipe" in t and "Slide 1" in t and "Foto da equipe na mesa" in t and "Reel qualquer" not in t and "Já confirmado" not in t,t
    g=pg.get_by_role("group",name="Fotos da arte"); assert "começa quando este post tiver fotos" in g.inner_text() and g.get_by_role("button",name="Confirmar").count()==0,g.inner_text()
    pg.screenshot(path="/tmp/shots/arte-material-vazio.png")
    TAB["arquivos"]+=[foto("f1","m1"),foto("f2","m1")]; ir(); pg.get_by_role("tab",name="Material").click(); pg.wait_for_timeout(300)
    pg.locator("section.grava").screenshot(path="/tmp/shots/arte-material.png"); n=len(CHAMADAS); g.get_by_role("button",name="Confirmar 2 fotos").click(); pg.wait_for_timeout(500)
    m=[json.loads(c) for u,c in CHAMADAS[n:] if c and "merge_doc" in u][-1]; assert m["p_id"]=="m1" and [f["id"] for f in m["p_patch"]["material"]["fotos"]]==["f1.png","f2.png"],m
    # salvar o post não apaga a confirmação; foto nova pede confirmação de novo
    pg.goto(BASE+"/clientes/c1/conteudo?post=m3"); d=pg.get_by_role("dialog"); d.get_by_role("tab",name="Mídia").click(); assert "Confirmado: 1 foto" in d.inner_text()
    n=len(CHAMADAS); d.get_by_role("button",name="Salvar").first.click(); pg.wait_for_timeout(500); s=[c for u,c in CHAMADAS[n:] if c and "/posts" in u][-1]; assert "x.png" in s,s
    TAB["arquivos"].append(foto("y","m3")); pg.goto(BASE+"/clientes/c1/conteudo?post=m3"); pg.wait_for_timeout(600); d.get_by_role("tab",name="Mídia").click(); assert "mudaram depois" in d.inner_text() and d.get_by_role("button",name="Confirmar 2 fotos").count()==1
    pg.set_viewport_size({"width":390,"height":844}); ir(); pg.get_by_role("button",name="Ver material").click(); pg.wait_for_timeout(300); assert pg.evaluate("document.documentElement.scrollWidth")<=391; pg.screenshot(path="/tmp/shots/arte-material-cel.png")
    print("ERRS",errs); assert not errs; print("Material antes da arte: tudo certo"); b.close()
