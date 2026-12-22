"""Abre todas as telas com dados simulados (Supabase interceptado) e lista erros.
Uso: npm run build && npx vite preview --port 4173  (noutro terminal)  e depois  python3 scripts/teste-telas.py [rota ...]
Precisa de: pip install playwright && playwright install chromium"""
import json, time, sys, os
os.makedirs("/tmp/shots", exist_ok=True)
from playwright.sync_api import sync_playwright
BASE=os.environ.get("BASE","http://localhost:4173")
uid="11111111-1111-1111-1111-111111111111"
user={"id":uid,"aud":"authenticated","role":"authenticated","email":"equipe@exemplo.test","user_metadata":{"nome":"Pedro"},"app_metadata":{}}
sess={"access_token":"x.y.z","token_type":"bearer","expires_in":360000,"expires_at":int(time.time())+360000,"refresh_token":"r","user":user}
cli={"id":"c1","data":{"nome":"Spectra","segmento":"aceleradora de resultados","handle":"@spectra_aceleradora","status":"Ativo","tipo":"Recorrente","servicos":["Conteúdo orgânico"],"cor":"#6a45c9","meta":{"mensalidade":3000}}}
cli2={"id":"c2","data":{"nome":"Cliente Exemplo","segmento":"Comércio local","status":"Ativo","tipo":"Recorrente","cor":"#3e7bc4"}}
post={"id":"p1","data":{"clienteId":"c1","titulo":"Post de exemplo","data":"2026-12-01","hora":"10:00","mes":"2026-12","canal":"Feed","formato":"Estático","redes":["Instagram","Facebook"],"publicacao":"Não programado","status":"Rascunho",
 "etapas":{"tema":{"texto":"Tema de exemplo","refs":["","",""],"status":"Rascunho"},"roteiro":{"texto":"","status":"Rascunho"},"direcao":{"texto":"","status":"Rascunho"},"midia":{"itens":[],"status":"Rascunho"},"legenda":{"texto":"","status":"Rascunho"}}}}
tarefa={"id":"t1","data":{"clienteId":"c1","titulo":"relatório mensal","grupoId":"escopo-principal","status":"A fazer","data":"2026-11-05","pessoas":[uid],"entrega":{"mostrarNoCliente":True,"arquivos":[]}}}
grupos=[{"id":"escopo-principal","data":{"nome":"Escopo principal","frequencia":"pontual","cor":"#6a45c9"}},{"id":"tarefas-recorrentes","data":{"nome":"Tarefas recorrentes","frequencia":"mensal","cor":"#c98a12"}}]
opp={"id":"o1","data":{"nome":"Café Serra","estagio":"diagnostico","status":"Ativo","valor":2500,"proximoPasso":"2026-12-09","servicos":["Tráfego pago"],"origem":"Indicação"}}
agentes=[{"id":"estrategista","nome":"Estrategista","funcao":"Estratégia","descricao":"Planeja","ferramentas":[],"autonomia":{"gerar_briefing":"aprovar","buscar_datas":"avisa"},"modelo":"m","ativo":True,"limite_custo_mensal":80,"prompt_sistema":"x","cor":"#6A45C9"},
 {"id":"qa","nome":"Revisor de compliance","funcao":"Qualidade","descricao":"Revisa","ferramentas":[],"autonomia":{"revisar_compliance":"sozinho"},"modelo":"m","ativo":True,"limite_custo_mensal":30,"prompt_sistema":"x","cor":"#B4382F"}]
aprov=[{"id":"a1","execucao_id":None,"agente_id":"estrategista","cliente_id":"c1","tipo":"gerar_briefing","titulo":"Perguntas do kickoff","resumo":"30 perguntas","conteudo":{"resultado":"1. Pergunta"},"checagens":[{"regra":"Sem promessas","ok":True},{"regra":"CRP","ok":False,"nota":"x"}],"status":"pendente","prioridade":"alta","feedback":None,"decidido_por":None,"decidido_em":None,"criado_em":"2026-12-09T20:00:00Z"},
 {"id":"a2","execucao_id":None,"agente_id":"designer","cliente_id":"c1","tipo":"criar_arte","titulo":"Arte volta às aulas","resumo":"2 artes","conteudo":{"titulo":"Arte","artes":[{"id":"esp-a-1.png","nome":"Tela 1 - capa","formato":"4:5"},{"id":"esp-a-2.png","nome":"Stories","formato":"9:16"}],"post_id":"p1"},"checagens":[{"regra":"Texto da arte","ok":True}],"status":"pendente","prioridade":"alta","feedback":None,"decidido_por":None,"decidido_em":None,"criado_em":"2026-12-09T20:00:00Z"}]
