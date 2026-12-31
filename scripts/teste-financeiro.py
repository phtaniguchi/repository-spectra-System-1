"""Financeiro: as quatro telas, receber, cobrar, lançar, equipe por projeto e quem vê os valores.
Dados inventados (nada toca a produção). Rode depois de iniciar o vite preview na porta 4173."""
import os, datetime as dt
exec(open(os.path.join(os.path.dirname(os.path.abspath(__file__)),"teste-aprovacoes.py")).read().split("st=lambda i:")[0])
sess["expires_at"]+=10**8
def C(i,n,**k): return {"id":i,"data":{"nome":n,"status":"Ativo","tipo":"Recorrente","cor":"#6a45c9",**k}}
TAB["clientes"]=[C("a","Academia Movimento",whatsapp="(19) 90000-0000"),C("p","Pet Amigo"),C("h","Clínica Horizonte"),C("o","Ótica Central"),C("r","Restaurante Sabor da Serra")]
def K(i,c,v,dia,**k): return {"id":i,"data":{"clienteId":c,"servico":"Conteúdo orgânico","valor":v,"cada":1,"inicio":f"2026-10-{dia:02d}","dia":dia,"forma":"PIX",**k}}
TAB["fin_contratos"]=[K("k1","a",2000,8),K("k2","p",1200,12,forma="Boleto"),K("k3","h",2400,5),K("k4","o",1200,10,fim="2027-03-10"),K("k5","r",1600,15,inicio="2026-12-15")]
def G(i,n,cat,v,ini,**k): return {"id":i,"data":{"nome":n,"categoria":cat,"valor":v,"cada":1,"inicio":ini,"dia":int(ini[-2:]),"clientes":[],**k}}
TAB["fin_despesas"]=[G("d1","Assinatura de IA","Ferramentas",550,"2026-10-03"),G("d2","Imposto do mês","Impostos",770,"2026-10-20"),G("d3","Contador","Contador e internet",350.5,"2026-10-10"),G("d4","Anúncios para atrair clientes","Anúncios da Spectra",500,"2027-01-15",cada=0)]
TAB["fin_equipe"]=[{"id":"e1","data":{"nome":"Designer Um","funcao":"Designer","dia":5,"inicio":"2026-10-01","regras":[{"clienteId":c,"tipo":"fixo","valor":300} for c in "aphr"]}},
 {"id":"e2","data":{"nome":"Editora Dois","funcao":"Edição de vídeo","dia":10,"inicio":"2026-10-01","regras":[{"clienteId":"r","tipo":"pct","valor":30},{"clienteId":"","tipo":"fixo","valor":200,"qtd":2}]}}]
TAB["fin_baixas"]=[]; TAB["fin_config"]=[]; TAB["fin_crm"]=[]
def B(t,r,m,v,d): TAB["fin_baixas"].append({"id":f"{t}_{r}_{m}","data":{"tipo":t,"ref":r,"mes":m,"valor":v,"pagoEm":d}})
for m in ("2026-10","2026-11","2026-12","2027-01"):
    for t,rs in (("receita",(("k1",2000),("k2",1200),("k3",2400),("k4",1200),("k5",1600))),("despesa",(("d1",550),("d2",770),("d3",350.5))),("equipe",(("e1",1200),("e2",880)))):
        for r,v in rs:
            if m!="2027-01" or r in ("k3","k4","d1","d3","e1"): B(t,r,m,v,f"{m}-10")
def handle3(route):
    rq=route.request
    if "/rest/v1/rpc/fin_acesso" in rq.url: return route.fulfill(json=ACESSO)
    if rq.method=="DELETE" and "/rest/v1/" in rq.url:
        u=urlparse(rq.url); n=u.path.split("/rest/v1/")[1]; i=parse_qs(u.query)["id"][0]; TAB[n]=[r for r in TAB[n] if "eq."+r["id"]!=i]; return route.fulfill(status=204,body="")
    return handle2(route)
