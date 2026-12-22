"""Cérebro da marca: mapa de categorias, filtro, nova regra, pausar e remover, com dados simulados (nada toca a produção).
Rode depois de iniciar o vite preview na porta 4173 (ou defina BASE)."""
import os
exec(open(os.path.join(os.path.dirname(os.path.abspath(__file__)),"teste-aprovacoes.py")).read().split("st=lambda i:")[0])
def M(i,cat,texto,fonte="agente",ativo=True): return {"id":f"m{i}","cliente_id":"c1","categoria":cat,"texto":texto,"fonte":fonte,"ativo":ativo,"criado_em":f"2026-12-{20-i%9:02d}T14:30:00Z"}
TAB["marca_memoria"]=[
    M(1,"posicionamento","Marca próxima e prática, que acompanha o dono do negócio de perto e mostra o caminho com exemplos do dia a dia da região."),
    M(2,"posicionamento","Fala de resultado como consequência de método e constância, sem prometer número."),
    M(3,"publico","Donos de pequenos negócios que cuidam de tudo sozinhos, têm pouco tempo e já tentaram anunciar sem entender o que funcionou. Decidem rápido quando percebem que alguém vai organizar o processo, mas desconfiam de termos técnicos e de pacotes prontos."),
    M(4,"oferta","Prioridade do trimestre: gestão de conteúdo com captação mensal."),
    M(5,"regra","Sem emoji nas artes.","feedback"),
    M(6,"regra","Preços e prazos só aparecem no conteúdo depois de aprovados.","manual"),
    M(7,"regra","Toda arte precisa ter um único foco. Se houver mais de uma mensagem, dividir em carrossel: a capa traz a ideia principal, as telas do meio explicam um ponto por vez e a última tela leva para a conversa no WhatsApp. Evitar blocos longos de texto e nunca repetir na arte a frase que já está na legenda.","feedback"),
    M(8,"regra","Usar fotos reais da equipe sempre que houver captação recente.","feedback"),
    M(9,"regra","Terminar a legenda com uma pergunta simples ou um convite direto.","feedback",False),
    M(10,"compliance","Não citar nome ou imagem de cliente sem autorização por escrito."),
    M(11,"aprendizado","Carrosséis com passo a passo recebem mais salvamentos do que posts de frase. Vale transformar dúvidas frequentes em listas curtas, com uma ação por tela.","resultado"),
    M(12,"aprendizado","Vídeos gravados no local seguram mais a atenção do que os de estúdio.","resultado")]
MUD=[]
def h(route):
    r=route.request
    if "/rest/v1/marca_memoria" in r.url and r.method in ("POST","PATCH","DELETE"):
        MUD.append((r.method,r.url,r.post_data)); return route.fulfill(json=[],status=201)
    return handle2(route)
with sync_playwright() as p:
    b=p.chromium.launch(); errs=[]
    def abrir(w,alt):
        ctx=b.new_context(viewport={"width":w,"height":alt},device_scale_factor=2)
        ctx.route("**/*.supabase.co/**", h)
        ctx.add_init_script(f"localStorage.setItem('sb-lqlnsbnafbccyesdaqhj-auth-token', {json.dumps(json.dumps(sess))});")
        pg=ctx.new_page(); pg.set_default_timeout(5000); pg.on("pageerror", lambda e: errs.append(str(e)[:300]))
        pg.goto(BASE+"/clientes/c1/cerebro"); pg.wait_for_timeout(1500)
        assert pg.evaluate("document.documentElement.scrollWidth<=innerWidth"), f"rolagem lateral em {w}px"
        return pg
    pg=abrir(1440,950); pg.screenshot(path="/tmp/shots/cerebro.png",full_page=True)
    notas=pg.locator(".cerebro-nota"); assert notas.count()==12
    assert "Terminar a legenda" in pg.locator(".cerebro-grupo[data-cat=regra] .cerebro-nota").last.inner_text()
    pg.locator(".cerebro-cat[data-cat=aprendizado]").click(); assert notas.count()==2
    pg.screenshot(path="/tmp/shots/cerebro-filtro.png",full_page=True)
    pg.get_by_label("Nova regra ou aprendizado").fill("Teste de aprendizado"); pg.get_by_role("button",name="Adicionar").click(); pg.wait_for_timeout(300)
    assert MUD[-1][0]=="POST" and '"categoria":"aprendizado"' in MUD[-1][2] and '"fonte":"manual"' in MUD[-1][2],MUD
    pg.locator(".cerebro-cat[data-cat=tom]").click(); assert pg.get_by_text("Nada em Tom de voz ainda.").count()==1
    pg.get_by_role("button",name="Ver tudo").click(); assert notas.count()==12
    notas.first.get_by_role("switch").click(); pg.wait_for_timeout(300); assert MUD[-1][0]=="PATCH" and '"ativo":false' in MUD[-1][2],MUD
    notas.first.get_by_role("button",name="Remover regra").click(); pg.wait_for_timeout(300); assert MUD[-1][0]=="DELETE",MUD
    abrir(900,1000).screenshot(path="/tmp/shots/cerebro-tablet.png",full_page=True)
    abrir(390,844).screenshot(path="/tmp/shots/cerebro-cel.png",full_page=True)
    assert not errs,errs
    b.close()
print("OK cérebro da marca")
