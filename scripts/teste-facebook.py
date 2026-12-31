"""Editar e apagar um post do Facebook, na janela Publicar e no acesso de demonstração, com dados simulados. Precisa do vite preview (BASE)."""
import os, sys
sys.argv=["x","/__none__"]
exec(open(os.path.join(os.path.dirname(os.path.abspath(__file__)),"teste-telas.py")).read().split("with sync_playwright() as p:")[0])
E=[e for e in TAB["meta_envios"] if e["rede"]=="facebook"][0]; E.update(status="publicado",erro=None,link="https://facebook.com/1",publicado_em=agora,legenda="Texto antigo")
MANDADO=[]; RESP={"s":200,"j":{"ok":True}}; H={"access-control-allow-origin":"*","access-control-allow-headers":"*"}
def fn(r):
    if r.request.method=="POST": MANDADO.append(json.loads(r.request.post_data))
    r.fulfill(status=RESP["s"] if r.request.method=="POST" else 200, json=RESP["j"], headers=H)
def fluxo(pg,cx,n):
    MANDADO.clear(); cx.get_by_role("button",name=n["editar"]).click(); t=cx.get_by_label(n["rotulo"]); assert t.input_value()=="Texto antigo"; s=cx.get_by_role("button",name=n["salvar"]); assert s.is_disabled()
    t.fill("Texto novo"); pg.screenshot(path=f"/tmp/shots/fb-editar-{n['k']}.png"); s.click(); pg.wait_for_timeout(300); assert MANDADO==[{"envio":E["id"],"acao":"editar","texto":"Texto novo"}],MANDADO; assert pg.get_by_text(n["ok"]).count()
    MANDADO.clear(); cx.get_by_role("button",name=n["apagar"],exact=True).click(); assert not MANDADO,"apagou sem perguntar"; pg.screenshot(path=f"/tmp/shots/fb-apagar-{n['k']}.png")
    cx.get_by_role("button",name=n["voltar"]).click(); assert not MANDADO; cx.get_by_role("button",name=n["apagar"],exact=True).click()
    RESP.update(s=502,j={"erro":"O Facebook recusou: teste"}); cx.get_by_role("button",name=n["sim"]).click(); pg.wait_for_timeout(300); assert pg.get_by_text("O Facebook recusou: teste").count(); RESP.update(s=200,j={"ok":True})
    MANDADO.clear(); cx.get_by_role("button",name=n["sim"]).click(); pg.wait_for_timeout(300); assert MANDADO[0]["acao"]=="apagar"
PT=dict(k="pt",editar="Editar texto",rotulo="Texto do post no Facebook",salvar="Salvar no Facebook",apagar="Apagar",voltar="Voltar",sim="Apagar do Facebook",ok="Texto trocado no Facebook.")
EN=dict(k="en",editar="Edit caption",rotulo="Caption on Facebook",salvar="Save to Facebook",apagar="Delete",voltar="Back",sim="Delete from Facebook",ok="Caption updated on Facebook.")
with sync_playwright() as p:
    b=p.chromium.launch(); errs=[]
    def nova(w=1280):
        c=b.new_context(viewport={"width":w,"height":900}); c.route("**/*.supabase.co/**",handle); c.route("**/functions/v1/meta-post",fn); c.add_init_script(f"localStorage.setItem('sb-lqlnsbnafbccyesdaqhj-auth-token', {json.dumps(json.dumps(sess))});")
        g=c.new_page(); g.set_default_timeout(5000); g.on("pageerror",lambda e:errs.append(str(e)[:300])); return g
    pg=nova(); pg.goto(BASE+"/clientes/c1/conteudo?post=p3"); pg.get_by_role("button",name="Ver publicações").click(); d=pg.get_by_role("dialog",name="Publicar nas redes."); d.get_by_role("button",name="Editar texto").wait_for()
    assert d.get_by_role("button",name="Editar texto").count()==1,"só o Facebook tem os botões"; fluxo(pg,d,PT)
    TAB["profiles"][0]["papel"]="demonstracao"; TAB["clientes"]=[{"id":"c1","data":{"nome":"Café Aurora (demonstração)","demonstracao":True,"demoImagens":["demo-cafe-1.jpg"]}}]
    TAB["posts"]=[r for r in TAB["posts"] if r["id"]=="p3"]; TAB["posts"][0]["data"]["etapas"]["midia"]["itens"]=[{"id":"demo-cafe-1.jpg","tipo":"image/jpeg"}]
    for w in (1280,390):
        pg=nova(w); pg.goto(BASE+"/publicar"); a=pg.locator("article"); a.get_by_role("button",name="Edit caption").wait_for(); fluxo(pg,a,EN); assert pg.evaluate("document.documentElement.scrollWidth<=innerWidth")
    assert not errs,errs; print("Facebook (telas): tudo certo"); b.close()
