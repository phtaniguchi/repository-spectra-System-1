"""Estilo do carrossel: escolher no material, trocar no ajuste e ver em Aprovações, com dados simulados (nada toca a produção).
Rode depois de iniciar o vite preview na porta 4173."""
import os
src=open(os.path.join(os.path.dirname(os.path.abspath(__file__)),"teste-ganchos.py")).read().split("G=[{")[0]
__file__=os.path.abspath(__file__); exec(src)
TAB["posts"]=[P("s1","c1","Do grão à xícara","2027-01-08",[AP,AP,AP,RA,AP]),P("s2","c1","Textos por aprovar","2027-01-09",[AP,AP,AP,RA,EA]),P("s3","c1","Post estático","2027-01-10",[AP,AP,AP,RA,AP]),P("s4","c1","Carrossel pronto","2027-01-11",[AP,AP,AP,RA,AP])]
for r in TAB["posts"]: r["data"]["formato"]="Estático" if r["id"]=="s3" else "Carrossel"; r["data"]["material"]=None
D=lambda i:linha("posts",i)["data"]
D("s1")["etapas"]["direcao"]["texto"]="Foto de perto.\nEstilo do carrossel: Caminho."
D("s4")["material"]={"fotos":[{"id":"f.png"}],"em":agora,"estilo":"cartaz"}
def foto(i,post): return {"id":i,"data":{"clienteId":"c1","postId":post,"nome":i+".png","tipo":"image/png","pasta":"A usar","assetId":i+".png","em":agora}}
TAB["arquivos"]=[foto("a1","s1"),foto("a2","s2"),foto("a3","s3")]; TAB["demandas"]=[]; TAB["marca_memoria"]=[]
TAB["aprovacoes"]=[A("n1","designer","criar_arte",{"post_id":"s4","estilo":{"id":"cartaz","nome":"Cartaz"},"artes":[{"id":"nova.png","nome":"Tela 1","formato":"4:5"}]})]
with sync_playwright() as p:
    b=p.chromium.launch(); ctx=b.new_context(viewport={"width":1440,"height":1000},device_scale_factor=2)
    ctx.route("**/*.supabase.co/**", handle2)
    ctx.route("https://fonts.googleapis.com/**", lambda r: r.fulfill(status=200, body="", content_type="text/css"))
    ctx.add_init_script(f"localStorage.setItem('sb-lqlnsbnafbccyesdaqhj-auth-token', {json.dumps(json.dumps(sess))});")
    pg=ctx.new_page(); pg.set_default_timeout(5000); errs=[]; pg.on("pageerror", lambda e: errs.append(str(e)[:300]))
    def midia(i): pg.goto(BASE+f"/clientes/c1/conteudo?post={i}"); pg.wait_for_timeout(700); pg.get_by_role("dialog").get_by_role("tab",name="Mídia").click(); pg.wait_for_timeout(300)
    g=pg.get_by_role("group",name="Estilo do carrossel"); op=lambda n:g.get_by_role("button",name=n)
    # escolher ao confirmar as fotos; a sugestão do Redator aparece, mas quem marca é a equipe
    midia("s1"); assert g.get_by_role("button").count()==7 and op("Automático").get_attribute("aria-pressed")=="true"; assert "Sugestão do Redator" in op("Caminho").inner_text() and g.inner_text().count("Sugestão")==1
    pg.wait_for_function("[...document.querySelectorAll('.ec-b img')].every(i=>i.scrollIntoView()||i.complete&&i.naturalWidth>0)")
    op("Caminho").click(); g.scroll_into_view_if_needed(); pg.wait_for_timeout(200); pg.screenshot(path="/tmp/shots/estilo-escolha.png")
    pg.get_by_role("button",name="Confirmar 1 foto").click(); pg.wait_for_timeout(500); assert D("s1")["material"]["estilo"]=="caminho"
    # a arte já foi pedida: não dá para trocar aqui sem efeito
    assert g.count()==0; t=pg.get_by_role("group",name="Confirmação do material").inner_text(); assert "Estilo: Caminho" in t and "quando a arte chegar em Aprovações" in t,t
    pg.get_by_role("button",name="Salvar conteúdo").click(); pg.wait_for_timeout(400); assert D("s1")["material"]["estilo"]=="caminho"
    # automático não grava estilo; antes de aprovar os textos ainda dá para trocar
    midia("s2"); pg.get_by_role("button",name="Confirmar 1 foto").click(); pg.wait_for_timeout(500); assert "estilo" not in D("s2")["material"]
    op("Recortes").click(); pg.get_by_role("button",name="Guardar esta escolha").click(); pg.wait_for_timeout(500); assert D("s2")["material"]["estilo"]=="recortes" and pg.get_by_role("button",name="Guardar esta escolha").count()==0
    # só carrossel tem estilo
    midia("s3"); assert g.count()==0; pg.get_by_role("button",name="Confirmar 1 foto").click(); pg.wait_for_timeout(400); assert "estilo" not in D("s3")["material"]
    # Aprovações: diz o estilo e refaz em outro, sem precisar escrever nada
    pg.goto(BASE+"/aprovacoes?post=s4"); pg.wait_for_timeout(700); d=pg.get_by_role("dialog"); d.get_by_role("tab",name="Mídia").click(); assert "Estilo do carrossel: Cartaz" in d.inner_text()
    d.get_by_role("button",name="Pedir ajuste").click(); d.get_by_text("Trocar o estilo").click(); assert "É o desta arte" in op("Cartaz").inner_text(); op("Revista").click(); g.scroll_into_view_if_needed(); pg.wait_for_timeout(300); pg.screenshot(path="/tmp/shots/estilo-ajuste.png")
    d.get_by_role("button",name="Enviar ajuste").click(); pg.wait_for_timeout(700)
    x=[r for r in TAB["demandas"] if r["tipo"]=="criar_arte"]; assert len(x)==1; e=x[0]["entrada"]; assert e["estilo"]=="revista" and "Revista" in e["ajuste_pedido"] and e["material"]["fotos"],e; assert D("s4")["material"]["estilo"]=="revista" and D("s4")["material"]["fotos"]
    pg.set_viewport_size({"width":390,"height":844}); D("s1")["material"]=None; midia("s1"); g.scroll_into_view_if_needed(); pg.wait_for_timeout(300); assert pg.evaluate("document.documentElement.scrollWidth")<=391; pg.screenshot(path="/tmp/shots/estilo-cel.png")
    print("ERRS",errs); assert not errs; print("Estilo do carrossel: tudo certo"); b.close()
