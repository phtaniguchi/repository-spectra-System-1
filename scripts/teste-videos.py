"""Vídeos brutos: envio em pedaços, leitura, permissão e exclusão, com o espaço de vídeos (R2) simulado neste computador.
Uso: npm run build && npx wrangler dev --port 8787 --var SUPABASE_URL:http://localhost:8799   (noutro terminal)
     python3 scripts/teste-videos.py"""
import sys, os, threading, hashlib, urllib.request, urllib.error
from http.server import BaseHTTPRequestHandler, HTTPServer
os.environ["BASE"]=W="http://localhost:8787"
sys.argv=["x","/__none__"]
exec(open(os.path.join(os.path.dirname(os.path.abspath(__file__)),"teste-telas.py")).read().split("with sync_playwright() as p:")[0])
class Banco(BaseHTTPRequestHandler):  # responde só à pergunta "pode mexer em arquivos?"
    def do_POST(s):
        s.rfile.read(int(s.headers.get("Content-Length",0))); t=s.headers.get("Authorization","")
        c,b=(200,b"true") if t=="Bearer x.y.z" else (200,b"false") if t=="Bearer sem.per.missao" else (401,b"{}")
        s.send_response(c); s.send_header("Content-Type","application/json"); s.send_header("Content-Length",str(len(b))); s.end_headers(); s.wfile.write(b)
    def log_message(s,*a): pass
threading.Thread(target=HTTPServer(("localhost",8799),Banco).serve_forever,daemon=True).start()
def api(m,c,tk=None,corpo=None,**h):
    q=urllib.request.Request(W+c,method=m,data=corpo,headers={**({"Authorization":"Bearer "+tk} if tk else {}),**h})
    try: r=urllib.request.urlopen(q)
    except urllib.error.HTTPError as e: r=e
    return r.status,r.read(),r.headers
novo=json.dumps({"nome":"a.mov","tipo":"video/quicktime","tamanho":10}).encode()
for tk,esp in ((None,401),("falso",401),("sem.per.missao",403)):
    for m,c in (("POST","/api/videos"),("GET","/api/videos"),("DELETE","/api/videos/"+"a"*40+".mov"),("PUT","/api/videos/"+"a"*40+".mov/partes/1?envio=x")):
        assert api(m,c,tk,novo if m!="GET" else None)[0]==esp,(tk,m,c)
