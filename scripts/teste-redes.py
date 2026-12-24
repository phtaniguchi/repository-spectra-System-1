"""Redes sociais: contas conectadas, números, relatórios e perfis, com dados simulados (nada toca a produção nem a Meta).
Rode depois de iniciar o vite preview na porta 4173 (ou defina BASE)."""
import os
exec(open(os.path.join(os.path.dirname(os.path.abspath(__file__)),"teste-aprovacoes.py")).read().split("st=lambda i:")[0])
BASE=os.environ.get("BASE","http://localhost:4173")
TAB["meta_historico"][0]["cliente_id"]="c1"; TAB["portal_acessos"][0]["cliente_id"]="c1"
for i,p in enumerate(TAB["meta_publicacoes"]): p["miniatura"]=f"https://x.supabase.co/capa-{i}.svg" if i!=2 else None
TAB["agente_execucoes"]=[{"id":"e9","cliente_id":"c1","agente_id":"analista","acao":"analisar_resultados","status":"concluido","criado_em":agora,"saida":{"titulo":"Resultados da semana","resultado":"O alcance caiu 12%."}}]
CORES=[("#f2b23a","#a03871"),("#6a45c9","#8fd0c6"),("#245f9e","#f2b23a")]
RED=[]
def h(route):
    r=route.request; u=r.url
    if "capa-" in u:
        a,z=CORES[int(u.split("capa-")[1][0])%3]
        return route.fulfill(content_type="image/svg+xml",body=f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><defs><linearGradient id="g" x2="1" y2="1"><stop stop-color="{a}"/><stop offset="1" stop-color="{z}"/></linearGradient></defs><rect width="10" height="10" fill="url(#g)"/></svg>')
    if r.method=="POST" and ("/rpc/" in u or "/functions/" in u or "/demandas" in u): RED.append((u.split(".co/")[1],r.post_data or ""))
    if "meta_iniciar" in u: return route.fulfill(status=400,json={"message":"sem_permissao"})   # não sai da tela
    if "meta_desconectar" in u: return route.fulfill(json=None)
    if "meta-metricas" in u: return route.fulfill(json={"contas":[{"conta":"@spectra_aceleradora","dias":7}]})
    return handle2(route)
pediu=lambda t:[b for u,b in RED if t in u]
errs=[]
with sync_playwright() as p:
    b=p.chromium.launch()
    def abrir(w,alt):
        ctx=b.new_context(viewport={"width":w,"height":alt},device_scale_factor=2)
        ctx.grant_permissions(["clipboard-read","clipboard-write"],origin=BASE)
        ctx.route("**/*.supabase.co/**",h)
        ctx.add_init_script(f"localStorage.setItem('sb-lqlnsbnafbccyesdaqhj-auth-token', {json.dumps(json.dumps(sess))});")
        pg=ctx.new_page(); pg.set_default_timeout(5000); pg.on("pageerror",lambda e:errs.append(str(e)[:300]))
        pg.goto(BASE+"/clientes/c1/redes"); pg.get_by_text("Perfis da marca").wait_for(); pg.wait_for_timeout(900)
        assert pg.evaluate("document.documentElement.scrollWidth<=innerWidth"),f"rolagem lateral em {w}px"
        return pg
    pg=abrir(1440,950); pg.screenshot(path="/tmp/shots/redes.png",full_page=True)
    assert pg.locator(".rs-contas article").count()==2 and pg.get_by_text("Conexão venceu: conecte de novo",exact=True).count()==1
    assert pg.locator(".rs-num").count()==4 and pg.locator(".rs-posts li").count()==5 and pg.locator(".rs-barras > div").count()>=29
    # gráfico: o dia sob o mouse aparece no título
    pg.locator(".rs-barras > div").nth(5).hover(); assert "Melhor dia" not in pg.locator(".rs-quadro header").first.inner_text()
    # histórico
    pg.get_by_role("button",name="Histórico de conexões (1)").click(); assert pg.locator(".rs-hist li").count()==1
    # conectar, copiar o link, desconectar
    lig=pg.get_by_role("group",name="Conectar contas")
    lig.get_by_role("button",name="Conectar pelo Facebook").click(); pg.wait_for_timeout(300); assert '"p_via":"facebook"' in pediu("meta_iniciar")[0]
    assert lig.get_by_role("button",name="Conectar pelo Instagram").is_disabled()
    lig.get_by_role("button",name="Copiar link").click(); pg.wait_for_timeout(200); assert pg.evaluate("navigator.clipboard.readText()").endswith("/conectar/tok")
    pg.get_by_role("button",name="Desconectar @spectra_aceleradora").click(); j=pg.get_by_role("dialog"); assert not pediu("meta_desconectar")
    j.get_by_role("button",name="Desconectar",exact=True).click(); pg.wait_for_timeout(300); assert "mc1" in pediu("meta_desconectar")[0]
    # atualizar números
    pg.get_by_role("button",name="Atualizar números").click(); pg.wait_for_timeout(300); assert "c1" in pediu("meta-metricas")[0]
    # relatório: período escolhido vai no pedido; abrir um pronto
    pg.get_by_role("button",name="14 dias").click(); pg.get_by_role("button",name="Gerar relatório").click(); pg.wait_for_timeout(500)
    assert '"periodo_dias":14' in pediu("demandas")[0],RED
    pg.get_by_role("button",name="Resultados da semana").click(); assert pg.get_by_text("O alcance caiu 12%.").count()==1; pg.keyboard.press("Escape")
    # perfis
    pg.get_by_label("TikTok").fill("@spectra"); pg.get_by_role("button",name="Salvar perfis").click(); pg.wait_for_timeout(300); assert '"tiktok":"@spectra"' in pediu("merge_doc")[-1],RED
    abrir(900,1000).screenshot(path="/tmp/shots/redes-tablet.png",full_page=True)
    abrir(390,844).screenshot(path="/tmp/shots/redes-cel.png",full_page=True)
    TAB["meta_conexoes"]=[]; TAB["agente_execucoes"]=[]
    v=abrir(1440,900); assert v.get_by_text("Nenhuma conta conectada.").count()==1 and v.locator(".rs-conta").count()==0; v.screenshot(path="/tmp/shots/redes-vazia.png",full_page=True)
    assert not errs,errs
    b.close()
print("OK redes sociais")
