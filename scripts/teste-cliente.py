"""Aprovação do cliente (ou da equipe por ele) antes de publicar, com dados simulados (nada toca a produção). Rode com o vite preview na porta 4173."""
import sys, os
sys.argv=["x","/__none__"]
src=open(os.path.join(os.path.dirname(os.path.abspath(__file__)),"teste-telas.py")).read().split("with sync_playwright() as p:")[0]
exec(src)
def resposta(st,**k): TAB["post_cliente"]=[{"post_id":"p2","cliente_id":"c1","status":st,"etapas":None,"nota":None,"em":agora,**k}] if st else []
def pp(i,st,**k):
    d=_pronto(i)["data"]; return {"id":i,"titulo":f"Post {i}","data":d["data"],"hora":d["hora"],"mes":_hoje.isoformat()[:7],"formato":"Estático","canal":"Feed","status":st,"versao":"v-"+i,"etapas":d["etapas"],"conversa":[],**k}
RPC["portal_dados"]={"cliente":{"id":"c1","nome":"Spectra"},"ideias":[],"arquivos":[],"posts":[pp("a","Em aprovação"),pp("b","Aprovado"),pp("c","Ajuste",etapas=None,conversa=[{"texto":"troca a cor","lado":"cliente","em":agora}])]}
with sync_playwright() as p:
    b=p.chromium.launch(); ctx=b.new_context(viewport={"width":1440,"height":950},device_scale_factor=2)
    ctx.route("**/*.supabase.co/**", handle)
    ctx.route("https://fonts.googleapis.com/**", lambda r: r.fulfill(status=200, body="", content_type="text/css"))
    ctx.add_init_script(f"localStorage.setItem('sb-lqlnsbnafbccyesdaqhj-auth-token', {json.dumps(json.dumps(sess))});")
    ctx.grant_permissions(["clipboard-read","clipboard-write"])
    pg=ctx.new_page(); pg.set_default_timeout(5000); errs=[]; pg.on("pageerror", lambda e: errs.append(str(e)[:300]))
    def ir(r): pg.goto(BASE+r); pg.wait_for_timeout(900)
    def publicar():
        ir("/clientes/c1/conteudo?post=p2"); pg.get_by_role("button",name="Publicar nas redes").click(); pg.wait_for_timeout(700); return pg.get_by_role("dialog",name="Publicar nas redes.")
    envia=lambda d: d.get_by_role("button",name="Enviar para revisão")
    # equipe aprovou, cliente não: aparece em "Esperando o cliente", e não publica
    resposta(None); ir("/aprovacoes"); s=pg.locator("section",has_text="Esperando o cliente"); assert "Post pronto p2" in s.inner_text(); pg.screenshot(path="/tmp/shots/cli-fila.png",full_page=True)
    s.get_by_role("button",name="Copiar link do portal").first.click(); pg.wait_for_timeout(300); assert pg.evaluate("navigator.clipboard.readText()").endswith("/p/tok")
    d=publicar(); assert "Ok do cliente no portal" in d.inner_text() and envia(d).is_disabled(); pg.screenshot(path="/tmp/shots/cli-publicar.png")
    resposta("vencida"); ir("/clientes/c1/conteudo?post=p2"); assert "mudou depois do último ok" in pg.inner_text("body"); d=publicar(); assert envia(d).is_disabled()
    resposta("aprovado"); ir("/clientes/c1/conteudo?post=p2"); assert "Aprovado pela equipe e pelo cliente" in pg.inner_text("body"); pg.screenshot(path="/tmp/shots/cli-post.png"); d=publicar(); assert not envia(d).is_disabled()
    # a equipe libera um post só, sem o cliente
    resposta(None); ir("/aprovacoes"); s=pg.locator("section",has_text="Esperando o cliente"); s.get_by_role("button",name="Liberar sem o cliente").first.click(); pg.wait_for_timeout(300); pg.screenshot(path="/tmp/shots/cli-liberar.png"); pg.get_by_role("button",name="Liberar",exact=True).click(); pg.wait_for_timeout(400)
    assert [json.loads(c) for u,c in CHAMADAS if "cliente_liberar" in u][-1]["p_post"] in ("p2","p3")
    resposta("equipe"); ir("/clientes/c1/conteudo?post=p2"); assert "liberado pela equipe, sem esperar" in pg.inner_text("body"); d=publicar(); assert not envia(d).is_disabled()
    # cliente que deixa na mão da equipe: nada espera por ele
    resposta(None); cli["data"]["quemAprova"]="equipe"; ir("/aprovacoes"); assert "Esperando o cliente" not in pg.inner_text("body"); ir("/clientes/c1/conteudo?post=p2"); assert "a equipe decide sozinha" in pg.inner_text("body"); pg.screenshot(path="/tmp/shots/cli-equipe.png"); d=publicar(); assert not envia(d).is_disabled()
    ir("/clientes/c1"); pg.get_by_role("button",name="Editar cliente").click(); x=pg.get_by_label("Quem dá o ok final nos posts"); assert x.input_value()=="equipe"; x.select_option("cliente"); pg.screenshot(path="/tmp/shots/cli-escolha.png"); pg.get_by_role("button",name="Salvar cliente").click(); pg.wait_for_timeout(400)
    assert [json.loads(c) for u,c in CHAMADAS if "merge_doc" in u][-1]["p_patch"]["quemAprova"]=="cliente"; del cli["data"]["quemAprova"]
    # ajuste do cliente volta para a fila com o recado, já escrito no pedido ao agente
    resposta("ajuste",etapas=["midia"],nota="Troca a cor do fundo"); x=[r for r in TAB["posts"] if r["id"]=="p2"][0]; x["data"]["etapas"]["midia"]["status"]="Em aprovação"
    ir("/aprovacoes"); assert "Cliente pediu ajuste" in pg.inner_text("body"); ir("/aprovacoes?post=p2"); d=pg.get_by_role("dialog"); assert "Troca a cor do fundo" in d.inner_text() and "Devolvida pelo cliente" in d.inner_text(); d.get_by_role("button",name="Pedir ajuste",exact=True).click(); assert d.locator("textarea").input_value()=="Troca a cor do fundo"; pg.screenshot(path="/tmp/shots/cli-ajuste.png")
    # portal
    ir("/p/tok"); t=pg.inner_text("body"); assert "Esperando sua aprovação" in t and "A equipe está ajustando" in t; pg.screenshot(path="/tmp/shots/cli-portal.png",full_page=True)
    ult=lambda: [json.loads(c) for u,c in CHAMADAS if "portal_responder" in u][-1]
    pg.get_by_role("button",name="Post a").click(); pg.get_by_role("button",name="Aprovar",exact=True).click(); pg.wait_for_timeout(400); assert ult()["p_acao"]=="aprovar" and ult()["p_versao"]=="v-a",ult()
    n=len(CHAMADAS); pg.get_by_role("button",name="Post a").click(); pg.get_by_role("button",name="Pedir ajuste").click(); pg.get_by_role("button",name="Enviar pedido de ajuste").click(); assert len(CHAMADAS)==n
    pg.get_by_role("button",name="A legenda").click(); pg.get_by_label("Comentário").fill("Mais curta"); pg.screenshot(path="/tmp/shots/cli-portal-ajuste.png"); pg.get_by_role("button",name="Enviar pedido de ajuste").click(); pg.wait_for_timeout(400); assert ult()["p_etapas"]==["legenda"] and ult()["p_nota"]=="Mais curta",ult()
    pg.get_by_role("button",name="Post c").click(); d=pg.get_by_role("dialog"); assert "nova versão aparece aqui" in d.inner_text() and d.get_by_role("button",name="Aprovar").count()==0; pg.keyboard.press("Escape")
    pg.set_viewport_size({"width":390,"height":844}); pg.get_by_role("button",name="Post a").click(); pg.get_by_role("button",name="Pedir ajuste").click(); pg.wait_for_timeout(300); pg.screenshot(path="/tmp/shots/cli-portal-cel.png"); assert pg.evaluate("document.documentElement.scrollWidth")<=391
    print("ERRS",errs); assert not errs; print("Aprovação do cliente: tudo certo"); b.close()
