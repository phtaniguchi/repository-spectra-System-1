"""Arquivos: pastas, busca, envio, mover, portal, renomear, excluir e captações, com dados simulados (nada toca a produção).
Rode depois de iniciar o vite preview na porta 4173 (ou defina BASE)."""
import os
exec(open(os.path.join(os.path.dirname(os.path.abspath(__file__)),"teste-aprovacoes.py")).read().split("st=lambda i:")[0])
def F(i,nome,tipo,pasta,tam,**k): return {"id":f"f{i}","data":{"clienteId":"c1","nome":nome,"tipo":tipo,"pasta":pasta,"tamanho":tam,"em":f"2026-12-{23-i:02d}T14:30:00Z",**({"assetId":f"foto-{i}.svg"} if "videoId" not in k else {}),**k}}
TAB["arquivos"]=[
    F(1,"fachada-da-loja.jpg","image/jpeg","Novos arquivos",3400000),
    F(2,"bastidores-gravacao-dezembro.mov","video/quicktime","A usar",1240000000,videoId="v1.mov",url="/api/videos/v1.mov",postId="p1"),
    F(3,"equipe-reuniao-de-pauta.png","image/png","A usar",5100000,portal=True),
    F(4,"contrato-de-prestacao-de-servicos-assinado-versao-final.pdf","application/pdf","Contratos",820000),
    F(5,"logo-principal.png","image/png","Marca",240000,portal=True),
    F(6,"locucao-natal.mp3","audio/mpeg","Campanha de Natal",2900000),
    F(7,"produto-em-destaque.jpg","image/jpeg","Novos arquivos",4200000)]
TAB["config"]=[{"id":"pastas-c1","data":{"clienteId":"c1","pastas":["Campanha de Natal"]}}]
CAP=lambda i,n,b,e,s: {"id":i,"data":{"clienteId":"c1","nome":n,"brutos":b,"editados":e,"status":s,"em":agora}}
TAB["captacoes"]=[CAP("k1","Gravação de janeiro",[{"id":"a.mov","nome":"abertura-tomada-1.mov","tipo":"video/quicktime"},{"id":"b.jpg","nome":"making-of.jpg","tipo":"image/jpeg"}],[{"id":"c.mp4","nome":"abertura-editada.mp4","tipo":"video/mp4"}],"Com o editor"),CAP("k2","Fotos da fachada",[],[],"Organizando")]
CORES=[("#f2b23a","#a03871"),("#6a45c9","#8fd0c6"),("#245f9e","#f2b23a")]
MUD=[]
def h(route):
    r=route.request; u=r.url
    if "/storage/v1/" in u and r.method=="GET" and "foto-" in u:
        a,z=CORES[int(u.split("foto-")[1][0])%3]
        return route.fulfill(content_type="image/svg+xml",body=f'<svg xmlns="http://www.w3.org/2000/svg" width="800" height="500"><linearGradient id="g" x2="1" y2="1"><stop stop-color="{a}"/><stop offset="1" stop-color="{z}"/></linearGradient><rect width="800" height="500" fill="url(#g)"/><circle cx="600" cy="170" r="80" fill="#fff" opacity=".5"/><path d="M0 420L260 250 480 400 640 310 800 430V500H0z" fill="#15131d" opacity=".35"/></svg>')
    if r.method in ("POST","PATCH","DELETE") and ("/rest/v1/" in u or "/storage/v1/" in u):
        try: corpo=r.post_data or ""
        except Exception: corpo=""
        MUD.append((r.method,u,corpo))
    return handle2(route)