execs=[{"id":"e1","agente_id":"estrategista","cliente_id":"c1","acao":"gerar_briefing","gatilho":"manual","entrada":{},"saida":{"resultado":"ok"},"status":"aguardando_aprovacao","custo_usd":0.12,"tokens_entrada":1000,"tokens_saida":2000,"duracao_ms":4000,"erro":None,"criado_em":"2026-12-09T20:00:00Z"}]
agora=time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime())
agentes.append({"id":"redator","nome":"Redator","funcao":"Roteiros e legendas","descricao":"Escreve","ferramentas":[],"autonomia":{"escrever_post":"aprovar","reescrever_com_feedback":"aprovar"},"modelo":"m","ativo":True,"limite_custo_mensal":60,"prompt_sistema":"x","cor":"#3E7BC4"})
def dem(i,st,**k):
    d={"id":f"d{i}","agente_id":"redator","cliente_id":"c1","tipo":"escrever_post","titulo":f"Pedido {i}","instrucoes":"4 posts da semana","entrada":{},"prioridade":"normal","status":st,"tentativas":1,"pego_por":"Mac do Pedro","pego_em":agora,"entregue_em":agora,"resultado":None,"arquivos":[],"erro":None,"aprovacao_id":None,"criado_por":uid,"criado_em":"2026-12-10T12:00:00Z","atualizado_em":agora}
    d.update(k); return d
demandas=[dem(1,"na_fila",prioridade="alta"),dem(2,"em_producao"),dem(3,"entregue"),dem(4,"aguardando_cota"),dem(5,"erro",erro="Parou no meio 3 vezes.")]
batimento=[{"chave_id":"k1","nome":"Mac do Pedro","visto_em":agora,"info":{"especialistas":["redator","estrategista","designer"],"aprendizados":{"redator":{"total":4,"ultimos":["Hashtag de cidade só com localização confirmada","Em data comemorativa, uma ligação leve com o negócio basta"]}}}}]
propostas=[{"id":"pr1","agente_id":"redator","habilidade":"legenda","motivo":"Evitar hashtag de cidade sem confirmação","texto_atual":"---\nname: legenda\n---\n\n# Legenda\n\n6. Hashtags: de 3 a 5.","texto_novo":"---\nname: legenda\n---\n\n# Legenda\n\n6. Hashtags: de 3 a 5, cidade só se confirmada.","demanda_id":None,"status":"pendente","comentario":None,"decidido_por":None,"decidido_em":None,"aplicada_em":None,"erro":None,"criado_em":agora},
 {"id":"pr2","agente_id":"redator","habilidade":"carrossel","motivo":"Datas comemorativas","texto_atual":"a","texto_novo":"b","demanda_id":None,"status":"aplicada","comentario":"ok","decidido_por":uid,"decidido_em":agora,"aplicada_em":agora,"erro":None,"criado_em":agora}]
