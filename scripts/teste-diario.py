"""Conteúdo diário: semana, dia, filtros, situações e meta, com dados simulados (nada toca a produção).
Rode depois de iniciar o vite preview na porta 4173 (ou defina BASE)."""
import os, datetime
exec(open(os.path.join(os.path.dirname(os.path.abspath(__file__)),"teste-aprovacoes.py")).read().split("st=lambda i:")[0])
PR="Ajuste"
def D(i,cli,titulo,data,hora,st,**k):
    r=P(i,cli,titulo,data,st); d=r["data"]; d["hora"]=hora; d.update({x:k[x] for x in ("formato","canal","publicacao") if x in k})
    if k.get("foto"): d["etapas"]["midia"]["itens"]=[{"id":f"foto-{k['foto']}.svg","nome":"arte.svg","tipo":"image/svg+xml"}]
    return r
def semana():
    TAB["posts"]=[
        D("d1","c1","Três sinais de que sua marca precisa de um novo posicionamento","2026-12-20","09:00",[AP]*5,foto=1,formato="Carrossel",publicacao="Publicado"),
        D("d2","c2","Bastidores da produção","2026-12-21","11:30",[AP]*5,foto=2,formato="Reels"),
        D("d3","c1","Enquete: qual presente você quer ganhar?","2026-12-21","18:00",[AP,AP,RA,RA,RA],canal="Stories"),
        D("d4","c2","Agenda de fim de ano","2026-12-23","10:00",[EA,EA,EA,RA,EA]),
        D("d5","c1","Feliz Natal da nossa equipe","2026-12-23","12:00",[AP,AP,AP,EA,AP],foto=3),
        D("d6","c1","Contagem regressiva","2026-12-23","19:00",[AP]*5,canal="Stories",foto=4),
        D("d7","c2","Retrospectiva do ano em cinco números","2026-12-24","10:00",[AP,AP,AP,PR,AP],formato="Carrossel",foto=5),
        D("d8","c1","Ideia para o recesso","2026-12-26","10:00",[RA]*5),
        D("d9","c1","Metas para janeiro","2026-12-29","10:00",[RA]*5)]
    TAB["aprovacoes"]=[]; TAB["demandas"]=[]
semana()
CORES=[("#f2b23a","#a03871"),("#6a45c9","#8fd0c6"),("#245f9e","#f2b23a")]
def h(route):
    r=route.request; u=r.url
    if "/storage/v1/" in u and r.method=="GET" and "foto-" in u:
        a,z=CORES[int(u.split("foto-")[1][0])%3]
        return route.fulfill(content_type="image/svg+xml",body=f'<svg xmlns="http://www.w3.org/2000/svg" width="800" height="1000"><linearGradient id="g" x2="1" y2="1"><stop stop-color="{a}"/><stop offset="1" stop-color="{z}"/></linearGradient><rect width="800" height="1000" fill="url(#g)"/><circle cx="560" cy="380" r="110" fill="#fff" opacity=".5"/><path d="M0 700L260 480 480 660 640 560 800 690V1000H0z" fill="#15131d" opacity=".35"/></svg>')
    if r.method in ("POST","PATCH","DELETE") and "/rest/v1/" in u and "/rpc/" not in u: GRAVOU.append((r.method,u))
    return handle2(route)