ult=lambda t:[c for _,u,c in MUD if t in u or t in c][-1]
with sync_playwright() as p:
    b=p.chromium.launch(); errs=[]
    def abrir(w,alt,url="/arquivos?cliente=c1"):
        ctx=b.new_context(viewport={"width":w,"height":alt},device_scale_factor=2)
        ctx.route("**/*.supabase.co/**",h)
        ctx.route("**/api/videos",lambda r:r.fulfill(json={"bytes":3720000000,"videos":4}))
        ctx.add_init_script(f"localStorage.setItem('sb-lqlnsbnafbccyesdaqhj-auth-token', {json.dumps(json.dumps(sess))});")
        pg=ctx.new_page(); pg.set_default_timeout(5000); pg.on("pageerror",lambda e:errs.append(str(e)[:300]))
        pg.goto(BASE+url); pg.get_by_text("Escolha o cliente").wait_for(); pg.wait_for_timeout(1300)
        assert pg.evaluate("document.documentElement.scrollWidth<=innerWidth"),f"rolagem lateral em {w}px"
        return pg
    pg=abrir(1440,950); pg.screenshot(path="/tmp/shots/arquivos.png",full_page=True)
    cards=pg.locator(".aq-card"); pastas=pg.get_by_role("group",name="Pastas"); busca=pg.get_by_label("Buscar arquivos")
    assert cards.count()==7 and "fachada-da-loja.jpg" in cards.first.inner_text() and "3,7 GB" in pg.inner_text(".aq-espaco")
    assert cards.nth(1).get_by_role("link",name="Material de post").get_attribute("href")=="/clientes/c1/conteudo?post=p1"
    assert cards.nth(1).get_by_role("link",name="Baixar").get_attribute("href")=="/api/videos/v1.mov?baixar"
    assert cards.nth(3).get_by_role("link",name="Baixar").get_attribute("download").endswith(".pdf")
    # pastas e busca
    pastas.get_by_role("button",name="Novos arquivos").click(); assert cards.count()==2 and "2 esperando pasta" in pastas.inner_text()
    pastas.get_by_role("button",name="Usados").click(); assert cards.count()==0 and pg.get_by_text("Nenhum arquivo aqui ainda.").count()==1
    pastas.get_by_role("button",name="Todos").click(); busca.fill("LOGO"); assert cards.count()==1
    busca.fill("zzz"); pg.get_by_role("button",name="Limpar busca").click(); assert cards.count()==7
    # mover, portal e renomear
    pg.get_by_label("Mover fachada-da-loja.jpg para outra pasta").select_option("Marca"); pg.wait_for_timeout(300); assert '"pasta":"Marca"' in ult("merge_doc")
    cards.first.locator(".chave").click(); pg.wait_for_timeout(300); assert '"portal":true' in ult("merge_doc")
    cards.first.get_by_role("button",name="Renomear").click(); j=pg.get_by_role("dialog"); j.get_by_label("Nome").fill("fachada.jpg"); j.get_by_role("button",name="Salvar").click(); pg.wait_for_timeout(300); assert '"nome":"fachada.jpg"' in ult("merge_doc")
    # envio vai para a pasta aberta
    pastas.get_by_role("button",name="Contratos").click(); assert "vai para Contratos" in pg.inner_text(".aq-hero")
    pg.get_by_label("Enviar arquivos").set_input_files({"name":"novo.png","mimeType":"image/png","buffer":PNG}); pg.wait_for_timeout(700)
    assert '"nome":"novo.png"' in ult("/rest/v1/arquivos") and '"pasta":"Contratos"' in ult("/rest/v1/arquivos")
    k=pg.locator(".aq-previa").evaluate_all("x=>x.map(e=>Math.round(e.offsetHeight/e.offsetWidth*100))"); assert set(k)=={62} or set(k)=={63},f"imagem em pé esticou a prévia: {k}"
    # pasta nova e pasta criada pela equipe
    pastas.get_by_role("button",name="Nova pasta").click(); j.get_by_label("Nome da pasta").fill("marca"); j.get_by_role("button",name="Salvar").click(); assert j.count()==1,"aceitou nome repetido"
    j.get_by_label("Nome da pasta").fill("Verão"); j.get_by_role("button",name="Salvar").click(); pg.wait_for_timeout(300); assert "Verão" in ult("/rest/v1/config") and "Campanha de Natal" in ult("/rest/v1/config")
    assert pastas.get_by_role("button",name="Excluir a pasta Marca").count()==0
    pastas.get_by_role("button",name="Excluir a pasta Campanha de Natal").click(); assert "não é apagado" in j.inner_text(); j.get_by_role("button",name="Cancelar").click()
    # seleção em lote e exclusão pedem confirmação
    pastas.get_by_role("button",name="Todos").click(); pg.get_by_label("Selecionar itens exibidos").check(); assert "itens selecionados" in pg.inner_text(".bulkbar")
    pg.wait_for_timeout(3800); pg.evaluate("scrollTo(0,420)"); pg.wait_for_timeout(200); pg.screenshot(path="/tmp/shots/arquivos-lote.png")
    pg.get_by_role("button",name="Limpar seleção").click(); assert pg.locator(".bulkbar").count()==0
    n=len(MUD); pg.get_by_role("button",name="Excluir logo-principal.png").click(); assert "Excluir 1 arquivo" in j.inner_text() and len(MUD)==n
    j.get_by_role("button",name="Excluir",exact=True).click(); pg.wait_for_timeout(400); assert any("foto-5" in u+c for _,u,c in MUD[n:]) and any("f5" in u+c for _,u,c in MUD[n:]),MUD[n:]
    # captações
    pg.wait_for_timeout(3600); pg.get_by_role("tab",name="Captações").click(); pg.wait_for_timeout(200); assert pg.locator(".aq-cap").count()==2
    pg.screenshot(path="/tmp/shots/arquivos-captacoes.png",full_page=True)
    assert pg.get_by_role("button",name="Excluir a pasta de captação Gravação de janeiro").is_disabled() and pg.get_by_role("button",name="Excluir a pasta de captação Fotos da fachada").is_enabled()
    pg.get_by_label("Situação da captação").nth(1).select_option("Em revisão"); pg.wait_for_timeout(300); assert '"status":"Em revisão"' in ult("merge_doc")
    pg.get_by_label("Enviar brutos para Fotos da fachada").set_input_files({"name":"bruto.png","mimeType":"image/png","buffer":PNG}); pg.wait_for_timeout(700); assert '"brutos"' in ult("merge_doc") and "bruto.png" in ult("merge_doc")
    abrir(900,1000).screenshot(path="/tmp/shots/arquivos-tablet.png",full_page=True)
    c=abrir(390,844); c.screenshot(path="/tmp/shots/arquivos-cel.png",full_page=True); c.get_by_role("tab",name="Captações").click(); c.wait_for_timeout(200); assert c.evaluate("document.documentElement.scrollWidth<=innerWidth"); c.screenshot(path="/tmp/shots/arquivos-cel-captacoes.png",full_page=True)
    abrir(1440,900,"/arquivos").screenshot(path="/tmp/shots/arquivos-sem-cliente.png",full_page=True)
    TAB["arquivos"]=[]; TAB["captacoes"]=[]; abrir(1440,900).screenshot(path="/tmp/shots/arquivos-vazia.png",full_page=True)
    assert not errs,errs
    b.close()
print("OK arquivos")