aprov.append({"id":"a3","execucao_id":None,"agente_id":"designer","cliente_id":"c1","tipo":"criar_kit_visual","titulo":"Kit visual: Spectra","resumo":"Preservado do logo enviado","conteudo":{"titulo":"Kit","kit":{"essencia":"Acolhedora e direta","cores":[{"hex":"#6A45C9","nome":"Violeta","proporcao":50},{"hex":"#F2B23A","nome":"Âmbar","proporcao":20}],"fontes":[{"familia":"Space Grotesk","web":"Space Grotesk","uso":"Títulos"}],"usosIncorretos":["Esticar o logo"]},"logo_id":"logo.png","uso_das_referencias":[{"referencia":"link-1.png","o_que_aproveitei":"respiro","como_ficou_proprio":"grade própria"}],"artes":[{"id":"esp-k-1.png","nome":"Prancha do kit","formato":"1:1"}]},"checagens":[{"regra":"Referências só como direção","ok":True}],"status":"pendente","prioridade":"normal","feedback":None,"decidido_por":None,"decidido_em":None,"criado_em":"2026-12-09T21:00:00Z"})
kit={"id":"c1-kit","data":{"clienteId":"c1","modo":"Preservar identidade atual","direcionamento":"Mais acolhedor","logoId":"logo.png","arquivosMarca":[{"id":"logo.png","nome":"logo.png","tipo":"image/png"},{"id":"manual.pdf","nome":"manual.pdf","tipo":"application/pdf"}],"refsLinks":["https://exemplo.com/referencia"],"refsArquivos":[{"id":"ref.png","nome":"ref.png","tipo":"image/png"}],"cores":[],"fontes":[]}}
chaves=[{"id":"k1","nome":"Mac do Pedro","ativo":True,"criado_em":"2026-12-10T12:00:00Z"}]
autos=[{"id":"au1","nome":"Onboarding","descricao":"d","gatilho":{"tipo":"oportunidade_ganha"},"passos":[{"agente_id":"estrategista","acao":"gerar_briefing","autonomia":"aprovar"}],"ativo":False,"ultima_execucao":None,"execucoes":0},{"id":"au2","nome":"Relatório semanal ao cliente","descricao":"d","gatilho":{"tipo":"agenda","frequencia":"semanal","diaSemana":1,"hora":"08:30"},"passos":[{"agente_id":"analista","acao":"analisar_resultados","autonomia":"aprovar"},{"agente_id":"atendimento","acao":"relatorio_semanal","autonomia":"aprovar"}],"ativo":True,"ultima_execucao":"2026-12-07T11:30:00Z","execucoes":3}]
TAB={"profiles":[{"id":uid,"email":"equipe@exemplo.test","nome":"Pedro","papel":"admin","suspenso":False,"permissoes":None}],"clientes":[cli,cli2],"posts":[post],"tarefas":[tarefa],"grupos_tarefa":grupos,"oportunidades":[opp],
 "agentes":agentes,"aprovacoes":aprov,"agente_execucoes":execs,"automacoes":autos,"xp_eventos":[{"id":"x1","user_id":uid,"tipo":"aprovar","pontos":5,"ref":None,"cliente_id":None,"criado_em":"2026-12-09T20:00:00Z"}],"marca_memoria":[],"demandas":demandas,"especialistas_batimento":batimento,"especialistas_chaves":chaves,"propostas_habilidade":propostas,"kits_visuais":[kit],"config":[{"id":"pastas-c1","data":{"clienteId":"c1","pastas":["Campanha de Natal"]}}],
 "arquivos":[{"id":"ar1","data":{"clienteId":"c1","nome":"natal.png","tipo":"image/png","pasta":"Campanha de Natal","assetId":"natal.png","em":"2026-12-09T20:00:00Z"}}],
 "captacoes":[{"id":"cp1","data":{"clienteId":"c1","nome":"Gravação dezembro","brutos":[],"editados":[],"status":"Organizando","em":"2026-12-09T20:00:00Z"}}]}
TAB["meta_conexoes"]=[{"id":"mc1","cliente_id":"c1","rede":"instagram","via":"facebook","conta_id":"20","nome":"Spectra","usuario":"spectra_aceleradora","foto_url":None,"pagina_id":"10","status":"ativa","token_expira_em":None,"pelo_cliente":False,"conectado_em":agora,"metricas_em":agora},
 {"id":"mc2","cliente_id":"c1","rede":"facebook","via":"facebook","conta_id":"10","nome":"Spectra Aceleradora","usuario":None,"foto_url":None,"pagina_id":None,"status":"expirada","token_expira_em":"2026-12-01T00:00:00Z","pelo_cliente":True,"conectado_em":agora}]
