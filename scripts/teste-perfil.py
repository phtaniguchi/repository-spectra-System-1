"""Etapa 09 do Onboarding: pedir, ver, editar, refazer e voltar a projeção do perfil do Instagram.
Dados simulados (nada toca a produção). Rode depois de iniciar o vite preview na porta 4173."""
import os
exec(open(os.path.join(os.path.dirname(os.path.abspath(__file__)),"teste-aprovacoes.py")).read().split("st=lambda i:")[0])
for t in ("demandas","aprovacoes","marca_memoria"): TAB[t]=[]
D=lambda i,**k:{"id":i,"data":{"clienteId":"c1",**k}}
POSTS=TAB["posts"]
TAB["tarefas"]=[D("t1",titulo="Kickoff",status="A fazer")]; TAB["briefings"]=[D("b1",respostas="Café")]
TAB["analises"]=[D("v1",versao=1,aprovada=True,em="2026-12-10T12:00:00Z",documento="## Resumo"),
  D("c1-materiais",materiais=True,perfil="Inicial, só um post")]  # "Situação do perfil" é texto e vem antes: não pode ser confundido com o perfil montado
TAB["kits_visuais"]=[D("k",cores=[{"hex":"#112233"}],fontes=[{"familia":"Inter"}],logoId="logo.png")]; TAB["datas_estrategicas"]=[D("d",ano=2026,data="2026-10-01",nome="Dia do Café")]
perfil=lambda bio:{"nome":"Spectra | Café","bio":bio,"fundoLogo":"#ffffff","fotosDeBanco":True,"em":"2026-12-24T12:00:00Z","alerta":False,"checagens":[{"regra":"Sem promessa","ok":True},{"regra":"Registro","ok":False,"nota":"Falta o CRM"}],
  "destaques":[{"nome":n,"ideia":"Ideia "+n,"capaId":f"capa{i}.png"} for i,n in enumerate(("Cardápio","Horários","Dúvidas","Onde fica"))],
  "posts":[{"id":f"post{i}.png","titulo":f"Post {i}","formato":("Reels","Carrossel","Estático")[i%3],"ideia":f"Mostra {i}"} for i in range(6)]}
with sync_playwright() as p:
    b=p.chromium.launch(); ctx=b.new_context(viewport={"width":1440,"height":1000})
    ctx.route("**/*.supabase.co/**", handle2)
    ctx.route("https://fonts.googleapis.com/**", lambda r: r.fulfill(status=200, body="", content_type="text/css"))
    ctx.add_init_script(f"localStorage.setItem('sb-lqlnsbnafbccyesdaqhj-auth-token', {json.dumps(json.dumps(sess))});")
    pg=ctx.new_page(); pg.set_default_timeout(5000); errs=[]; pg.on("pageerror", lambda e: errs.append(str(e)[:300]))
    def ir(r="/clientes/c1"): pg.goto(BASE+"/margem"); pg.goto(BASE+r); pg.wait_for_timeout(1500)
    s=pg.locator("#perfil")
    # sem calendário a etapa 09 espera; com ele, abre sozinha
    TAB["posts"]=[]; ir(); assert "Abre quando a etapa 08" in s.inner_text() and pg.locator("#perfil-campos").count()==0
    TAB["posts"]=POSTS; ir(); assert "8 de 9 etapas" in pg.inner_text("main") and pg.locator("#perfil-campos").count()==1
    s.get_by_label("O que não pode faltar").fill("Sem emoji"); pg.screenshot(path="/tmp/shots/perfil-pedir.png",full_page=True)
    s.get_by_role("button",name="Montar o perfil").click(); pg.wait_for_timeout(900); d=TAB["demandas"][-1]
    assert (d["agente_id"],d["tipo"],d["cliente_id"])==("designer","estruturar_perfil","c1") and d["entrada"]["direcao"]=="Sem emoji" and "Sem emoji" in d["instrucoes"],d
    assert "está sendo montado" in s.inner_text() and s.get_by_role("button",name="Montar o perfil").count()==0
    # chega pronto, direto na etapa: nada em Aprovações nem no calendário
    n=len(TAB["posts"]); d["status"]="entregue"; TAB["analises"].append(D("c1-perfil",perfil=True,atual=perfil("Café especial\nAberto às 6h"),anterior=perfil("Bio antiga")))
    ir(); assert "9 de 9 etapas" in pg.inner_text("main") and s.locator(".ig-feed li").count()==6
    ir("/clientes/c1#perfil"); assert s.locator(".ig-feed li").count()==6 and s.locator(".ig-destaques li").count()==4 and "Aberto às 6h" in s.locator(".ig-bio").inner_text()
    assert "logo.png" in s.locator(".ig-foto img").get_attribute("src") and "Falta o CRM" in s.inner_text() and "fictícios" in s.inner_text() and "fotos de banco" in s.inner_text()
    assert len(TAB["posts"])==n and not TAB["aprovacoes"]; pg.screenshot(path="/tmp/shots/perfil-pronto.png",full_page=True)
    s.get_by_role("button",name="Ver a capa do destaque Dúvidas").click(); assert "Ideia Dúvidas" in pg.get_by_role("dialog").inner_text(); pg.keyboard.press("Escape")
    # editar os textos
    s.get_by_role("button",name="Editar textos").click(); s.get_by_label("Bio (").fill("Nova bio"); s.get_by_label("Destaque 1").fill("Menu"); s.get_by_role("button",name="Salvar textos").click(); pg.wait_for_timeout(700)
    doc=TAB["analises"][-1]["data"]; assert doc["atual"]["bio"]=="Nova bio" and doc["atual"]["destaques"][0]=={"nome":"Menu","ideia":"Ideia Cardápio","capaId":"capa0.png"} and doc["atual"]["editado"] and doc["perfil"],doc
    # refazer leva o que a equipe editou; voltar troca as versões
    r=s.get_by_role("button",name="Refazer o perfil"); assert r.is_disabled(); s.get_by_label("O que mudar").fill("Fotos claras"); r.click(); pg.wait_for_timeout(700); d=TAB["demandas"][-1]
    assert d["entrada"]["ajuste"]=="Fotos claras" and d["entrada"]["perfil_atual"]["bio"]=="Nova bio" and s.get_by_role("button",name="Voltar à versão anterior").count()==0; d["status"]="erro"; d["erro"]="Falhou."; TAB["demandas"]=[d]
    ir("/clientes/c1#perfil"); assert "Falhou." in s.inner_text(); s.get_by_role("button",name="Voltar à versão anterior").click(); pg.wait_for_timeout(700); assert "Bio antiga" in s.locator(".ig-bio").inner_text() and TAB["analises"][-1]["data"]["anterior"]["bio"]=="Nova bio"
    # o documento do perfil não vira versão da estratégia
    assert "Estratégia v1" in pg.locator("#analise").inner_text(); pg.locator("#analise").get_by_role("button",name="Ver e editar").click(); assert pg.locator("#analise article.versao").count()==1
    pg.set_viewport_size({"width":390,"height":844}); ir("/clientes/c1#perfil"); assert pg.evaluate("document.documentElement.scrollWidth")<=391; pg.screenshot(path="/tmp/shots/perfil-cel.png",full_page=True)
    print("ERRS",errs); assert not errs; print("Perfil: tudo certo"); b.close()
