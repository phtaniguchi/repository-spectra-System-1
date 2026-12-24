"""Telas do acesso de demonstração, com dados simulados. Rode com o vite preview na porta 4173 (ou defina BASE)."""
import os, sys
sys.argv=["x","/__none__"]
exec(open(os.path.join(os.path.dirname(os.path.abspath(__file__)),"teste-telas.py")).read().split("with sync_playwright() as p:")[0])
ADMIN=TAB["profiles"][0]; DEMO={**ADMIN,"papel":"demonstracao","nome":"Reviewer"}
IMG=["demo-cafe-1.jpg","demo-cafe-2.jpg","demo-cafe-3.jpg"]
TAB["posts"]=[r for r in TAB["posts"] if r["id"] in ("p2","p3")]
for r,i in zip(TAB["posts"],IMG): r["data"]["etapas"]["midia"]["itens"]=[{"id":i,"tipo":"image/jpeg"}]
CLI=TAB["clientes"]; FIC={"id":"c1","data":{"nome":"Café Aurora (demonstração)","status":"Pausado","tipo":"Pontual","demonstracao":True,"demoImagens":IMG}}
with sync_playwright() as p:
    b=p.chromium.launch(); errs=[]
    def abre(w,h,rota,perfis,cl):
        TAB["profiles"]=perfis; TAB["clientes"]=cl
        ctx=b.new_context(viewport={"width":w,"height":h}); ctx.route("**/*.supabase.co/**",handle)
        ctx.add_init_script(f"localStorage.setItem('sb-lqlnsbnafbccyesdaqhj-auth-token', {json.dumps(json.dumps(sess))});")
        pg=ctx.new_page(); pg.set_default_timeout(5000); pg.on("pageerror",lambda e:errs.append(str(e)[:300])); pg.goto(BASE+rota); pg.wait_for_timeout(900); return pg
    # qualquer endereço da equipe cai na demonstração, sem o menu e sem pedir tabelas internas
    for rota in ("/","/clientes","/clientes/c1/conteudo","/equipe","/aprovacoes","/crm"):
        pg=abre(1280,900,rota,[DEMO],[FIC]); assert pg.url.endswith("/redes"),(rota,pg.url); assert pg.locator(".sidebar").count()==0
    assert pg.get_by_text("HOW TO TEST").count()==1 and pg.get_by_role("button",name="Copiar link").count()==0; pg.screenshot(path="/tmp/shots/demo-redes.png",full_page=True)
    CHAMADAS.clear(); pg.get_by_role("button",name="Conectar pelo Facebook").click(); pg.wait_for_timeout(300)
    c=[json.loads(x) for u,x in CHAMADAS if "meta_iniciar" in u][0]; assert c["p_retorno"]=="/redes" and c["p_cliente"]=="c1"
    pg=abre(1280,900,"/publicar",[DEMO],[FIC]); assert pg.locator("article").count()==2 and pg.locator("article img").first.evaluate("i=>i.naturalWidth")==1080
    pg.screenshot(path="/tmp/shots/demo-publicar.png",full_page=True)
    a=pg.locator("article",has_text="Post pronto p2"); a.get_by_role("button",name="Publish").click(); CHAMADAS.clear(); pg.get_by_role("dialog").get_by_role("button",name="Publish").click(); pg.wait_for_timeout(300)
    assert [json.loads(x) for u,x in CHAMADAS if "demo_publicar" in u]==[{"p_post":"p2","p_conexoes":["mc1"]}],CHAMADAS
    assert pg.locator("article",has_text="Post pronto p3").get_by_role("button",name="Edit").is_disabled()
    pg.get_by_role("button",name="New post").click(); d=pg.get_by_role("dialog"); assert d.get_by_role("button",name="Save").is_disabled()
    d.get_by_label("Title (internal)").fill("Test"); d.get_by_label("Caption").fill("Hello"); d.get_by_label("Image 2").check(); pg.screenshot(path="/tmp/shots/demo-novo.png"); CHAMADAS.clear(); d.get_by_role("button",name="Save").click(); pg.wait_for_timeout(300)
    assert [json.loads(x) for u,x in CHAMADAS if "demo_salvar_post" in u]==[{"p_id":None,"p_titulo":"Test","p_legenda":"Hello","p_imagem":IMG[1]}],CHAMADAS
    pg=abre(390,844,"/publicar",[DEMO],[FIC]); assert pg.evaluate("document.documentElement.scrollWidth<=innerWidth"),"rolagem lateral"; pg.screenshot(path="/tmp/shots/demo-cel.png",full_page=True)
    pg=abre(1280,900,"/redes",[DEMO],[]); assert pg.get_by_text("This demo access has ended").count()==1
    # Equipe: o admin libera como demonstração; quem já é demonstração não tem troca de papel
    novo={"id":"22222222-2222-2222-2222-222222222222","email":"analista@exemplo.test","nome":"Analista","papel":"pendente","suspenso":False,"permissoes":None}
    pg=abre(1280,900,"/equipe",[ADMIN,novo],CLI); CHAMADAS.clear(); pg.get_by_role("button",name="Só demonstração").click(); pg.wait_for_timeout(300); assert any("demo_liberar" in u and novo["id"] in x for u,x in CHAMADAS)
    pg=abre(1280,900,"/equipe",[ADMIN,{**novo,"papel":"demonstracao"}],CLI); assert pg.get_by_text("Demonstração: vê só o cliente fictício").count()==1 and pg.get_by_label("Papel de Analista").count()==0 and pg.get_by_role("button",name="Suspender").count()==1
    pg.screenshot(path="/tmp/shots/demo-equipe.png",full_page=True)
    assert not errs,errs; print("Acesso de demonstração (telas): tudo certo"); b.close()