GRAVOU=[]
with sync_playwright() as p:
    b=p.chromium.launch(); errs=[]
    def abrir(w,alt):
        ctx=b.new_context(viewport={"width":w,"height":alt},device_scale_factor=2)
        ctx.route("**/*.supabase.co/**",h)
        ctx.add_init_script(f"localStorage.setItem('sb-lqlnsbnafbccyesdaqhj-auth-token', {json.dumps(json.dumps(sess))});")
        pg=ctx.new_page(); pg.clock.set_fixed_time(datetime.datetime(2026,12,23,15,tzinfo=datetime.timezone.utc)); pg.set_default_timeout(5000); pg.on("pageerror",lambda e:errs.append(str(e)[:300]))
        pg.goto(BASE+"/conteudo"); pg.locator(".cd-semana").wait_for(); pg.wait_for_timeout(1300)
        assert pg.evaluate("document.documentElement.scrollWidth<=innerWidth"),f"rolagem lateral em {w}px"
        return pg
    pg=abrir(1440,950); pg.screenshot(path="/tmp/shots/diario.png",full_page=True)
    cards=pg.locator(".semana-post"); col=pg.locator(".cd-col"); sits=pg.get_by_role("group",name="Filtrar por situação"); titulo=pg.locator(".cd-periodo h2")
    n=lambda s: int(sits.get_by_role("button",name=s,exact=False).locator("b").inner_text())
    assert titulo.inner_text()=="20 a 26 de dezembro 2026" and cards.count()==8 and col.count()==7
    assert [col.nth(i).locator(".semana-post").count() for i in range(7)]==[1,2,0,3,1,0,1] and col.nth(3).get_attribute("data-hoje")=="true"
    assert [n(s) for s in ("A fazer","Em produção","Em aprovação","Em ajuste","Aprovados","Publicados")]==[2,0,2,1,3,1]
    assert "3 de 7 aprovados" in pg.inner_text(".ct-progresso") and "Publicado" in cards.first.inner_text()
    assert cards.first.get_attribute("href")=="/clientes/c1/conteudo?post=d1"
    # situação, tipo e cliente
    sits.get_by_role("button",name="Em aprovação").click(); assert cards.count()==2 and "3 de 7" in pg.inner_text(".ct-progresso")
    sits.get_by_role("button",name="Publicados").click(); assert cards.count()==1
    pg.get_by_role("button",name="Limpar").click(); pg.get_by_role("tab",name="Stories").click(); assert cards.count()==2 and "1 de 3" in pg.inner_text(".ct-progresso")
    pg.get_by_role("tab",name="Tudo").click(); pg.get_by_label("Filtrar cliente").select_option("c2"); assert cards.count()==3
    pg.screenshot(path="/tmp/shots/diario-filtro.png",full_page=True); pg.get_by_role("button",name="Limpar").click(); assert cards.count()==8
    # dica das etapas não sai da tela nas pontas
    for i in (0,6):
        col.nth(i).locator(".semana-post").first.hover(); pg.wait_for_timeout(200); assert pg.evaluate("document.documentElement.scrollWidth<=innerWidth")
    # dia e setas
    col.nth(3).get_by_role("button",name="Abrir Quarta").click(); assert cards.count()==3 and titulo.inner_text()=="Quarta, 23 de dezembro 2026" and "3 de 7" in pg.inner_text(".ct-progresso")
    pg.mouse.move(5,5); pg.wait_for_timeout(300); pg.screenshot(path="/tmp/shots/diario-dia.png",full_page=True)
    pg.get_by_role("button",name="Dia anterior").click(); assert cards.count()==0 and pg.get_by_text("Sem conteúdo neste dia.").count()==1
    pg.get_by_role("button",name="Hoje",exact=True).click(); assert cards.count()==3
    pg.get_by_role("tab",name="Semana").click(); pg.get_by_role("button",name="Próxima semana").click(); assert cards.count()==1 and titulo.inner_text()=="27 de dez. a 02 de jan. 2026/2027"
    pg.get_by_role("button",name="Semana anterior").click(); assert cards.count()==8
    cards.first.click(); pg.wait_for_timeout(900); assert "/clientes/c1/conteudo" in pg.url and pg.get_by_role("dialog").count()==1
    abrir(1000,900).screenshot(path="/tmp/shots/diario-tablet.png",full_page=True)
    c=abrir(390,844); c.screenshot(path="/tmp/shots/diario-cel.png",full_page=True)
    c.get_by_role("tab",name="Dia").click(); c.wait_for_timeout(200); assert c.evaluate("document.documentElement.scrollWidth<=innerWidth"); c.screenshot(path="/tmp/shots/diario-cel-dia.png",full_page=True)
    m=abrir(1200,900); m.screenshot(path="/tmp/shots/diario-1200.png",full_page=True)
    assert m.locator(".cd-sits button").evaluate_all("x=>x.every(e=>e.scrollWidth<=e.clientWidth)"),"texto vazando dos quadros"
    assert m.locator(".cd-col .sp-corpo").evaluate_all("x=>x.every(e=>e.scrollWidth<=e.clientWidth)"),"texto vazando dos cartões"
    TAB["posts"]=[]; abrir(1440,900).screenshot(path="/tmp/shots/diario-vazio.png",full_page=True)
    assert not GRAVOU,GRAVOU
    assert not errs,errs
    b.close()
print("OK diario")