import datetime as _dt
_hoje=_dt.date.today()
TAB["meta_metricas_diarias"]=[{"id":f"d{i}","conexao_id":"mc1","cliente_id":"c1","rede":"instagram","dia":str(_hoje-_dt.timedelta(days=i)),"seguidores":1520-i*2,"alcance":300+(i*37)%250,"visualizacoes":900+(i*53)%400,"visitas_perfil":20+(i*7)%15,"interacoes":40+(i*11)%30,"contas_engajadas":30,"cliques_site":2,"extras":{},"coletado_em":agora} for i in range(60,0,-1)]
TAB["meta_publicacoes"]=[{"id":f"mp{i}","conexao_id":"mc1","cliente_id":"c1","rede":"instagram","midia_id":str(i),"publicado_em":str(_hoje-_dt.timedelta(days=i*3))+"T13:00:00+00:00","tipo":["REELS","FEED","CAROUSEL_ALBUM"][i%3],"legenda":f"Post de teste número {i} com uma legenda um pouco mais longa","link":"https://instagram.com/p/x","miniatura":None,"alcance":1500-i*120,"visualizacoes":3000-i*200,"curtidas":80-i*5,"comentarios":9-i,"salvos":12-i,"compartilhamentos":4,"interacoes":100-i*7,"atualizado_em":agora} for i in range(1,8)]
TAB["meta_historico"]=[{"id":"h1","rede":"instagram","conta":"spectra_aceleradora","evento":"conectado","detalhe":"via Facebook","pelo_cliente":False,"em":agora}]
TAB["portal_acessos"]=[{"token":"tok","ativo":True}]
RPC={"meta_candidatas":{"cliente_id":"c1","cliente":"Spectra","via":"facebook","status":"autorizado","contas":[{"id":"fb:10","rede":"facebook","conta_id":"10","nome":"Spectra Aceleradora","ja_ligada":True},{"id":"ig:20","rede":"instagram","conta_id":"20","nome":"Spectra","usuario":"spectra_aceleradora","pagina_id":"10","ja_ligada":False},{"id":"fb:99","rede":"facebook","conta_id":"99","nome":"Outro cliente","ja_ligada":False}]},
 "meta_conectar_dados":{"cliente":{"id":"c1","nome":"Spectra"},"conexoes":[{"rede":"instagram","usuario":"spectra_aceleradora","status":"ativa"}]}}
# Publicação nas redes: um post pronto (p2), um já com publicações (p3) e um item na fila de aprovação
import copy as _cp, struct as _st, zlib as _zl
def _png(w,h):
    c=lambda t,d: _st.pack(">I",len(d))+t+d+_st.pack(">I",_zl.crc32(t+d))
    return b"\x89PNG\r\n\x1a\n"+c(b"IHDR",_st.pack(">IIBBBBB",w,h,8,2,0,0,0))+c(b"IDAT",_zl.compress((b"\0"+b"\x6a\x45\xc9"*w)*h))+c(b"IEND",b"")
PNG=_png(1080,1350)
_amanha=str(_hoje+_dt.timedelta(days=1))
def _pronto(i):
    p=_cp.deepcopy(post); p["id"]=i; d=p["data"]; d.update(titulo=f"Post pronto {i}",data=_amanha,mes=_amanha[:7],status="Aprovado")
    for e in d["etapas"].values(): e["status"]="Aprovado"
    d["etapas"]["legenda"]["texto"]="Legenda final do post."; d["etapas"]["midia"]["itens"]=[{"id":"arte.png","nome":"arte.png","tipo":"image/png"}]; return p
TAB["posts"]+=[_pronto("p2"),_pronto("p3")]
TAB["meta_envios"]=[{"id":f"en{i}","grupo":"g1","cliente_id":"c1","post_id":"p3","conexao_id":cx,"rede":rd,"conta":ct,"formato":"imagem","quando":agora,"status":s,"aprovado_em":agora,"link":lk,"publicado_em":agora if s=="publicado" else None,"erro":er,"criado_em":agora}
 for i,(cx,rd,ct,s,lk,er) in enumerate([("mc1","instagram","@spectra_aceleradora","publicado","https://instagram.com/p/x",None),("mc2","facebook","Spectra Aceleradora","erro",None,"A conta não está conectada. Reconecte na aba Redes e tente de novo.")])]
