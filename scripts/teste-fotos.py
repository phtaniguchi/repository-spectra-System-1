"""Fotos escolhidas no banco do cliente, um botão só de envio e a pasta automática de cada post, com dados simulados (nada toca a produção).
Rode depois de iniciar o vite preview na porta 4173. FOTOS=<pasta com .jpg> usa fotos de verdade nas capturas."""
import os, glob
src=open(os.path.join(os.path.dirname(os.path.abspath(__file__)),"teste-ganchos.py")).read().split("G=[{")[0]
__file__=os.path.abspath(__file__); exec(src)
reais=sorted(glob.glob(os.path.join(os.environ.get("FOTOS","/nada"),"*.jpg"))); CORES=["#6a45c9","#f2b23a","#a03871","#245f9e","#2f7d5b","#8fd0c6"]
DESC=["Fachada preta do restaurante, com o letreiro","Garçom põe uma tigela de arroz no balcão","Bandeja com arroz e travessa na varanda","Garçom de perfil levando a bandeja","Pratos com alface e tomate alinhados na cozinha","Camarão empanado de perto, com limão e molho","Mãos com luva montando um prato","Prato de peixe frito sendo finalizado"]
def F(i,**k): return {"id":f"b{i}","data":{"clienteId":"c1","nome":f"IMG_10{i}.jpg","tipo":"image/jpeg","tamanho":820000,"pasta":"Novos arquivos","assetId":f"foto-{i}.jpg","em":f"2026-12-30T10:{59-i}:00Z","olhar":{"desc":DESC[i%8],"qualidade":"boa"},**k}}
TUDO=[AP,AP,AP,RA,AP]
def cenario():
    TAB["posts"]=[P("s1","c1","Do peixe ao prato em 5 passos","2027-01-08",TUDO),P("s2","c1","Quem cozinha para você","2027-01-10",TUDO),P("s3","c1","Domingo em família","2027-01-12",TUDO),P("s4","c1","Carrossel pronto","2027-01-11",TUDO),
        P("r1","c1","Como limpamos o tilápia","2027-01-09",[AP,AP,AP,RA,RA]),P("r2","c1","Bastidores da cozinha","2027-01-15",[AP,AP,AP,RA,RA]),P("r3","c1","Roteiro ainda não aprovado","2027-01-20",[AP,EA,RA,RA,RA])]
    for r in TAB["posts"]: r["data"].update(formato="Reels" if r["id"][0]=="r" else "Estático" if r["id"]=="s3" else "Carrossel",material=None)
    D("s1")["etapas"]["roteiro"]["texto"]="Slide 1: Do peixe ao prato em 5 passos\n\nSlide 2: O peixe chega fresco todo dia\n\nSlide 3: A cozinha prepara na hora\n\nSlide 4: Vai quente para a mesa"
    D("s1")["etapas"]["direcao"]["texto"]="Fotos reais da cozinha e do salão."
    D("r1")["etapas"]["roteiro"]["texto"]="Cena 1: a faca passa rente à espinha.\n\nCena 2: o cozinheiro mostra o filé limpo.\n\nFala: “O segredo é não ter pressa.”"
    D("r1")["etapas"]["direcao"]["texto"]="Câmera de cima, luz da janela. Mãos em primeiro plano."
    D("s3")["escolha"]={"em":agora,"falta":"O post fala de família na mesa, e nenhuma foto mostra clientes. Tire uma foto de uma família almoçando no salão."}
    D("s4")["material"]={"fotos":[{"id":"foto-6.jpg","nome":"IMG_106.jpg","tipo":"image/jpeg","banco":True},{"id":"foto-7.jpg","nome":"IMG_107.jpg","tipo":"image/jpeg","banco":True}],"em":agora,"agente":"Mostram de perto as porções de que o roteiro fala."}
    TAB["arquivos"]=[F(i) for i in range(8)]+[F(8,pasta="Marca",nome="logo.jpg",olhar=None)]; TAB["marca_memoria"]=[]
    TAB["demandas"]=[{"id":"d1","agente_id":"designer","cliente_id":"c1","tipo":"escolher_fotos","titulo":"Escolher as fotos de 1 post","status":"em_producao","prioridade":"normal","tentativas":1,"criado_em":agora,"atualizado_em":agora,"criado_por":None,"entrada":{"posts":["s2"],"automatico":True}}]
    TAB["aprovacoes"]=[A("n1","designer","criar_arte",{"post_id":"s4","artes":[{"id":"foto-6.jpg","nome":"Tela 1","formato":"4:5"}]})]
