"""Abre os principais modais e fluxos com dados simulados. Rode depois de iniciar o vite preview na porta 4173."""
import sys, os
sys.argv=["x","/__none__"]
src=open(os.path.join(os.path.dirname(os.path.abspath(__file__)),"teste-telas.py")).read().split("with sync_playwright() as p:")[0]
exec(src)
from playwright.sync_api import sync_playwright
steps=[("/crm","Nova oportunidade"),("/clientes","Novo cliente"),("/clientes/c1/conteudo","Novo conteúdo"),("/clientes/c1/conteudo?post=p1",None),("/tarefas/c1","Nova tarefa"),("/tarefas/c1","Pessoas"),("/tarefas/c1","Lembretes"),("/clientes/c1","Portal do cliente"),("/clientes/c1","Editar cliente"),("/agentes","Configurar"),("/agentes","Falar com o Diretor"),("/automacoes",None),("/aprovacoes","Pedir ajuste e refazer"),("/crm","Histórico"),("/clientes/c1/conteudo","Gerar calendário com IA"),("/clientes/c1","Falar com o Diretor"),("/agentes/especialistas","Falar com o Diretor"),("/agentes/especialistas","Gerar chave")]
with sync_playwright() as p:
    b=p.chromium.launch(); ctx=b.new_context(viewport={"width":1440,"height":900})
    ctx.route("**/*.supabase.co/**", handle)
    ctx.route("https://fonts.googleapis.com/**", lambda r: r.fulfill(status=200, body="", content_type="text/css"))
    ctx.add_init_script(f"localStorage.setItem('sb-lqlnsbnafbccyesdaqhj-auth-token', {json.dumps(json.dumps(sess))});")
    pg=ctx.new_page(); errs=[]
    pg.on("pageerror", lambda e: errs.append(str(e)[:300]))
    for i,(r,btn) in enumerate(steps):
        pg.goto(BASE+r); pg.wait_for_timeout(1200)
        if btn:
            try: pg.get_by_role("button", name=btn).first.click(timeout=3000)
            except Exception as e: print("NOBTN",r,btn,str(e)[:80]); continue
            pg.wait_for_timeout(700)
        dlg=pg.locator(".modal,.drawer").first
        t=dlg.inner_text()[:90].replace("\n"," | ") if dlg.count() else "(sem modal)"
        pg.screenshot(path=f"/tmp/shots/m{i}.png")
        print(i,r,btn,"→",t)
    print("ERRS",errs); b.close()
