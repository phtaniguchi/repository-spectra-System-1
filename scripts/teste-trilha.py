"""Trilha do Onboarding: cada etapa só abre quando a anterior termina, e o que já foi feito pode ser recolhido.
Dados simulados (nada toca a produção). Rode depois de iniciar o vite preview na porta 4173."""
import os
exec(open(os.path.join(os.path.dirname(os.path.abspath(__file__)),"teste-aprovacoes.py")).read().split("st=lambda i:")[0])
for t in ("posts","demandas","analises","kits_visuais","aprovacoes","marca_memoria","briefings","datas_estrategicas","tarefas"): TAB[t]=[]
D=lambda i,**k:{"id":i,"data":{"clienteId":"c1",**k}}
with sync_playwright() as p:
    b=p.chromium.launch(); ctx=b.new_context(viewport={"width":1440,"height":1000})
    ctx.route("**/*.supabase.co/**", handle2)
    ctx.route("https://fonts.googleapis.com/**", lambda r: r.fulfill(status=200, body="", content_type="text/css"))
    ctx.add_init_script(f"localStorage.setItem('sb-lqlnsbnafbccyesdaqhj-auth-token', {json.dumps(json.dumps(sess))});")
    pg=ctx.new_page(); pg.set_default_timeout(5000); errs=[]; pg.on("pageerror", lambda e: errs.append(str(e)[:300]))
    def ir(r="/clientes/c1"): pg.goto(BASE+"/margem"); pg.goto(BASE+r); pg.wait_for_timeout(1500)
    ids=("briefing","analise","logo","visual","datas"); sec=lambda i: pg.locator("#"+i)
    def confere(presas,abertas,feitas):
        t={i:sec(i).inner_text() for i in ids}
        for i in ids:
            assert ("BLOQUEADA" in t[i])==(i in presas),(i,t[i][:200]); assert (sec(i).locator(f"#{i}-campos").count()==1)==(i in abertas),("aberta",i)
        assert f"{feitas} de 8 etapas" in pg.inner_text("main") and f"{feitas}/8" in pg.get_by_role("navigation",name="Abas do cliente").inner_text(),feitas
    # cliente novo: só a etapa 02 está liberada
    ir(); confere(ids,(),1); assert "Abre quando a etapa 02" in sec("briefing").inner_text() and "Abre depois da etapa 05. Agora falta concluir a etapa 02" in sec("visual").inner_text(); pg.screenshot(path="/tmp/shots/trilha-nova.png",full_page=True)
    ir("/clientes/c1/visual"); assert pg.locator("#visual-campos").count()==0 # endereço direto não fura a ordem
    # cada etapa concluída libera só a seguinte, que já vem aberta
    TAB["tarefas"]=[D("t1",titulo="Kickoff",status="A fazer")]; ir(); confere(ids[1:],("briefing",),2)
    sec("briefing").get_by_label("Respostas do briefing").fill("Café especial."); sec("briefing").get_by_role("button",name="Salvar briefing").click(); pg.wait_for_timeout(700)
    confere(ids[2:],("briefing","analise"),3) # libera na hora, sem recarregar nem fechar o que a pessoa editava
    TAB["analises"]=[D("v1",versao=1,aprovada=True,promessa="Seu café de todo dia",em="2026-12-10T12:00:00Z",documento="## Resumo")]; ir(); confere(("visual","datas"),("logo",),4)
    # etapa 04 concluída vem recolhida, com o resumo; abre e recolhe
    a=sec("analise"); assert "Seu café de todo dia" in a.inner_text(); a.get_by_role("button",name="Ver e editar").click(); pg.wait_for_timeout(200)
    a.get_by_label("Situação do perfil").fill("Posta pouco"); arq=a.get_by_text("Estratégia v1"); assert arq.first.is_visible()
    a.get_by_role("button",name="Recolher parte 2").click(); assert not a.get_by_label("Situação do perfil").is_visible(); a.locator(".partes-mapa button").nth(1).click(); pg.wait_for_timeout(300); assert a.get_by_label("Situação do perfil").input_value()=="Posta pouco"
    a.get_by_role("button",name="Recolher",exact=True).first.click(); assert pg.locator("#analise-campos").count()==0 and "não salvas" in a.inner_text().lower()
    a.get_by_role("button",name="Ver e editar").click(); assert a.get_by_label("Situação do perfil").input_value()=="Posta pouco"
    # o calendário com IA segue a mesma ordem
    ir("/clientes/c1/conteudo"); pg.get_by_role("button",name="Gerar calendário com IA").click(); assert "Conclua a etapa 05" in pg.get_by_role("dialog").inner_text() and pg.get_by_role("button",name="Gerar conteúdos").is_disabled()
    # etapa 05: enviar a logo que já existe conclui na hora e abre a identidade; a foto de perfil não muda
    img={"name":"logo.png","mimeType":"image/png","buffer":PNG}
    ir(); l=sec("logo"); l.get_by_label("Sim, vou enviar").check(); pg.wait_for_timeout(500); assert [r["data"]["temLogo"] for r in TAB["analises"] if r["data"].get("materiais")]==["sim"]
    pg.screenshot(path="/tmp/shots/logo-enviar.png",full_page=True); l.locator("input[type=file]").set_input_files({"name":"manual.pdf","mimeType":"application/pdf","buffer":b"x"}); pg.wait_for_timeout(400); assert not TAB["kits_visuais"]
    l.locator("input[type=file]").set_input_files(img); pg.wait_for_timeout(900); k=TAB["kits_visuais"][0]["data"]; assert k["logoId"] and k["logoOrigem"]=="enviada" and TAB["arquivos"][-1]["data"]["pasta"]=="Marca",k
    confere(("datas",),("logo","visual"),5); ir(); confere(("datas",),("visual",),5)
    # sem logo: pede ao Designer, escolhe em Aprovações e só conclui com o ok do cliente
    TAB["kits_visuais"]=[]; ir(); l=sec("logo"); l.get_by_label("Não, precisa criar").check(); l.get_by_label("Direção para o Designer").fill("Sem dourado"); l.locator("input[type=file]").set_input_files(img); pg.wait_for_timeout(500); pg.screenshot(path="/tmp/shots/logo-criar.png",full_page=True)
    l.get_by_role("button",name="Criar três opções de logo").click(); pg.wait_for_timeout(700); d=TAB["demandas"][-1]; assert d["tipo"]=="criar_logo" and "Sem dourado" in d["instrucoes"] and len(d["entrada"]["anexos"])==1,d
    assert l.get_by_role("button",name="Criar três opções de logo").count()==0 and "O Designer está com o pedido" in l.inner_text()
    d["status"]="entregue"; TAB["aprovacoes"]=[A("lg","designer","criar_logo",{"artes":[{"id":f"o{i}.png","nome":f"Opção {i}","formato":"2:1","conceito":f"Ideia {i}"} for i in (1,2,3)]})]
    ir(); assert "opções de logo estão prontas" in sec("logo").inner_text(); sec("logo").get_by_role("link",name="Escolher em Aprovações").click(); pg.wait_for_timeout(900)
    ok=pg.get_by_role("button",name="Aprovar esta logo"); assert ok.is_disabled(); pg.get_by_role("radio").nth(1).check(); pg.screenshot(path="/tmp/shots/logo-aprovar.png",full_page=True); ok.click(); pg.wait_for_timeout(900)
    k=TAB["kits_visuais"][0]["data"]; assert k["logoId"]=="o2.png" and k["logoOrigem"]=="criada" and k["logoConfirmada"] is False and k["conceitoLogo"]=="Ideia 2",k
    ir(); confere(("visual","datas"),("logo",),4); assert "Falta o ok do cliente" in pg.inner_text("main"); pg.screenshot(path="/tmp/shots/logo-ok.png",full_page=True)
    sec("logo").get_by_role("button",name="O cliente confirmou").click(); pg.wait_for_timeout(700); confere(("datas",),("logo","visual"),5); TAB["aprovacoes"]=[]
    # um formulário da identidade aberto antes não desfaz a troca da logo
    ir(); v=sec("visual"); v.get_by_label("Essência da marca").fill("Calma"); TAB["kits_visuais"][0]["data"]["logoId"]="o3.png"; sec("logo").get_by_role("button",name="Ver e editar").click(); sec("logo").get_by_role("button",name="Trocar logo").click(); sec("logo").get_by_label("Sim, vou enviar").check(); sec("logo").locator("input[type=file]").set_input_files(img); pg.wait_for_timeout(900)
    nova=TAB["kits_visuais"][0]["data"]["logoId"]; assert nova!="o3.png"; v.get_by_role("button",name="Salvar kit").first.click(); pg.wait_for_timeout(600); k=TAB["kits_visuais"][0]["data"]; assert k["logoId"]==nova and k["essencia"]=="Calma",k
    # cliente antigo, com identidade pronta e só o conceito da logo: nada trava, só a etapa 05 fica pendente
    TAB["kits_visuais"]=[D("k",cores=[{"hex":"#112233"}],fontes=[{"familia":"Inter"}],conceitoLogo="Grão")]; ir(); confere(("datas",),("logo",),5)
    TAB["kits_visuais"]=[D("k",cores=[{"hex":"#112233"}],fontes=[{"familia":"Inter"}],logoId="logo.png")]; ir(); confere((),("datas",),6)
    TAB["datas_estrategicas"]=[D("d",ano=2020,data="2020-10-01",nome="Dia do Café")]; ir(); confere((),(),7)
    ir("/clientes/c1/conteudo"); pg.get_by_role("button",name="Gerar calendário com IA").click(); assert not pg.get_by_role("button",name="Gerar conteúdos").is_disabled()
    # recolher os cartões concluídos, e a escolha fica lembrada
    ir(); assert pg.locator("ol").first.locator("li").count()==9; pg.get_by_role("button",name="Recolher concluídas").click(); assert pg.locator("ol").first.locator("li").count()==2 and pg.locator(".feita").count()==7
    ir(); assert pg.locator(".feita").count()==7; pg.screenshot(path="/tmp/shots/trilha-recolhida.png",full_page=True); pg.locator(".feita",has_text="06").click(); pg.wait_for_timeout(300); assert pg.locator("#visual-campos").is_visible()
    pg.get_by_role("button",name="Mostrar concluídas").click(); assert pg.locator("ol").first.locator("li").count()==9
    # preenchido fora de ordem continua acessível; o resto espera
    TAB["kits_visuais"]=[]; TAB["analises"]=[]; ir(); confere(("logo","visual"),("analise",),4); sec("datas").get_by_role("button",name="Ver e editar").click(); assert sec("datas").get_by_label("Nome",exact=True).is_visible()
    TAB["analises"]=[D("v1",versao=1,aprovada=True,em="2026-12-10T12:00:00Z",documento="## Resumo",promessa="Seu café de todo dia")]
    pg.set_viewport_size({"width":390,"height":844}); ir(); assert pg.evaluate("document.documentElement.scrollWidth")<=391; pg.screenshot(path="/tmp/shots/trilha-cel.png",full_page=True)
    TAB["briefings"]=[]; TAB["kits_visuais"]=[]; TAB["analises"]=[]; TAB["datas_estrategicas"]=[]; ir(); assert pg.evaluate("document.documentElement.scrollWidth")<=391; pg.screenshot(path="/tmp/shots/trilha-cel-presa.png",full_page=True)
    print("ERRS",errs); assert not errs; print("Trilha: tudo certo"); b.close()