D=lambda i:linha("posts",i)["data"]
cenario(); PEDIU=[]; SUBIU=[]; R2=[]
def h(route):
    r=route.request; u=r.url
    if "/storage/v1/" in u and r.method=="GET" and "foto-" in u:
        n=int(u.split("foto-")[1].split(".")[0]); c=CORES[n%6]
        return route.fulfill(content_type="image/jpeg",body=open(reais[n%len(reais)],"rb").read()) if reais else route.fulfill(content_type="image/svg+xml",body=f'<svg xmlns="http://www.w3.org/2000/svg" width="800" height="1000"><rect width="800" height="1000" fill="{c}"/><circle cx="400" cy="420" r="190" fill="#fff" opacity=".4"/></svg>')
    if "/storage/v1/" in u and r.method=="POST": SUBIU.append((u,r.post_data_buffer))
    if u.endswith("/rpc/pedir_fotos"):
        b=json.loads(r.post_data); PEDIU.append(b); return route.fulfill(json=1 if b["p_post"] else 2)
    return handle2(route)
VID="cd"*20+".mov"
def r2(r):
    m,u=r.request.method,r.request.url; R2.append(m)
    if m=="PUT": return r.fulfill(json={"partNumber":1,"etag":"e"})
    if m=="POST" and u.endswith("/api/videos"): return r.fulfill(json={"id":VID,"envio":"E","parte":8*1024*1024})
    if m=="POST": return r.fulfill(json={"ok":True,"tamanho":1})
    return r.fulfill(json={"bytes":3720000000,"videos":4})
