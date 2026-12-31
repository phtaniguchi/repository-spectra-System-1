"""Fotografa as páginas de exemplo dos estilos de carrossel (especialistas/agentes/designer/.claude/skills/estilos-de-carrossel).
Uso: python3 scripts/fotos-estilos.py <pasta das fotos 1.jpg, 2.jpg, 3.jpg> <pasta de saída> [--site]
Com --site, grava também as miniaturas que a tela mostra, em public/estilos-carrossel. As fotos precisam ser livres (CC0)."""
import base64, os, re, sys
from playwright.sync_api import sync_playwright
RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PASTA = os.path.join(RAIZ, "especialistas/agentes/designer/.claude/skills/estilos-de-carrossel")
fotos, saida, site = sys.argv[1], sys.argv[2], "--site" in sys.argv
os.makedirs(saida, exist_ok=True)
def foto(nome, n):
    for x in (f"{nome}-{n}.jpg", f"{n}.jpg"):
        c = os.path.join(fotos, x)
        if os.path.exists(c): return "data:image/jpeg;base64," + base64.b64encode(open(c, "rb").read()).decode()
    raise SystemExit(f"falta a foto {n}")
with sync_playwright() as p:
    b = p.chromium.launch()
    for arq in sorted(f for f in os.listdir(PASTA) if f.endswith(".html")):
        nome = arq[:-5]; html = re.sub(r"FOTO-(\d)", lambda m: foto(nome, m[1]), open(os.path.join(PASTA, arq), encoding="utf-8").read())
        pg = b.new_page(viewport={"width": 1080, "height": 1350}); pg.set_content(html); pg.evaluate("document.fonts.ready"); pg.wait_for_timeout(500)
        # texto para fora da tela ou da própria caixa é erro do modelo
        for r in pg.evaluate("""[...document.querySelectorAll('.tela')].flatMap((t,i)=>{const T=t.getBoundingClientRect();return [...t.querySelectorAll('h1,h2,p,span,b')].filter(e=>{const r=e.getBoundingClientRect();return r.left<T.left||r.right>T.right+1||r.top<T.top||r.bottom>T.bottom}).map(e=>(i+1)+': '+e.textContent.slice(0,40))})"""): print("FORA", nome, r)
        for i, t in enumerate(pg.locator(".tela").all(), 1): t.screenshot(path=os.path.join(saida, f"{nome}-{i}.png"))
        pg.close()
        if site:
            d = os.path.join(RAIZ, "public/estilos-carrossel"); os.makedirs(d, exist_ok=True)
            n = [1, 2, 3]; imgs = "".join(f'<img src="data:image/png;base64,{base64.b64encode(open(os.path.join(saida, f"{nome}-{i}.png"), "rb").read()).decode()}">' for i in n)
            pg = b.new_page(viewport={"width": 732, "height": 300}); pg.set_content(f"<style>body{{margin:0;display:flex;gap:6px;background:#fff}}img{{width:240px;height:300px}}</style>{imgs}"); pg.wait_for_timeout(200)
            pg.screenshot(path=os.path.join(d, f"{nome}.jpg"), type="jpeg", quality=80); pg.close()
    b.close()
