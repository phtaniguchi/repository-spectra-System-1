"""Tela do post: publicação num lugar só, nenhum botão repetido, próximo post, arrastar mídia. Dados simulados. Rode com o vite preview na porta 4173."""
import sys, os, re
from urllib.parse import urlparse
sys.argv=["x","/__none__"]
src=open(os.path.join(os.path.dirname(os.path.abspath(__file__)),"teste-telas.py")).read().split("with sync_playwright() as p:")[0]
exec(src)
def P(i,t,dia,**k):
    q=_pronto(i); q["data"].update(titulo=t,data=f"2027-01-{dia}",hora="18:30",mes="2027-01",formato="Carrossel",**k); q["data"]["etapas"]["tema"]["texto"]=t; return q
fazer=P("t1","O que é o método","05",status="Rascunho"); fazer["data"]["etapas"]["midia"]={"itens":[],"status":"Rascunho"}
TAB["posts"]=[fazer,P("t2","Post aprovado","12"),P("t3","Último post","19",publicacao="Programação automática"),P("p3","Já saiu","26",publicacao="Publicado")]
TAB["demandas"]=[]; TAB["aprovacoes"]=[]
TAB["arquivos"]=[{"id":f"b{i}","data":{"clienteId":"c1","nome":n,"tipo":"image/png","pasta":"Marca","assetId":f"b{i}.png","em":agora}} for i,n in enumerate(["Logo principal.png","Prancha do kit.png","Tela única - Com quem você quer construir 2027.png"])]
with sync_playwright() as p:
    b=p.chromium.launch(); ctx=b.new_context(viewport={"width":1440,"height":900},device_scale_factor=2)
    ctx.route("**/*.supabase.co/**", handle)
    CORES={"b0":("#c9a227","#3b2f12"),"b1":("#dfe7f5","#6a45c9"),"b2":("#f2b23a","#b4382f"),"ar":("#2c2840","#9372d4")}
    def figura(r):
        c=CORES.get(urlparse(r.request.url).path.split("/")[-1][:2],("#ddd","#888"))
        r.fulfill(body=f'<svg xmlns="http://www.w3.org/2000/svg" width="1080" height="1350"><defs><linearGradient id="g" x2="1" y2="1"><stop stop-color="{c[0]}"/><stop offset="1" stop-color="{c[1]}"/></linearGradient></defs><rect width="100%" height="100%" fill="url(#g)"/><circle cx="540" cy="620" r="230" fill="#fff" opacity=".3"/></svg>',content_type="image/svg+xml")
    ctx.route(re.compile(r"supabase\.co/storage/v1/object/public/.*\.png"), figura)
    if not os.environ.get("FONTES"): ctx.route("https://fonts.googleapis.com/**", lambda r: r.fulfill(status=200, body="", content_type="text/css"))
    ctx.add_init_script(f"localStorage.setItem('sb-lqlnsbnafbccyesdaqhj-auth-token', {json.dumps(json.dumps(sess))});")
    pg=ctx.new_page(); pg.set_default_timeout(6000); errs=[]; pg.on("pageerror", lambda e: errs.append(str(e)[:300]))
    foto=lambda n: pg.screenshot(path=f"/tmp/shots/post-{n}.png")
    pub=lambda: pg.get_by_role("button",name="Publicação do conteúdo")
    def abrir(i): pg.goto(BASE+"/clientes/c1/conteudo?post="+i); pg.wait_for_timeout(1200); return pg.get_by_role("dialog").last
    opcao=lambda t: pg.locator(".pb-opcao",has_text=t)
    d=abrir("t1"); d.get_by_role("tab",name="Mídia").click(); foto("midia")
    for n in ("Próxima etapa","Etapa anterior","Publicar nas redes","Programar"): assert d.get_by_role("button",name=n,exact=True).count()==0,n
    # painel: Esc e clique fora fecham só ele
    pub().click(); foto("publicacao"); assert pg.locator(".pb-opcao").count()==5
    pg.keyboard.press("Escape"); assert pg.locator(".pb-painel").count()==0 and d.is_visible()
    pub().click(); pg.mouse.click(5,5); assert pg.locator(".pb-painel").count()==0 and d.is_visible()
    # data, hora e manual ficam no post depois de salvar
    pub().click(); pg.get_by_label("Data do conteúdo").fill("2027-01-08"); pg.get_by_label("Horário do conteúdo").fill("09:15"); opcao("Programação manual").click()
    assert "Programação manual" in pub().inner_text() and "08 de jan. · 09:15" in pub().inner_text(), pub().inner_text()
    # biblioteca e arrastar
    d.get_by_role("button",name="Usar Prancha do kit.png na mídia").click(); assert d.get_by_role("button",name="Usar Prancha do kit.png na mídia").count()==0
    dt=pg.evaluate_handle("()=>{const t=new DataTransfer();t.items.add(new File([new Uint8Array(9)],'solta.png',{type:'image/png'}));return t}")
    pg.locator(".empty.solta").dispatch_event("drop",{"dataTransfer":dt}); pg.wait_for_timeout(900); assert d.get_by_role("button",name="Remover mídia").count()==2
    CHAMADAS.clear(); d.get_by_role("button",name="Salvar conteúdo").click(); pg.wait_for_timeout(700)
    g=[c for u,c in CHAMADAS if c and "/posts" in u][-1]; assert '"publicacao":"Programação manual"' in g and "2027-01-08" in g and "09:15" in g, g
    # aprovado: o botão de publicação chama, e abre a janela sem perguntar o modo de novo
    d=abrir("t2"); assert pg.locator(".pb-botao.chamar").count()==1 and d.get_by_role("button",name="Enviar para aprovação").is_disabled(); foto("aprovado")
    pub().click(); opcao("Publicar agora").click(); pg.wait_for_timeout(700); assert pg.get_by_role("dialog",name="Publicar nas redes.").is_visible()
    # programado: travado, com um só caminho para cancelar; já saiu: dá para ver a publicação
    d=abrir("t3"); assert pub().count()==0 and d.get_by_role("button",name="Ver ou cancelar").count()==1; foto("programado")
    d=abrir("p3"); d.get_by_role("button",name="Ver publicações").click(); pg.wait_for_timeout(500); assert "Ver o post" in pg.get_by_role("dialog",name="Publicar nas redes.").inner_text()
    # próximo post: salva e troca; no último não existe
    prox=lambda: pg.get_by_role("button",name="Salvar e abrir o próximo conteúdo")
    def calendario(t):
        pg.goto(BASE+"/clientes/c1/conteudo"); pg.get_by_label("Ano do calendário").select_option("2027"); pg.get_by_label("Mês do calendário").select_option("1"); pg.locator(".semana-post",has_text=t).first.click(); pg.wait_for_timeout(500)
    calendario("O que é o método"); foto("proximo"); assert prox().count()==1; prox().click(); pg.wait_for_timeout(900); assert "Post aprovado" in pg.locator(".post-topo h2").inner_text()
    calendario("Já saiu"); assert prox().count()==0
    # ferramentas
    d=abrir("t1"); d.get_by_role("button",name="Formato e redes").click(); foto("formato"); d.get_by_role("button",name="Fechar painel lateral").click(); d.get_by_role("tab",name="Mídia").click(); pg.mouse.move(700,500); pg.mouse.wheel(0,900); pg.wait_for_timeout(300); foto("rolado")
    pg.set_viewport_size({"width":390,"height":844}); d=abrir("t1"); d.get_by_role("tab",name="Mídia").click(); foto("cel"); pub().click(); pg.wait_for_timeout(200); foto("cel-publicacao"); pg.keyboard.press("Escape")
    pg.get_by_role("button",name="Salvar conteúdo").scroll_into_view_if_needed(); foto("cel-fim"); assert pg.evaluate("document.documentElement.scrollWidth")<=391 and pg.evaluate("document.querySelector('.modal').scrollWidth<=document.querySelector('.modal').clientWidth")
    print("ERRS",errs); assert not errs; print("Tela do post: tudo certo"); b.close()