# foto grande de verdade, para conferir que ela sai menor
GRANDE="/tmp/gravacao-grande.jpg"
with sync_playwright() as p:
    b=p.chromium.launch(); ctx=b.new_context(viewport={"width":1440,"height":1000},device_scale_factor=2)
    ctx.route("**/*.supabase.co/**",h); ctx.route("**/api/videos**",r2); ctx.route("**/api/videos/**",r2)
    ctx.route("https://fonts.googleapis.com/**", lambda r: r.fulfill(status=200, body="", content_type="text/css"))
    ctx.add_init_script(f"localStorage.setItem('sb-lqlnsbnafbccyesdaqhj-auth-token', {json.dumps(json.dumps(sess))});")
    pg=ctx.new_page(); pg.set_default_timeout(6000); errs=[]; pg.on("pageerror", lambda e: errs.append(str(e)[:300]))
    foto=lambda n,**k:pg.screenshot(path=f"/tmp/shots/fotos-{n}.png",**k)
    def ir(u): pg.goto(BASE+u); pg.wait_for_timeout(1000)
    def midia(i): ir(f"/clientes/c1/conteudo?post={i}"); d=pg.get_by_role("dialog"); d.get_by_role("tab",name="Mídia").click(); pg.wait_for_timeout(400); return d
    larg=lambda: pg.evaluate("document.documentElement.scrollWidth")
    M=pg.get_by_label("Material deste post"); FA=pg.get_by_role("group",name="Fotos da arte"); banco=pg.get_by_role("group",name="Fotos do banco do cliente")
    # um botão só de envio, no Reels e nos outros, dentro do post e na lista de gravação
    for i in ("r1","s1"): midia(i); assert M.locator("input[type=file]").count()==1,i; assert M.get_by_text("Enviar vídeos").count()==0
    midia("r1"); foto("reels")
    pg.get_by_role("button",name="Fechar janela").click(); pg.get_by_role("tab",name="Gravação").click(); pg.wait_for_timeout(300); assert pg.locator("article",has_text="tilápia").locator("input[type=file]").count()==1
    # vídeo pequeno e foto pelo mesmo botão: cada um vai para o seu lugar, e os dois ficam no post
    midia("r1"); n=len(SUBIU); M.locator("input[type=file]").set_input_files([{"name":"take 1.mov","mimeType":"video/quicktime","buffer":b"0"*3000},{"name":"mesa.png","mimeType":"image/png","buffer":PNG}]); pg.wait_for_timeout(1500)
    novos=[r["data"] for r in TAB["arquivos"] if r["data"].get("postId")=="r1"]; assert len(novos)==2 and {x.get("videoId") for x in novos}=={VID,None} and len(SUBIU)==n+1 and "PUT" in R2,novos
    midia("r1"); t=M.inner_text(); assert "take 1.mov" in t and "Material bruto · 2" in t; foto("reels-enviado")
    M.locator(".mb-video").get_by_role("button",name="Usar").click(); assert "Na mídia" in M.locator(".mb-video").inner_text(); pg.get_by_role("button",name="Salvar conteúdo").click(); pg.wait_for_timeout(500); assert D("r1")["etapas"]["midia"]["itens"][0]["id"]=="r2-"+VID
    # Arquivos: a pasta de cada Reels já existe, vazia, com o roteiro à vista
    cenario(); ir("/arquivos?cliente=c1"); past=pg.get_by_role("region",name="Pastas dos posts"); t=past.inner_text(); assert "Como limpamos o tilápia · 09/01/2027" in t and "Bastidores" in t and t.count("Falta o vídeo")==2 and "Roteiro ainda" not in t and "2 Reels esperam" in t and t.index("tilápia")<t.index("Bastidores"),t
    assert "8 fotos" in pg.inner_text(".aq-pe") and "Usada em 1 post" in pg.locator(".aq-card",has_text="IMG_106").inner_text(); foto("arquivos",full_page=True)
    past.get_by_role("button",name="tilápia").click(); pp=pg.get_by_role("region",name="Post desta pasta"); t=pp.inner_text(); assert "rente à espinha" in t and "luz da janela" in t and "Falta o vídeo" in t; assert pg.locator(".aq-hero input[type=file]").count()==0 and pp.locator("input[type=file]").count()==1; foto("pasta",full_page=True)
    pp.locator("input[type=file]").set_input_files({"name":"take 2.mov","mimeType":"video/quicktime","buffer":b"0"*3000}); pg.wait_for_timeout(1500); assert TAB["arquivos"][-1]["data"]["postId"]=="r1"
    ir("/arquivos?cliente=c1&post=r1"); assert pg.locator(".aq-card").count()==1 and "1 Reels espera" in past.inner_text() and "Falta o vídeo" not in pp.inner_text(); foto("pasta-com-video",full_page=True)
    D("r1")["titulo"]="Outro nome"; ir("/arquivos?cliente=c1&post=r1"); assert "Outro nome" in pp.inner_text() and pg.locator(".aq-card").count()==1
    # fotos da gravação de uma vez: ficam menores, vão para o banco e a escolha começa
    if not os.path.exists(GRANDE): pg.evaluate("1"); d64=pg.evaluate("()=>{const c=document.createElement('canvas');c.width=4000;c.height=3000;const x=c.getContext('2d');for(let i=0;i<3000;i++){x.fillStyle=`hsl(${i*37%360} 60% 50%)`;x.fillRect(i*131%4000,i*77%3000,90,90)}return c.toDataURL('image/jpeg',.95).split(',')[1]}"); import base64; open(GRANDE,"wb").write(base64.b64decode(d64))
    ir("/arquivos?cliente=c1"); n,k=len(SUBIU),len(PEDIU); up=pg.get_by_label("Enviar arquivos"); g=open(GRANDE,"rb").read(); up.set_input_files([{"name":"DSC_1.JPG","mimeType":"image/jpeg","buffer":g},{"name":"DSC_2.JPG","mimeType":"image/jpeg","buffer":g}]); pg.wait_for_timeout(2500)
    x=[r["data"] for r in TAB["arquivos"] if r["data"]["nome"].startswith("DSC_")]; assert len(x)==2 and all(y["tamanho"]<len(g) and y["pasta"]=="Novos arquivos" and not y.get("postId") for y in x) and len(SUBIU)==n+2,x; assert PEDIU[k:]==[{"p_cliente":"c1","p_post":None}]; assert "Procurando fotos para 2 posts" in pg.inner_text("body")
    # logo e contrato seguem como vieram, e não disparam nada
    pg.get_by_role("group",name="Pastas",exact=True).get_by_role("button",name="Marca").click(); up.set_input_files({"name":"LOGO.JPG","mimeType":"image/jpeg","buffer":g}); pg.wait_for_timeout(1200); assert TAB["arquivos"][-1]["data"]["tamanho"]==len(g) and len(PEDIU)==k+1
    # a busca acha pelo que aparece na foto
    pg.get_by_role("group",name="Pastas",exact=True).get_by_role("button",name="Todos").click(); pg.get_by_label("Buscar arquivos").fill("camarão"); assert pg.locator(".aq-card").count()==1
    # lista de posts que esperam foto: escolhendo, sem foto que combine, e o pedido de todos
    cenario(); ir("/clientes/c1/conteudo"); t=pg.inner_text(".ct-aviso >> nth=-1"); assert "2 posts esperam fotos" in t and "Escolhendo as fotos de 1 post" in t,t
    ir("/clientes/c1/conteudo?ver=material"); t=pg.inner_text(".grava"); assert "Faltou foto para este post" in t and "família almoçando" in t and "Procurando no banco" in t and "tilápia" not in t; foto("lista",full_page=True)
    k=len(PEDIU); pg.get_by_role("button",name="Escolher as fotos dos 2 posts").click(); pg.wait_for_timeout(400); assert PEDIU[k:]==[{"p_cliente":"c1","p_post":None}]
    # no post: pedir a escolha, ou marcar à mão
    midia("s1"); foto("post-esperando"); FA.get_by_role("button",name="Escolher automaticamente").click(); pg.wait_for_timeout(400); assert PEDIU[-1]=={"p_cliente":"c1","p_post":"s1"}
    FA.get_by_role("button",name="Escolher no banco").click(); assert banco.locator(".ef-grade button").count()==8; banco.get_by_label("Buscar no banco de fotos").fill("cozinha"); assert banco.locator(".ef-grade button").count()==1; banco.get_by_label("Buscar no banco de fotos").fill("")
    for i in (3,5): banco.locator(".ef-grade button").nth(i).click()
    assert "2 de até 12" in banco.inner_text(); banco.scroll_into_view_if_needed(); foto("post-escolher")
    FA.get_by_role("button",name="Confirmar 2 fotos").click(); pg.wait_for_timeout(500); m=D("s1")["material"]; assert [f["id"] for f in m["fotos"]]==["foto-3.jpg","foto-5.jpg"] and all(f["banco"] for f in m["fotos"]) and "agente" not in m,m
    assert "A arte está sendo feita" in FA.inner_text() and FA.get_by_role("button").count()==0
    midia("s3"); assert "Faltou foto" in FA.inner_text() and FA.get_by_role("button",name="Procurar de novo").count()==1; foto("post-falta")
    pg.get_by_role("button",name="Salvar conteúdo").click(); pg.wait_for_timeout(400); assert "família" in D("s3")["escolha"]["falta"],"salvar o post apagou o aviso"
    # escolhidas sozinhas: aparecem com o motivo, e trocam no ajuste, em Aprovações
    TAB["aprovacoes"]=[]; midia("s4"); t=FA.inner_text(); assert "2 fotos escolhidas no banco" in t and "Por que estas: Mostram de perto" in t; foto("post-escolhidas")
    cenario(); ir("/aprovacoes?post=s4"); d=pg.get_by_role("dialog"); d.get_by_role("tab",name="Mídia").click(); assert "Mostram de perto" in d.inner_text(); foto("aprovacao")
    d.get_by_role("button",name="Pedir ajuste").click(); d.get_by_text("Trocar as fotos").click(); assert banco.locator("[aria-pressed=true]").count()==2; banco.locator("[aria-pressed=true]").first.click(); banco.locator(".ef-grade button").nth(2).click(); assert "2 fotos escolhidas" in d.inner_text(); banco.scroll_into_view_if_needed(); pg.wait_for_timeout(300); foto("trocar")
    d.get_by_role("button",name="Enviar ajuste").click(); pg.wait_for_timeout(800); x=[r for r in TAB["demandas"] if r["tipo"]=="criar_arte"]; assert len(x)==1; e=x[0]["entrada"]; ids=[f["id"] for f in e["material"]["fotos"]]; assert ids==["foto-7.jpg","foto-2.jpg"] and "fotos que a equipe escolheu" in e["ajuste_pedido"],e; m=D("s4")["material"]; assert [f["id"] for f in m["fotos"]]==ids and "agente" not in m,m
    # ajuste comum não mexe nas fotos
    cenario(); ir("/aprovacoes?post=s4"); d.get_by_role("tab",name="Mídia").click(); d.get_by_role("button",name="Pedir ajuste").click(); d.locator("textarea").fill("Fundo claro"); d.get_by_role("button",name="Enviar ajuste").click(); pg.wait_for_timeout(800); assert D("s4")["material"]["agente"] and [r for r in TAB["demandas"] if r["tipo"]=="criar_arte"][0]["entrada"]["material"]["fotos"][0]["id"]=="foto-6.jpg"
    # banco vazio diz o que fazer
    cenario(); TAB["arquivos"]=[]; midia("s1"); assert "ainda não tem fotos no banco" in FA.inner_text() and FA.get_by_role("button").count()==0
    # celular
    cenario(); pg.set_viewport_size({"width":390,"height":844})
    for u,n in (("/arquivos?cliente=c1&post=r1","cel-pasta"),("/clientes/c1/conteudo?ver=material","cel-lista")): ir(u); assert larg()<=391,(u,larg()); foto(n,full_page=True)
    midia("s1"); FA.get_by_role("button",name="Escolher no banco").click(); assert larg()<=391; banco.scroll_into_view_if_needed(); foto("cel-escolher")
    print("ERRS",errs); assert not errs; print("Fotos e pastas: tudo certo"); b.close()