aprov.append({"id":"a4","execucao_id":None,"agente_id":"qa","cliente_id":"c1","tipo":"revisar_publicacao","titulo":"Publicar: Post pronto","resumo":"Versão final revisada.","conteudo":{"publicacao":{"grupo":"g2","contas":[{"rede":"instagram","conta":"@spectra_aceleradora"}],"formato":"imagem","legenda":"Legenda final do post.","midias":[{"id":"arte.jpg","tipo":"image/jpeg"}],"capa_id":None,"quando":_amanha+"T13:00:00Z"}},"checagens":[{"regra":"Sem promessas","ok":True}],"status":"pendente","prioridade":"normal","feedback":None,"decidido_por":None,"decidido_em":None,"criado_em":agora})
TAB["post_cliente"]=[{"post_id":i,"cliente_id":"c1","status":"aprovado","etapas":None,"nota":None,"em":agora} for i in ("p2","p3")]
CHAMADAS=[]
def handle(route):
    url=route.request.url
    if route.request.method!="GET": CHAMADAS.append((url.split(".co")[1], route.request.post_data if "/rpc/" in url or "/rest/" in url else None))
    if "/storage/v1/" in url:
        if route.request.method=="OPTIONS" or route.request.method=="POST": return route.fulfill(json={"Key":"ok"}, headers={"access-control-allow-origin":"*","access-control-allow-headers":"*"})
        return route.fulfill(body=PNG, content_type="image/png", headers={"access-control-allow-origin":"*"})
    if "/auth/v1/user" in url: return route.fulfill(json=user)
    if "/auth/v1/" in url: return route.fulfill(json=sess)
    if "/rest/v1/rpc/" in url: return route.fulfill(json=RPC.get(url.split("/rpc/")[1].split("?")[0]))
    if "/rest/v1/" in url:
        t=url.split("/rest/v1/")[1].split("?")[0]
        rows=TAB.get(t,[])
        if t=="posts" and "?id=eq." in url or t=="posts" and "&id=eq." in url: rows=[r for r in rows if "id=eq."+r["id"] in url]
        if t=="meta_envios" and "post_id=eq." in url: rows=[r for r in rows if "post_id=eq."+r["post_id"] in url]
        if "id=eq." in url and t in ("profiles",):
            return route.fulfill(json=rows[0])
        if route.request.method in ("POST","PATCH","DELETE"): return route.fulfill(json=[] , status=201)
        if "maybeSingle" in url or route.request.headers.get("accept","").startswith("application/vnd.pgrst.object"):
            return route.fulfill(json=rows[0] if rows else None)
        return route.fulfill(json=rows, headers={"content-range":f"0-{len(rows)}/{len(rows)}"})
    return route.fulfill(status=404, body="")
routes=sys.argv[1:] or ["/","/aprovacoes","/crm","/clientes","/clientes/c1","/clientes/c1/cerebro","/clientes/c1/briefing","/clientes/c1/visual","/clientes/c1/datas","/clientes/c1/central","/clientes/c1/conteudo","/clientes/c1/entregas","/clientes/c1/redes","/clientes/c1/mensagens","/conteudo","/tarefas","/tarefas/c1","/arquivos?cliente=c1","/agentes","/automacoes","/execucoes","/agentes/video","/agentes/designer","/agentes/especialistas","/margem","/jogo","/equipe"]
with sync_playwright() as p:
    b=p.chromium.launch(); ctx=b.new_context(viewport={"width":1440,"height":900})
    ctx.route("**/*.supabase.co/**", handle)
    ctx.route("https://fonts.googleapis.com/**", lambda r: r.fulfill(status=200, body="", content_type="text/css"))
    ctx.add_init_script(f"localStorage.setItem('sb-lqlnsbnafbccyesdaqhj-auth-token', {json.dumps(json.dumps(sess))});")
    pg=ctx.new_page(); errs={}
    cur={"r":""}
    pg.on("pageerror", lambda e: errs.setdefault(cur["r"],[]).append(str(e)[:300]))
    pg.on("console", lambda m: errs.setdefault(cur["r"],[]).append("console:"+m.text[:200]) if m.type=="error" and "WebSocket" not in m.text and "Failed to load resource" not in m.text else None)
    for r in routes:
        cur["r"]=r
        pg.goto(BASE+r, wait_until="domcontentloaded"); pg.wait_for_timeout(1500)
        name=r.strip("/").replace("/","_").replace("?","_").replace("=","_") or "home"
        pg.screenshot(path=f"/tmp/shots/{name}.png", full_page=True)
        txt=pg.inner_text("body")[:120].replace("\n"," | ")
        print(r, "→", txt)
    print("ERRS", json.dumps(errs, ensure_ascii=False, indent=1))
    b.close()