assert api("GET","/api/videos/../../x")[0] in (404,401,200) and api("GET","/api/videos/qualquer.mov")[0]==404
assert api("POST","/api/videos","x.y.z",json.dumps({"nome":"a.html","tipo":"text/html","tamanho":10}).encode())[0]==415
assert api("POST","/api/videos","x.y.z",json.dumps({"nome":"a.mov","tamanho":11*1024**3}).encode())[0]==413
reel=json.loads(json.dumps(post)); reel["id"]="r1"; d=reel["data"]; d.update(titulo="Reel dos bastidores",formato="Reels"); d["etapas"]["roteiro"]={"texto":"Cena 1","status":"Aprovado"}
TAB["posts"].append(reel)
video=os.urandom(60*1024*1024+123); arq=os.path.join("/tmp","bruto teste.mov"); open(arq,"wb").write(video)
with sync_playwright() as p:
    b=p.chromium.launch(); ctx=b.new_context(viewport={"width":1440,"height":950},device_scale_factor=2)
    ctx.route("**/*.supabase.co/**", handle)
    ctx.route("https://fonts.googleapis.com/**", lambda r: r.fulfill(status=200, body="", content_type="text/css"))
    ctx.add_init_script(f"localStorage.setItem('sb-lqlnsbnafbccyesdaqhj-auth-token', {json.dumps(json.dumps(sess))});")
    pg=ctx.new_page(); pg.set_default_timeout(8000); errs=[]; pg.on("pageerror", lambda e: errs.append(str(e)[:300]))
    # a internet cai em todos os pedaços 3: o envio para, e "Continuar" retoma sem repetir o que já foi
    cai={"on":True}; partes=[]
    def rede(r):
        if r.request.method=="PUT":
            n=r.request.url.split("/partes/")[1].split("?")[0]
            if n=="3" and cai["on"]: return r.fulfill(status=400,json={"erro":"queda simulada"})
            partes.append(n)
        r.continue_()
    ctx.route("**/api/videos/**",rede)
    pg.goto(W+"/clientes/c1/conteudo"); pg.wait_for_timeout(900); pg.get_by_role("tab",name="Gravação").click()
    v=pg.get_by_role("group",name="Material bruto"); v.locator("input[type=file]").set_input_files(arq)
    v.get_by_role("button",name="Continuar").wait_for(timeout=60000); assert "queda simulada" in v.inner_text(); pg.screenshot(path="/tmp/shots/vid-parou.png"); antes=list(partes)
    cai["on"]=False; v.get_by_role("button",name="Continuar").click(); v.get_by_role("progressbar").wait_for(state="detached",timeout=60000)
    assert len(partes)==len(set(partes))==8,(antes,partes)
    a=[json.loads(c) for u,c in CHAMADAS if "/rest/v1/arquivos" in u and c][-1]; reg=a["data"]; assert reg["postId"]=="r1" and reg["tamanho"]==len(video) and reg["videoId"] and "assetId" not in reg,a
    vid="/api/videos/"+reg["videoId"]
    s,c,h=api("GET",vid); assert s==200 and hashlib.sha256(c).digest()==hashlib.sha256(video).digest() and h["Content-Type"]=="video/quicktime"
    s,c,h=api("GET",vid,Range="bytes=100-199"); assert s==206 and c==video[100:200] and h["Content-Range"]==f"bytes 100-199/{len(video)}",(s,h["Content-Range"])
    s,c,h=api("GET",vid,Range="bytes=-50"); assert s==206 and c==video[-50:]
    s,c,h=api("GET",vid,**{"If-None-Match":h["ETag"]}); assert s==304
    s,c,h=api("GET",vid+"?baixar"); assert "bruto%20teste.mov" in h["Content-Disposition"]
    assert json.loads(api("GET","/api/videos","x.y.z")[1])["videos"]>=1
    # Arquivos: mostra, baixa e apaga de verdade
    TAB["arquivos"].append({"id":a["id"],"data":reg}); pg.goto(W+"/arquivos?cliente=c1"); pg.get_by_text("GB grátis").wait_for(); pg.screenshot(path="/tmp/shots/vid-arquivos.png",full_page=True)
    pg.get_by_role("button",name="Excluir bruto teste.mov").click(); pg.get_by_role("button",name="Excluir",exact=True).last.click(); pg.wait_for_timeout(900); assert api("GET",vid)[0]==404
    # cancelar no meio
    cai["on"]=True; TAB["arquivos"].pop(); pg.goto(W+"/clientes/c1/conteudo?post=r1"); pg.wait_for_timeout(900); g=pg.get_by_role("dialog"); g.get_by_role("tab",name="Mídia").or_(g.get_by_role("button",name="Mídia")).first.click()
    m=g.get_by_label("Material deste post"); m.locator("input[type=file]").first.set_input_files(arq); m.get_by_role("button",name="Continuar").wait_for(timeout=60000); m.scroll_into_view_if_needed(); pg.screenshot(path="/tmp/shots/vid-post.png")
    m.get_by_role("button",name="Cancelar o envio").click(); assert m.get_by_role("progressbar").count()==0
    pg.set_viewport_size({"width":390,"height":844}); pg.goto(W+"/clientes/c1/conteudo"); pg.wait_for_timeout(900); pg.get_by_role("tab",name="Gravação").click(); pg.wait_for_timeout(300); assert pg.evaluate("document.documentElement.scrollWidth")<=391; pg.screenshot(path="/tmp/shots/vid-cel.png")
    print("ERRS",errs); assert not errs; print("Vídeos brutos: tudo certo"); b.close(); os.remove(arq)
