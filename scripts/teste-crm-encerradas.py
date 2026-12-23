"""CRM: ganhas e perdidas separadas das etapas do funil, no Kanban; perder, reabrir e ganhar.
Dados simulados (nada toca a produção). Rode depois de iniciar o vite preview na porta 4173."""
import os
exec(open(os.path.join(os.path.dirname(os.path.abspath(__file__)),"teste-aprovacoes.py")).read().split("st=lambda i:")[0])
def O(i,nome,est,valor,**k): return {"id":i,"data":{"nome":nome,"status":"Ativo","estagio":est,"valor":valor,"servicos":["Tráfego pago"],"contratos":[],"criadoEm":"2026-11-01T12:00:00Z",**k}}
TAB["oportunidades"]=[O("a","Padaria Sol","lead",900),O("b","Clínica Vida","proposta",2500),O("c","Pousada Serra","negociacao",3200),
 O("g1","Mercado Bom Dia","ganho",1800),O("g2","Studio Forma","ganho",1500),O("p1","Loja Azul","perdido",1200,motivoPerda="Fechou com outra agência")]
TAB["atividades"]=[{"id":"h1","data":{"oppId":"g1","nome":"Mercado Bom Dia","tipo":"ganho","texto":"marcou como ganha","em":"2026-12-10T15:00:00Z"}},
 {"id":"h2","data":{"oppId":"g2","nome":"Studio Forma","tipo":"ganho","texto":"marcou como ganha","em":"2026-12-18T15:00:00Z"}},
 {"id":"h3","data":{"oppId":"p1","nome":"Loja Azul","tipo":"perdido","texto":"marcou como perdida","em":"2026-12-15T15:00:00Z"}}]
opp_=lambda i: linha("oportunidades",i)["data"]
with sync_playwright() as p:
    b=p.chromium.launch(); ctx=b.new_context(viewport={"width":1440,"height":1000},device_scale_factor=2)
    ctx.route("**/*.supabase.co/**", handle2)
    ctx.route("https://fonts.googleapis.com/**", lambda r: r.fulfill(status=200, body="", content_type="text/css"))
    ctx.add_init_script(f"localStorage.setItem('sb-lqlnsbnafbccyesdaqhj-auth-token', {json.dumps(json.dumps(sess))});")
    pg=ctx.new_page(); pg.set_default_timeout(5000); errs=[]; pg.on("pageerror", lambda e: errs.append(str(e)[:300]))
    def ir(): pg.goto(BASE+"/margem"); pg.goto(BASE+"/crm"); pg.get_by_text("Padaria Sol").first.wait_for()
    G=pg.get_by_role("region",name="Ganhas",exact=True); P_=pg.get_by_role("region",name="Perdidas",exact=True); K=pg.locator(".kanban")
    ir(); os.makedirs("/tmp/shots",exist_ok=True)
    # separadas: ganhas só em Ganhas, perdidas só em Perdidas, nenhuma nas etapas; a mais recente vem primeiro
    assert G.locator("b").all_inner_texts()[1:]==["Studio Forma","Mercado Bom Dia"],G.inner_text()
    assert "Loja Azul" in P_.inner_text() and "Fechou com outra agência" in P_.inner_text() and "Loja Azul" not in G.inner_text()
    assert not any(n in K.inner_text() for n in ("Studio Forma","Mercado Bom Dia","Loja Azul"))
    pg.screenshot(path="/tmp/shots/crm-encerradas.png",full_page=True)
    # a busca também vale para as encerradas
    pg.get_by_label("Buscar oportunidades").fill("studio"); assert "Mercado Bom Dia" not in G.inner_text() and "Studio Forma" in G.inner_text()
    pg.get_by_label("Buscar oportunidades").fill("")
    # arrastar para Perdidas pede o motivo antes de registrar
    K.locator(".kcard",has_text="Padaria Sol").drag_to(P_); assert opp_("a")["estagio"]=="lead"
    pg.get_by_label("O que aprendemos?").fill("Sem verba agora"); pg.get_by_role("button",name="Registrar perda").click(); pg.wait_for_timeout(600)
    assert opp_("a")["estagio"]=="perdido" and opp_("a")["motivoPerda"]=="Sem verba agora"
    # reabrir devolve à etapa; ganha não oferece reabrir nem arrastar
    ir(); pg.get_by_label("Reabrir Padaria Sol em").select_option("contato"); pg.wait_for_timeout(600); assert opp_("a")["estagio"]=="contato"
    assert G.locator("select").count()==0 and G.locator('[draggable="true"]').count()==0
    # perder pela ficha também pede o motivo
    ir(); K.get_by_role("button",name="Clínica Vida").first.click(); pg.get_by_label("Estágio do funil").select_option("perdido"); pg.get_by_role("button",name="Salvar oportunidade").click()
    pg.get_by_label("O que aprendemos?").fill("Preço"); assert opp_("b")["estagio"]=="proposta"
    pg.get_by_role("button",name="Registrar perda").click(); pg.wait_for_timeout(600); assert opp_("b")["estagio"]=="perdido" and opp_("b")["motivoPerda"]=="Preço"
    # arrastar para Ganhas pede confirmação e cria um único cliente
    ir(); n=len(TAB["clientes"]); K.locator(".kcard",has_text="Pousada Serra").drag_to(G); assert opp_("c")["estagio"]=="negociacao"
    pg.get_by_role("button",name="Marcar como ganha").click(); pg.wait_for_timeout(800); assert opp_("c")["estagio"]=="ganho" and len(TAB["clientes"])==n+1
    # muitas ganhas: mostra seis e leva à lista completa; abas continuam na Lista
    TAB["oportunidades"]+=[O(f"x{i}",f"Empresa {i}","ganho",100) for i in range(6)]
    ir(); assert G.locator(".kcard").count()==6; G.get_by_role("button",name="Ver todas as 9").click(); assert pg.locator("table tbody tr").count()==9
    assert pg.get_by_role("tab",name="Ganhas 9").get_attribute("aria-selected")=="true"
    pg.set_viewport_size({"width":390,"height":844}); ir(); assert pg.evaluate("document.documentElement.scrollWidth")<=391; G.scroll_into_view_if_needed(); pg.screenshot(path="/tmp/shots/crm-encerradas-cel.png")
    print("ERRS",errs); assert not errs; b.close()
