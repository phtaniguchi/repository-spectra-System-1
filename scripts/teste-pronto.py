"""Material bruto e pronto dentro do post, vídeo editado grande e pasta do post em Arquivos, com dados simulados. Rode com o vite preview na porta 4173."""
import sys, os
sys.argv=["x","/__none__"]
src=open(os.path.join(os.path.dirname(os.path.abspath(__file__)),"teste-telas.py")).read().split("with sync_playwright() as p:")[0]
exec(src)
def P(i,t,**k):
    q=_pronto(i); q["data"].update(titulo=t,data="2027-01-30",mes="2027-01",**k); return q
arte=P("s1","Carrossel da equipe",formato="Carrossel",status="Rascunho"); arte["data"]["etapas"]["midia"]={"itens":[],"status":"Rascunho"}
reel=P("s2","Reel editado",formato="Reels",status="Rascunho"); reel["data"]["etapas"]["midia"]={"itens":[],"status":"Rascunho"}
feito=P("s3","Post aprovado")
TAB["posts"]=[arte,reel,feito]; TAB["demandas"]=[]
TAB["aprovacoes"]=[{"id":"n1","execucao_id":None,"agente_id":"designer","cliente_id":"c1","tipo":"criar_arte","titulo":"Arte","resumo":"","conteudo":{"post_id":"s1","artes":[{"id":"nova.png","nome":"Capa","formato":"4:5"}]},"checagens":[],"status":"pendente","prioridade":"normal","criado_em":agora}]
F=lambda i,post,**k: {"id":i,"data":{"clienteId":"c1","postId":post,"nome":i+".png","tipo":"image/png","pasta":"A usar","assetId":i+".png","em":agora,**k}}
TAB["arquivos"]=[F("bruta1","s3"),F("bruta2","s3"),F("fixa","s3",pastaFixa=True,pasta="Marca"),F("outra","s1")]
VID="ab"*20+".mp4"
def r2(r):
    u,m=r.request.url,r.request.method
    if m=="PUT": return r.fulfill(json={"partNumber":1,"etag":"e"})
    if m=="POST" and u.endswith("/api/videos"): return r.fulfill(json={"id":VID,"envio":"E","parte":8*1024*1024})
    if m=="POST": return r.fulfill(json={"ok":True,"tamanho":1})
    return r.fulfill(json={"bytes":0,"videos":0})
