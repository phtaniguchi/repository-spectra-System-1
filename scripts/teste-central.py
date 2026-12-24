"""Central criativa: criar, enviar arquivo, buscar, filtrar, editar, liberar no portal e excluir, com dados simulados (nada toca a produção).
Rode depois de iniciar o vite preview na porta 4173 (ou defina BASE)."""
import os
exec(open(os.path.join(os.path.dirname(os.path.abspath(__file__)),"teste-aprovacoes.py")).read().split("st=lambda i:")[0])
def I(i,tipo,titulo,**k): return {"id":f"i{i}","data":{"clienteId":"c1","tipo":tipo,"titulo":titulo,"em":f"2026-12-{23-i:02d}T14:30:00Z",**k}}
ITENS=[
    I(1,"Ideia","Bastidores de uma segunda-feira na agência",texto="Mostrar a reunião de pauta, o café e a primeira gravação da semana. Terminar com a pergunta: como começa a sua segunda?",tags=["bastidores","reels"],portal=True),
    I(2,"Upload","fachada-loja.jpg",arquivos=[{"id":"foto-a.svg","nome":"fachada-loja.jpg","tipo":"image/jpeg"}]),
    I(3,"Referência","Carrossel com passo a passo numerado",texto="Gostei do ritmo: uma ação por tela, número grande e bastante respiro.",url="https://www.exemplo.com/posts/carrossel-passo-a-passo",tags=["carrossel","layout"],usadoEmPost="p1"),
    I(4,"Moodboard","Verão no interior",texto="Luz de fim de tarde, tons quentes, gente de verdade.",arquivos=[{"id":"foto-b.svg","nome":"verao.png","tipo":"image/png"}],tags=["verão","campanha"]),
    I(5,"Documento","Roteiro da campanha de janeiro",texto="Volta às aulas: três semanas, uma oferta por semana.",arquivos=[{"id":"campanha.pdf","nome":"campanha-janeiro-versao-final.pdf","tipo":"application/pdf"}],portal=True),
    I(6,"Mural","Perguntas que os clientes mais fazem",texto="Quanto custa anunciar?\nEm quanto tempo aparece resultado?\nPreciso gravar toda semana?",tags=["dúvidas","série"])]
TAB["criativo"]=ITENS
MUD=[]
def h(route):
    r=route.request; u=r.url
    if "/storage/v1/" in u and r.method=="GET" and "foto-" in u:
        a,z=("#f2b23a","#a03871") if "foto-b" in u else ("#6a45c9","#8fd0c6")
        return route.fulfill(content_type="image/svg+xml",body=f'<svg xmlns="http://www.w3.org/2000/svg" width="800" height="500"><linearGradient id="g" x2="1" y2="1"><stop stop-color="{a}"/><stop offset="1" stop-color="{z}"/></linearGradient><rect width="800" height="500" fill="url(#g)"/><circle cx="600" cy="170" r="80" fill="#fff" opacity=".5"/><path d="M0 420L260 250 480 400 640 310 800 430V500H0z" fill="#15131d" opacity=".35"/></svg>')
    if "/rest/v1/" in u and r.method in ("POST","PATCH","DELETE") and ("criativo" in u or "criativo" in (r.post_data or "")):
        MUD.append((r.method,u,r.post_data or "")); return route.fulfill(json=[],status=201)
    return handle2(route)
with sync_playwright() as p:
    b=p.chromium.launch(); errs=[]
    def abrir(w,alt):
        ctx=b.new_context(viewport={"width":w,"height":alt},device_scale_factor=2)
        ctx.route("**/*.supabase.co/**", h)
        ctx.add_init_script(f"localStorage.setItem('sb-lqlnsbnafbccyesdaqhj-auth-token', {json.dumps(json.dumps(sess))});")
        pg=ctx.new_page(); pg.set_default_timeout(5000); pg.on("pageerror", lambda e: errs.append(str(e)[:300]))
        pg.goto(BASE+"/clientes/c1/central"); pg.wait_for_timeout(1500)
        assert pg.evaluate("document.documentElement.scrollWidth<=innerWidth"), f"rolagem lateral em {w}px"
        return pg
    pg=abrir(1440,950); pg.screenshot(path="/tmp/shots/central.png",full_page=True)
    cards=pg.locator(".mu-card"); criar=pg.get_by_role("group",name="Adicionar à central criativa"); filtrar=pg.get_by_role("group",name="Filtrar por tipo")
    assert cards.count()==6 and "Bastidores" in cards.first.inner_text()
    # filtro e busca
    filtrar.get_by_role("button",name="Documento").click(); assert cards.count()==1
    pg.get_by_label("Buscar na central criativa").fill("nada disso"); assert pg.get_by_text("Nada encontrado no mural.").count()==1
    pg.get_by_role("button",name="Ver tudo").click(); assert cards.count()==6
    pg.get_by_label("Buscar na central criativa").fill("verão"); assert cards.count()==1; pg.get_by_label("Buscar na central criativa").fill("")
    # portal
    cards.nth(1).locator(".chave").click(); pg.wait_for_timeout(300); assert '"portal":true' in MUD[-1][2],MUD
    # nova referência: o tipo já vem escolhido e pode ser trocado
    criar.get_by_role("button",name="Referência").click(); j=pg.get_by_role("dialog")
    assert j.get_by_role("button",name="Referência").get_attribute("aria-pressed")=="true" and j.get_by_role("button",name="Upload").count()==0
    n=len(MUD); j.get_by_role("button",name="Salvar ideia").click(); pg.wait_for_timeout(200); assert len(MUD)==n,"salvou sem título"
    j.get_by_label("Título").fill("Ideia de teste"); j.get_by_label("Tags").fill("um, dois"); j.get_by_role("button",name="Moodboard").click()
    j.get_by_text("Liberar no portal do cliente").click(); pg.wait_for_timeout(3500); pg.screenshot(path="/tmp/shots/central-nova.png")
    j.get_by_role("button",name="Salvar ideia").click(); pg.wait_for_timeout(400)
    assert all(x in MUD[-1][2] for x in ('"tipo":"Moodboard"','"tags":["um","dois"]','"portal":true','"clienteId":"c1"')),MUD[-1]
    # editar um arquivo enviado mantém o tipo e o arquivo
    pg.get_by_role("button",name="fachada-loja.jpg",exact=True).click(); assert j.get_by_role("button",name="Upload").get_attribute("aria-pressed")=="true"
    j.get_by_role("button",name="Salvar ideia").click(); pg.wait_for_timeout(400); assert '"tipo":"Upload"' in MUD[-1][2] and "foto-a.svg" in MUD[-1][2],MUD[-1]
    # enviar arquivo
    pg.get_by_label("Enviar arquivo").set_input_files({"name":"novo.png","mimeType":"image/png","buffer":PNG}); pg.wait_for_timeout(600)
    assert '"titulo":"novo.png"' in MUD[-1][2] and '"tipo":"Upload"' in MUD[-1][2],MUD[-1]
    cards.first.get_by_role("button",name="Excluir").click(); pg.wait_for_timeout(300); assert "i1" in MUD[-1][1]+MUD[-1][2],MUD[-1]
    abrir(900,1000).screenshot(path="/tmp/shots/central-tablet.png",full_page=True)
    c=abrir(390,844); c.screenshot(path="/tmp/shots/central-cel.png",full_page=True)
    TAB["criativo"]=[]; abrir(1440,900).screenshot(path="/tmp/shots/central-vazia.png",full_page=True)
    assert not errs,errs
    b.close()
print("OK central criativa")
