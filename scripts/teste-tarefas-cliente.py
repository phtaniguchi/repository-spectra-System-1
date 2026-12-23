"""Aba Tarefas dentro do cliente: sem Mensagens internas, sem botão no topo, só as tarefas do cliente, criar e concluir.
Dados simulados (nada toca a produção). Rode depois de iniciar o vite preview na porta 4173."""
import os
exec(open(os.path.join(os.path.dirname(os.path.abspath(__file__)),"teste-aprovacoes.py")).read().split("st=lambda i:")[0])
TAB["tarefas"]=[{"id":"t1","data":{"clienteId":"c1","titulo":"relatório mensal","grupoId":"escopo-principal","status":"A fazer","data":"2026-11-05","pessoas":[uid]}},
 {"id":"t2","data":{"clienteId":"c2","titulo":"tarefa de outro cliente","grupoId":"escopo-principal","status":"A fazer","pessoas":[uid]}}]
with sync_playwright() as p:
    b=p.chromium.launch(); ctx=b.new_context(viewport={"width":1440,"height":1000},device_scale_factor=2)
    ctx.route("**/*.supabase.co/**", handle2)
    ctx.route("https://fonts.googleapis.com/**", lambda r: r.fulfill(status=200, body="", content_type="text/css"))
    ctx.add_init_script(f"localStorage.setItem('sb-lqlnsbnafbccyesdaqhj-auth-token', {json.dumps(json.dumps(sess))});")
    pg=ctx.new_page(); pg.set_default_timeout(5000); errs=[]; pg.on("pageerror", lambda e: errs.append(str(e)[:300]))
    def ir(r): pg.goto(BASE+"/margem"); pg.goto(BASE+r); pg.wait_for_timeout(1200)
    abas=pg.get_by_role("navigation",name="Abas do cliente"); main=pg.locator("main")
    ir("/clientes/c1"); assert "Mensagens internas" not in main.inner_text()
    assert main.get_by_role("button",name="Tarefas",exact=True).count()==0 and main.get_by_role("button",name="Portal do cliente").count()==1
    # a aba abre as tarefas sem sair do cliente
    aba=abas.get_by_role("link",name="Tarefas"); aba.click(); pg.wait_for_timeout(800)
    assert pg.url.endswith("/clientes/c1/tarefas") and "active" in aba.get_attribute("class") and pg.locator("main").count()==1
    assert pg.get_by_role("button",name="relatório mensal",exact=True).is_visible() and "tarefa de outro cliente" not in main.inner_text()
    assert main.get_by_text("Arquivar área").count()==0 and main.get_by_label("Cliente de relatório mensal").count()==0
    pg.screenshot(path="/tmp/shots/tarefas-cliente.png",full_page=True)
    # criar já vem com o cliente certo
    main.get_by_role("button",name="Nova tarefa").first.click(); pg.get_by_label("Título da tarefa *").fill("gravar depoimento"); pg.get_by_role("button",name="Salvar entrega").click(); pg.wait_for_timeout(800)
    nova=[t for t in TAB["tarefas"] if t["data"]["titulo"]=="gravar depoimento"]; assert len(nova)==1 and nova[0]["data"]["clienteId"]=="c1",TAB["tarefas"]
    ir("/clientes/c1/tarefas"); pg.get_by_label("Status de gravar depoimento").select_option("Concluída"); pg.wait_for_timeout(800)
    assert [t for t in TAB["tarefas"] if t["data"]["titulo"]=="gravar depoimento"][0]["data"]["status"]=="Concluída"
    # endereço antigo volta ao cliente; atalhos do cliente abrem a aba; a página geral continua com todas
    ir("/clientes/c1/mensagens"); assert pg.url.endswith("/clientes/c1"),pg.url
    main.get_by_role("link",name="Abrir tarefas").click(); pg.wait_for_timeout(500); assert pg.url.endswith("/clientes/c1/tarefas")
    ir("/tarefas"); assert "tarefa de outro cliente" in main.inner_text() and main.get_by_label("Cliente de relatório mensal").count()==1
    ir("/tarefas/c1"); assert main.get_by_text("Arquivar área").count()==1
    pg.set_viewport_size({"width":390,"height":844}); ir("/clientes/c1/tarefas"); assert pg.evaluate("document.documentElement.scrollWidth")<=391; pg.screenshot(path="/tmp/shots/tarefas-cliente-cel.png")
    # permissão: sem a área Tarefas a aba some; só visualizar mostra o aviso
    pf=TAB["profiles"][0]; pf.update(papel="equipe",permissoes={"clientes":"editar","tarefas":"nenhum"}); ir("/clientes/c1/tarefas")
    assert abas.get_by_role("link",name="Tarefas").count()==0 and main.get_by_text("Você não tem acesso às tarefas.").is_visible()
    pf["permissoes"]["tarefas"]="ver"; ir("/clientes/c1/tarefas"); assert main.get_by_text("Você só pode visualizar as tarefas.").is_visible()
    print("ERRS",errs); assert not errs; b.close()