with sync_playwright() as p:
    b=p.chromium.launch(); ctx=b.new_context(viewport={"width":1440,"height":1100},device_scale_factor=2)
    ctx.route("**/*.supabase.co/**", handle); ctx.route("**/api/videos**", r2); ctx.route("**/api/videos/**", r2)
    ctx.route("https://fonts.googleapis.com/**", lambda r: r.fulfill(status=200, body="", content_type="text/css"))
    ctx.add_init_script(f"localStorage.setItem('sb-lqlnsbnafbccyesdaqhj-auth-token', {json.dumps(json.dumps(sess))});")
    pg=ctx.new_page(); pg.set_default_timeout(8000); errs=[]; pg.on("pageerror", lambda e: errs.append(str(e)[:300]))
    def abrir(i):
        pg.goto(BASE+"/clientes/c1/conteudo?post="+i); d=pg.get_by_role("dialog"); d.get_by_role("tab",name="Mídia").click(); pg.wait_for_timeout(500); return d
    pronto=lambda d: d.get_by_label("Material pronto deste post")
    # arte entregue já aparece no post, sem entrar nele
    d=abrir("s1"); assert "A arte do Designer chegou" in pronto(d).inner_text() and "nova.png" in d.locator(".previa img").get_attribute("src"); pg.screenshot(path="/tmp/shots/pronto-arte.png")
    n=len(CHAMADAS); d.get_by_role("button",name="Salvar conteúdo").click(); pg.wait_for_timeout(600); s=[c for u,c in CHAMADAS[n:] if c and "/posts" in u][-1]; assert "nova.png" not in s,s
    # vídeo editado de 60 MB sobe em pedaços e entra na mídia
    arq="/tmp/reel editado.mp4"; open(arq,"wb").write(b"0"*(60*1024*1024)); d=abrir("s2"); n=len(CHAMADAS)
    pronto(d).locator("input[type=file][multiple]").set_input_files(arq)
    for _ in range(40):
        pg.wait_for_timeout(500)
        if any(c and "merge_doc" in u for u,c in CHAMADAS[n:]): break
    pg.wait_for_timeout(300)
    m=[json.loads(c) for u,c in CHAMADAS[n:] if c and "merge_doc" in u][-1]; it=m["p_patch"]["etapas"]["midia"]["itens"]; assert m["p_id"]=="s2" and it[0]["id"]=="r2-"+VID and it[0]["tipo"]=="video/mp4",m
    a=[json.loads(c) for u,c in CHAMADAS[n:] if c and "/rest/v1/arquivos" in u][-1]["data"]; assert a["pasta"]=="Usados" and a["postId"] is None,a
    reel["data"]["etapas"]["midia"]["itens"]=it; d=abrir("s2"); assert d.locator(".previa video").get_attribute("src")=="/api/videos/"+VID; pg.screenshot(path="/tmp/shots/pronto-reel.png")
    grande="/tmp/grande.mp4"; f=open(grande,"wb"); f.truncate(301*1024*1024); f.close(); n=len(CHAMADAS); pronto(d).locator("input[type=file][multiple]").set_input_files(grande); pg.wait_for_timeout(500); assert "passa de 300 MB" in pg.inner_text("body")
    # aprovado: o bruto fica só em Arquivos, na pasta com o nome e a data
    d=abrir("s3"); t=d.inner_text(); assert "Material bruto" not in t and "2 arquivos" in t; d.get_by_role("link",name="Post aprovado · 30/01/2027").click(); pg.wait_for_timeout(900)
    assert pg.locator(".aq-card").count()==2; pastas=pg.get_by_role("region",name="Pastas dos posts"); assert "Post aprovado" not in pg.get_by_role("group",name="Pastas",exact=True).inner_text(); assert pastas.get_by_role("button",name="Excluir a pasta Post aprovado · 30/01/2027").count()==0; pg.screenshot(path="/tmp/shots/pronto-pasta.png")
    topo=pastas.get_by_role("button",name="Pastas dos posts"); topo.click(); assert topo.get_attribute("aria-expanded")=="false" and pastas.get_by_role("group").count()==0 and "Aberta agora: Post aprovado" in pastas.inner_text() and pg.locator(".aq-card").count()==2; pg.screenshot(path="/tmp/shots/pronto-recolhida.png")
    pg.reload(); pg.wait_for_timeout(900); assert topo.get_attribute("aria-expanded")=="false"; topo.click()
    n=len(CHAMADAS); pg.get_by_label("Mover bruta1.png para outra pasta").select_option("Marca"); pg.wait_for_timeout(300); assert any('"pastaFixa":true' in (c or "") for u,c in CHAMADAS[n:])
    # nome e data mudam: a pasta acompanha. Volta para ajuste: o bruto aparece também no post
    feito["data"].update(titulo="Nome novo",data="2027-02-05"); pg.goto(BASE+"/arquivos?cliente=c1"); pg.wait_for_timeout(900); assert "Nome novo · 05/02/2027" in pastas.inner_text()
    feito["data"]["etapas"]["midia"]["status"]="Ajuste"; pg.reload(); pg.wait_for_timeout(900); assert "Nome novo · 05/02/2027" in pastas.inner_text(); d=abrir("s3"); assert "Material bruto" in d.inner_text()
    pg.set_viewport_size({"width":390,"height":844}); d=abrir("s1"); assert pg.evaluate("document.documentElement.scrollWidth")<=391; pronto(d).scroll_into_view_if_needed(); pg.screenshot(path="/tmp/shots/pronto-cel.png")
    feito["data"]["etapas"]["midia"]["status"]="Aprovado"; pg.goto(BASE+"/arquivos?cliente=c1"); pg.wait_for_timeout(900); assert pg.evaluate("document.documentElement.scrollWidth")<=391; pastas.scroll_into_view_if_needed(); pg.screenshot(path="/tmp/shots/pronto-pasta-cel.png")
    print("ERRS",errs); assert not errs; print("Bruto e pronto: tudo certo"); b.close()
for x in (arq,grande): os.remove(x)
