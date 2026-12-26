"""Aba Tarefas dentro do cliente: sem Mensagens internas, sem botão no topo, só as tarefas do cliente, criar e concluir.
Dados simulados (nada toca a produção). Rode depois de iniciar o vite preview na porta 4173."""
import os
exec(open(os.path.join(os.path.dirname(os.path.abspath(__file__)),"teste-aprovacoes.py")).read().split("st=lambda i:")[0])
from datetime import date, timedelta
D=lambda n: (date.today()+timedelta(days=n)).isoformat()
TAB["tarefas"]=[{"id":"t1","data":{"clienteId":"c1","titulo":"relatório mensal","grupoId":"escopo-principal","status":"A fazer","data":"2026-11-05","pessoas":[uid]}},
 {"id":"t2","data":{"clienteId":"c2","titulo":"tarefa de outro cliente","grupoId":"escopo-principal","status":"A fazer","pessoas":[uid]}}]
with sync_playwright() as p:
    b=p.chromium.launch(); ctx=b.new_context(viewport={"width":1440,"height":1000},device_scale_factor=2,locale="pt-BR")
    ctx.route("**/*.supabase.co/**", handle2)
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
    main.get_by_role("button",name="Nova tarefa").first.click(); pg.get_by_label("Título da tarefa *").fill("gravar depoimento"); pg.get_by_role("button",name="Criar tarefa",exact=True).click(); pg.wait_for_timeout(800)
    nova=[t for t in TAB["tarefas"] if t["data"]["titulo"]=="gravar depoimento"]; assert len(nova)==1 and nova[0]["data"]["clienteId"]=="c1",TAB["tarefas"]
    ir("/clientes/c1/tarefas"); pg.get_by_label("Status de gravar depoimento").select_option("Concluída"); pg.wait_for_timeout(800)
    assert [t for t in TAB["tarefas"] if t["data"]["titulo"]=="gravar depoimento"][0]["data"]["status"]=="Concluída"
    # tela cheia: trocar data, filtrar por prazo, buscar, concluir em lote, recolher, caixa de entrada
    antes=TAB["tarefas"]
    def T(i,titulo,st="A fazer",dias=None,**k): return {"id":i,"data":{"clienteId":"c1","titulo":titulo,"grupoId":"escopo-principal","status":st,"pessoas":[uid],**({"data":D(dias)} if dias is not None else {}),**k}}
    rec=lambda dia: {"dia":dia,"desde":"2026-01","hora":"09:00"}
    TAB["tarefas"]=[T("a","Atualizar a bio e os destaques do Instagram",dias=-3),T("b","Revisar as legendas da semana","Em andamento",0,hora="14:00"),T("c","Aprovar o orçamento da sessão de fotos com o cliente","Aguardando",4,pessoas=[]),
        T("d","Organizar a pasta de fotos da loja"),T("e","Enviar o contrato assinado","Concluída",0,entrega={"mostrarNoCliente":True,"arquivos":[{"id":"x.pdf","nome":"contrato.pdf"}]}),
        T("f","Relatório de resultados",grupoId="tarefas-recorrentes",recorrencia=rec(28)),T("g","Reunião de pauta do mês",grupoId="tarefas-recorrentes",recorrencia=rec(5),mensal={D(0)[:7]:{"status":"Concluída"}})]
    TAB["notificacoes"]=[{"id":"n1","data":{"tipo":"agente","texto":"O calendário de janeiro ficou pronto e espera sua aprovação.","agente":"Estrategista","em":agora,"clienteId":"c1"}},{"id":"n2","data":{"tipo":"agente","texto":"Três legendas foram revisadas.","agente":"Revisor","em":agora,"clienteId":"c1","lidaPor":[uid]}}]
    ir("/clientes/c1/tarefas"); linhas=main.locator(".tk-grupo li"); prazo=main.get_by_role("group",name="Filtrar por prazo"); assert linhas.count()==7,linhas.count()
    pg.screenshot(path="/tmp/shots/tarefas-nova.png",full_page=True)
    assert "Atrasada há 3 dias" in main.inner_text() and "Para hoje" in linhas.filter(has_text="legendas da semana").inner_text()
    prazo.get_by_role("button",name="Atrasadas").click(); assert "Atualizar a bio" in main.locator(".tk-grupo").first.inner_text()
    prazo.get_by_role("button",name="Sem data").click(); assert linhas.count()==1 and "pasta de fotos" in linhas.inner_text()
    main.get_by_label("Buscar tarefas").fill("nada disso"); main.get_by_role("button",name="Ver todas").click(); assert linhas.count()==7
    pg.get_by_label("Data de Organizar a pasta de fotos da loja").fill(D(2)); pg.wait_for_timeout(500); assert linha("tarefas","d")["data"]["data"]==D(2)
    main.get_by_label("Selecionar tarefas de Escopo principal").check(); assert main.get_by_text("5 entregas selecionadas").is_visible(); pg.screenshot(path="/tmp/shots/tarefas-lote.png")
    main.get_by_role("button",name="Limpar seleção").click(); main.get_by_label("Selecionar Atualizar a bio e os destaques do Instagram").check(); main.get_by_role("button",name="Marcar como concluídas").click(); pg.wait_for_timeout(500); assert linha("tarefas","a")["data"]["status"]=="Concluída"
    pg.get_by_label("Status de Relatório de resultados").select_option("Em andamento"); pg.wait_for_timeout(500); assert linha("tarefas","f")["data"]["mensal"][D(0)[:7]]["status"]=="Em andamento"
    main.get_by_role("button",name="Escopo principal").first.click(); assert linhas.count()==2
    main.get_by_role("tab",name="Não lidos").click(); main.get_by_role("button",name="O calendário de janeiro").click(); pg.wait_for_timeout(500); assert uid in linha("notificacoes","n1")["data"]["lidaPor"]
    linha("tarefas","a")["data"]["status"]="A fazer"; linha("tarefas","d")["data"].pop("data")
    for w in (390,820,1100):
        pg.set_viewport_size({"width":w,"height":900}); ir("/clientes/c1/tarefas"); assert pg.evaluate("document.documentElement.scrollWidth<=innerWidth"),w
        pg.screenshot(path=f"/tmp/shots/tarefas-nova-{w}.png",full_page=True)
    # janela da tarefa: nova, existente, mensal e histórico, em três larguras
    dlg=pg.get_by_role("dialog"); HIST=[{"por":uid,"em":agora,"texto":"Tarefa adicionada a Escopo principal."},{"por":uid,"em":agora,"texto":"Falta só o cliente mandar as fotos novas."}]
    linha("tarefas","b")["data"].update(historico=HIST,descricao="Conferir ortografia e hashtags.",entrega={"mostrarNoCliente":True,"link":"https://exemplo.com/legendas","resumo":"Seis legendas revisadas.","arquivos":[{"id":"x.pdf","nome":"legendas-da-semana.pdf"}]})
    cabe=lambda: pg.evaluate("(()=>{const m=document.querySelector('.tj').getBoundingClientRect();return [...document.querySelectorAll('.tj *')].filter(e=>!e.closest('.sr')&&e.getClientRects().length&&e.getBoundingClientRect().right>m.right+1).length===0&&document.documentElement.scrollWidth<=innerWidth})()")
    for w,h in ((1440,1000),(820,1000),(390,844)):
        pg.set_viewport_size({"width":w,"height":h}); ir("/clientes/c1/tarefas")
        main.get_by_role("button",name="Nova tarefa").first.click(); pg.wait_for_timeout(300); assert cabe(),w; assert pg.evaluate("document.activeElement.classList.contains('tj-titulo')")
        assert dlg.get_by_label("Link da entrega").count()==0; pg.screenshot(path=f"/tmp/shots/janela-nova-{w}.png")
        dlg.get_by_label("Grupo").select_option("tarefas-recorrentes"); assert dlg.get_by_label("Dia de cada mês *").is_visible() and dlg.get_by_label("Data da entrega").count()==0 and cabe(),w
        pg.screenshot(path=f"/tmp/shots/janela-mensal-{w}.png"); pg.keyboard.press("Escape")
        pg.get_by_role("button",name="Revisar as legendas da semana",exact=True).click(); pg.wait_for_timeout(300); assert cabe(),w
        pg.locator(".overlay").evaluate("e=>{e.style.position='absolute';e.style.overflow='visible';e.style.height='max-content'}"); dlg.screenshot(path=f"/tmp/shots/janela-editar-{w}.png")
        dlg.get_by_role("tab",name="Histórico").click(); assert dlg.locator("ol li").count()==2 and cabe(),w; dlg.screenshot(path=f"/tmp/shots/janela-historico-{w}.png"); pg.keyboard.press("Escape")
    pg.set_viewport_size({"width":1440,"height":1000}); ir("/clientes/c1/tarefas"); abrir=lambda n: (pg.get_by_role("button",name=n,exact=True).click(),pg.wait_for_timeout(300))
    abrir("Revisar as legendas da semana"); dlg.get_by_role("tab",name="Histórico").click(); dlg.get_by_label("Nova atualização da tarefa").fill("Fotos chegaram."); dlg.get_by_role("button",name="Enviar atualização").click(); pg.wait_for_timeout(500)
    assert linha("tarefas","b")["data"]["historico"][-1]["texto"]=="Fotos chegaram." and dlg.locator("ol li").count()==3
    dlg.get_by_role("tab",name="Tarefa & entrega").click(); dlg.get_by_label("Aguardando").check(); dlg.get_by_label("Data da entrega").fill(D(3)); dlg.get_by_label("Horário do lembrete").fill("15:30"); dlg.locator(".tj-pessoas input").first.uncheck()
    dlg.get_by_label("Resumo da entrega").fill("Sete legendas."); dlg.get_by_label("Mostrar na aba do cliente").uncheck(); dlg.get_by_role("button",name="Retirar anexo legendas-da-semana.pdf").click(); dlg.get_by_role("button",name="Salvar entrega").click(); pg.wait_for_timeout(500)
    x=linha("tarefas","b")["data"]; assert (x["status"],x["data"],x["hora"],x["pessoas"],x["entrega"]["resumo"],x["entrega"]["mostrarNoCliente"],x["entrega"]["arquivos"],len(x["historico"]))==("Aguardando",D(3),"15:30",[],"Sete legendas.",False,[],3),x
    # na mensal, o status fica só no mês e o dia vale para todos
    abrir("Relatório de resultados"); dlg.get_by_label("Concluída").check(); dlg.get_by_label("Dia de cada mês *").fill("20"); dlg.get_by_role("button",name="Salvar entrega").click(); pg.wait_for_timeout(500); x=linha("tarefas","f")["data"]; assert x["mensal"][D(0)[:7]]["status"]=="Concluída" and x["recorrencia"]=={"dia":20,"desde":"2026-01","hora":"09:00"},x
    # nova com a entrega já preenchida; arquivar
    main.get_by_role("button",name="Nova tarefa").first.click(); dlg.get_by_label("Título da tarefa *").fill("com link"); dlg.get_by_role("button",name="O que foi entregue").click(); dlg.get_by_label("Link da entrega").fill("https://exemplo.com"); dlg.get_by_role("button",name="Criar tarefa",exact=True).click(); pg.wait_for_timeout(500)
    x=[t for t in TAB["tarefas"] if t["data"]["titulo"]=="com link"][0]["data"]; assert x["entrega"]["link"]=="https://exemplo.com" and len(x["historico"])==1,x
    abrir("Organizar a pasta de fotos da loja"); dlg.get_by_role("button",name="Arquivar tarefa").click(); pg.wait_for_timeout(500); assert linha("tarefas","d")["data"]["arquivada"] is True
    pg.set_viewport_size({"width":1440,"height":1000}); ir("/tarefas"); pg.screenshot(path="/tmp/shots/tarefas-geral.png",full_page=True); TAB["tarefas"]=antes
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