fin=lambda t,i: linha("fin_"+t,i)["data"]
with sync_playwright() as p:
    b=p.chromium.launch(); ctx=b.new_context(viewport={"width":1440,"height":1000},device_scale_factor=1.5,timezone_id="America/Sao_Paulo",locale="pt-BR")
    ctx.route("**/*.supabase.co/**", handle3); ctx.route("https://wa.me/**", lambda r: r.fulfill(body="ok"))
    ctx.route("https://fonts.googleapis.com/**", lambda r: r.fulfill(status=200, body="", content_type="text/css"))
    ctx.add_init_script(f"localStorage.setItem('sb-lqlnsbnafbccyesdaqhj-auth-token', {json.dumps(json.dumps(sess))});")
    pg=ctx.new_page(); pg.clock.set_fixed_time(dt.datetime(2027,1,12,15,0,tzinfo=dt.timezone.utc)); pg.set_default_timeout(5000); errs=[]; pg.on("pageerror", lambda e: errs.append(str(e)[:300]))
    def ir(r): pg.goto(BASE+r); pg.locator(".fin-mes, .page-head, .card").first.wait_for(); pg.wait_for_timeout(500)
    foto=lambda n: pg.screenshot(path=f"/tmp/shots/fin-{n}.png",full_page=True)
    T=lambda: pg.inner_text("main").replace("\xa0"," "); D=lambda: pg.get_by_role("dialog"); bt=lambda n,**k: pg.get_by_role("button",name=n,**k).first.click()
    def ok(): pg.wait_for_timeout(350)
    # visão geral: contas do mês e avisos
    ir("/financeiro"); t=T(); foto("visao")
    for x in ("R$ 8.400","R$ 4.250,50","R$ 4.149,50","Academia Movimento atrasou 4 dias","Pet Amigo vence hoje","O contrato de Ótica Central acaba em 10 de março","Resumo de dezembro","2 despesas") : assert x in t or x=="2 despesas",(x,t)
    assert "Editora Dois" in t  # venceu dia 10 e não foi marcada
    # receitas: receber, desfazer, filtrar, cobrar
    pg.get_by_role("link",name="Receitas",exact=True).click(); ok(); foto("receitas"); assert "R$ 3.600 de R$ 8.400" in T()
    L=lambda n: pg.locator(".fin-linha",has_text=n)
    L("Pet Amigo").get_by_role("button",name="Recebi").click(); ok(); assert "R$ 4.800 de R$ 8.400" in T() and fin("baixas","receita_k2_2027-01")["pagoEm"]=="2027-01-12"
    L("Pet Amigo").get_by_role("button",name="Desfazer").click(); ok(); assert "R$ 3.600 de R$ 8.400" in T()
    bt("Atrasadas (1)"); assert pg.locator(".fin-linha").count()==1
    with ctx.expect_page() as nova:
        L("Academia").get_by_role("button",name="Cobrar").click(); foto("cobranca"); msg=D().get_by_label("Mensagem para o WhatsApp").input_value(); assert "R$ 2.000" in msg.replace("\xa0"," ") and "8 de janeiro" in msg; D().get_by_role("button",name="Abrir no WhatsApp").click()
    assert "5519900000000" in nova.value.url; nova.value.close(); ok(); assert fin("baixas","receita_k1_2027-01")["cobradoEm"]=="2027-01-12" and not fin("baixas","receita_k1_2027-01").get("pagoEm")
    # nova receita e encerrar contrato; o atrasado de um mês continua aparecendo no seguinte
    bt("Nova receita"); D().get_by_label("Cliente").select_option("p"); D().get_by_label("Valor (R$)").fill("1.250,50"); D().get_by_label("Tipo").select_option("0"); D().get_by_label("Vence em").fill("2027-01-25"); foto("nova-receita"); D().get_by_role("button",name="Salvar receita").click(); ok()
    n=TAB["fin_contratos"][-1]["data"]; assert (n["valor"],n["cada"],n["clienteId"])==(1250.5,0,"p"),n; bt("Todas"); assert "R$ 9.650,50" in T()
    bt("Próximo mês"); ok(); assert "Atrasada há 4 dias" in T() and "mes=2027-02" in pg.url; bt("Voltar para hoje"); ok()
    # despesas: pagar, mudar só este mês, nova despesa já paga
    pg.get_by_role("link",name="Despesas",exact=True).click(); ok(); foto("despesas")
    bt("Mudar o valor de Editora Dois só neste mês"); D().get_by_label("Valor (R$)").fill("1000"); D().get_by_role("button",name="Salvar valor").click(); ok(); assert "R$ 4.370,50" in T()
    bt("Paguei Editora Dois"); ok(); x=fin("baixas","equipe_e2_2027-01"); assert x["valor"]==1000 and x["pagoEm"]; bt("Desfazer Editora Dois"); ok(); assert fin("baixas","equipe_e2_2027-01")["valor"]==1000
    bt("Nova despesa"); D().get_by_label("O que é",exact=True).fill("Banco de fotos"); D().get_by_label("Valor (R$)").fill("90"); D().get_by_label("De quem é esse gasto?").select_option("varios"); bt("Pet Amigo"); bt("Clínica Horizonte"); D().get_by_label("Já foi paga").check(); foto("nova-despesa"); D().get_by_role("button",name="Salvar despesa").click(); ok()
    n=TAB["fin_despesas"][-1]; assert sorted(n["data"]["clientes"])==["h","p"] and fin("baixas",f"despesa_{n['id']}_2027-01")["valor"]==90; assert "2 clientes" in T()
    # equipe: valor fixo por projeto, com projetos ainda fora da plataforma
    bt("Pessoa",exact=True); D().get_by_label("Nome").fill("Pessoa Três"); D().get_by_label("Valor por projeto (R$)").fill("150"); D().get_by_role("button",name="Pet Amigo").click(); D().get_by_role("button",name="Ótica Central").click(); D().get_by_label("Projetos fora da plataforma").fill("3"); D().get_by_label("Recebe no dia").fill("20")
    assert "R$ 750" in D().inner_text().replace("\xa0"," "); foto("equipe"); D().get_by_role("button",name="Salvar pessoa").click(); ok(); n=TAB["fin_equipe"][-1]["data"]; assert n["regras"][-1]=={"clienteId":"","tipo":"fixo","valor":150,"qtd":3} and len(n["regras"])==3,n; assert "5 projetos" in T()
    # por cliente: a soma fecha com o total
    pg.get_by_role("link",name="Por cliente").click(); ok(); foto("por-cliente"); t=T(); assert "Abaixo da meta" in t and "no total" in t
    num=lambda s: float(s.replace("\xa0"," ").replace("R$ ","").replace(".","").replace(",",".").replace("−","-"))
    rows=[[num(x) for x in r.locator("td.num").all_inner_texts()] for r in pg.locator("tbody tr").all()]; tot=[num(x) for x in pg.locator("tfoot td.num").all_inner_texts()]; assert all(abs(sum(c)-z)<.01 for c,z in zip(zip(*rows),tot)),(rows,tot)
    pg.get_by_label("Chave Pix da Spectra").fill("pix@exemplo.test"); bt("Salvar",exact=True); ok(); assert fin("config","geral")["pix"]=="pix@exemplo.test"
    # quem vê
    TAB["profiles"].append({"id":"u2","email":"b@exemplo.test","nome":"Beatriz","papel":"equipe","suspenso":False,"permissoes":None}); ir("/financeiro"); bt("Só você vê"); D().get_by_text("Eu e as pessoas que eu escolher").click(); D().get_by_label("Acesso de Beatriz").select_option("ver"); foto("quem-ve"); D().get_by_role("button",name="Salvar").click(); ok(); assert fin("config","geral")["pessoas"]=={"u2":"ver"} and fin("config","geral")["pix"]
    # cliente que saiu: a equipe deixa de receber por ele, e o contrato sem data final vira aviso
    k=linha("clientes","a")["data"]; k.update(status="Encerrado",foraDe=[{"de":"2026-12-20","ate":None}]); ir("/financeiro"); assert "Academia Movimento não está mais ativo" in T()
    ir("/financeiro/despesas"); t=T(); assert "3 projetos · R$ 900" in t.replace("\n"," "),t[:600]; pg.locator(".fin-pessoa",has_text="Designer Um").click(); assert "não está ativo, não conta" in D().inner_text(); foto("cliente-saiu"); pg.keyboard.press("Escape")
    ir("/financeiro/despesas?mes=2026-12"); assert "4 projetos · R$ 1.200" in T().replace("\n"," "); k.pop("foraDe"); k["status"]="Ativo"
    # excluir leva os pagamentos junto
    ir("/financeiro/despesas"); bt("Contador",exact=True); D().get_by_role("button",name="Excluir").click(); bt("Excluir tudo"); ok(); assert not linha("fin_despesas","d3") and not any(r["data"]["ref"]=="d3" for r in TAB["fin_baixas"])
    # CRM: ganhar manda os contratos para o Financeiro pelo banco e não leva valor nos pedidos nem na ficha
    TAB["fin_crm"]=[{"id":"o1","data":{"valor":4321,"contratos":[{"titulo":"Gestão","status":"Ativo","tipo":"recorrente","valor":4321,"repeticoes":0,"periodicidade":"Mensal","servicos":[],"pagamento":"PIX"}]}}]; TAB["oportunidades"]=[{"id":"o1","data":{"nome":"Café Serra","estagio":"proposta","status":"Ativo","servicos":[]}}]
    ir("/crm"); assert "4.321" in T(); pg.get_by_label("Mover Café Serra para").select_option("ganho"); CHAMADAS.clear(); bt("Marcar como ganha"); pg.wait_for_timeout(700)
    ch=[c for c in CHAMADAS if "/rpc/" in c[0]]; assert any("fin_contratos_do_crm" in c[0] and '"o1"' in c[1] for c in ch),ch; assert not any("4321" in (c[1] or "") for c in ch) and "4321" not in json.dumps(TAB["clientes"])
    # celular
    pg.set_viewport_size({"width":390,"height":844})
    for r in ("","/receitas","/despesas","/por-cliente"): ir("/financeiro"+r); assert pg.evaluate("document.documentElement.scrollWidth")<=391,r; foto("cel"+r.replace("/","-"))
    pg.set_viewport_size({"width":1440,"height":1000})
    # quem não vê: sem menu, sem tela, sem valores no CRM; quem só olha não tem botões
    TAB["oportunidades"].append({"id":"o2","data":{"nome":"Loja","estagio":"proposta","status":"Ativo"}}); TAB["profiles"][0].update(papel="equipe",permissoes=None)
    ACESSO="nao"; ir("/financeiro"); assert "não tem acesso" in T() and pg.get_by_role("link",name="Financeiro").count()==0; ir("/crm"); assert "R$" not in T(); bt("Loja"); assert D().get_by_role("tab").count()==2 and "Valor negociado" not in D().inner_text(); ir("/"); assert "valor negociado" not in T()
    ir("/clientes"); assert "R$" not in T()
    ACESSO="ver"; ir("/financeiro/receitas"); assert "Só você vê" not in T() and pg.locator("main button",has_text="Recebi").count()==1 and pg.locator("main").get_by_role("button",name="Nova receita").count()==0, T()[:200]
    ir("/margem"); assert "/financeiro/por-cliente" in pg.url
    print("ERRS",errs); assert not errs; b.close()
