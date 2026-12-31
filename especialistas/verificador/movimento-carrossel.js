/* Movimento dos carrosséis: roda dentro da página de uma tela, já montada pelo Designer, e devolve os momentos de som.
   Não depende de nome de classe: olha o que cada peça é (foto, linha, recorte, bloco, título, texto) e onde ela está.
   Depois, window.__ir(ms) leva a tela a qualquer instante, e o vídeo sai quadro a quadro, sempre igual.
   Regras: na capa, o título aparece desde o primeiro quadro (é a imagem parada do post) e no fim a tela fica igual à arte aprovada. */
window.__mover = (capa, dur) => {
  const tela = document.querySelector(".tela") ?? document.body.firstElementChild, T = tela.getBoundingClientRect(), area = T.width * T.height;
  const an = [], sons = [], feito = new Set();
  const anima = (e, k, o) => an.push(e.animate(k, { fill: "both", easing: "cubic-bezier(.2,.75,.2,1)", ...o }));
  const som = (t, tipo) => sons.push({ t: t / 1000, tipo });
  const cx = (e) => { const r = e.getBoundingClientRect(); return { x: r.left - T.left, y: r.top - T.top, l: r.width, a: r.height, d: T.width - (r.right - T.left), b: T.height - (r.bottom - T.top), p: (r.width * r.height) / area }; };
  const usa = (e) => { feito.add(e); e.querySelectorAll("*").forEach((f) => feito.add(f)); };
  const letra = (e) => parseFloat(getComputedStyle(e).fontSize);
  const texto = (e) => e.textContent.trim();
  const vazio = (c) => !c || c === "transparent" || /,\s*0\)$|\/ 0\)$/.test(c);
  const giro = (e) => { const m = new DOMMatrix(getComputedStyle(e).transform); return Math.abs((Math.atan2(m.b, m.a) * 180) / Math.PI); };
  const opaco = (e) => getComputedStyle(e).opacity; // a peça pode ser translúcida na arte
  const surge = (e, t) => anima(e, [{ opacity: 0, translate: "0 34px" }, { opacity: opaco(e), translate: "0 0" }], { duration: 600, delay: t });
  const salta = (e, t) => { anima(e, [{ opacity: 0, scale: ".4" }, { opacity: opaco(e), scale: "1.1", offset: 0.65 }, { opacity: opaco(e), scale: "1" }], { duration: 480, delay: t }); };
  const saltaSvg = (e, t) => { // o grupo já tem posição própria: anima um pai novo, para não mexer nela
    const g = document.createElementNS("http://www.w3.org/2000/svg", "g"); e.replaceWith(g); g.append(e); feito.add(g);
    g.style.transformBox = "fill-box"; g.style.transformOrigin = "center"; salta(g, t);
  };

  // 1. Linha comprida: desenha da esquerda para a direita, e o que está sobre ela entra quando ela chega
  const linhas = [...tela.querySelectorAll("svg path, svg line, svg polyline")].filter((l) => getComputedStyle(l).fill === "none" && !vazio(getComputedStyle(l).stroke) && getComputedStyle(l).stroke !== "none" && l.getTotalLength() > 380 && cx(l).l > 300);
  const t0 = capa ? 350 : 100, corre = 1400;
  const naLinha = (e) => { const r = cx(e); return t0 + Math.max(0, Math.min(1, (r.x + r.l / 2) / T.width)) * corre * 0.85; };
  for (const l of linhas) {
    l.setAttribute("pathLength", "1"); l.style.strokeDasharray = "1.02 2"; feito.add(l);
    anima(l, [{ strokeDashoffset: 1.02 }, { strokeDashoffset: 0 }], { duration: corre, delay: t0, easing: "cubic-bezier(.45,0,.3,1)" });
  }
  if (linhas.length) {
    som(t0, "linha");
    for (const s of new Set(linhas.map((l) => l.ownerSVGElement))) {
      const pecas = [...s.children].filter((f) => !feito.has(f) && !/^(defs|style|title)$/i.test(f.tagName));
      pecas.forEach((f) => {
        const r = cx(f), filhos = f.tagName === "g" && f.children.length > 1 && r.l > 260 ? [...f.children] : [f]; // fileira de marcas entra uma por uma
        filhos.forEach((x) => { const t = capa && cx(x).x < 260 ? 100 : naLinha(x); saltaSvg(x, t); if (cx(x).l > 90) som(t, "salta"); });
      });
      usa(s);
    }
  }

  const todos = [...tela.querySelectorAll("*")].filter((e) => !e.closest("defs"));
  let tTexto = capa ? 1500 : 450;
  let nRecorte = 0, nPalavra = 0;
  // Tela só de letra: as palavras do título entram uma a uma (na capa elas já estão lá e só dão um pulso)
  const soLetra = !linhas.length && !todos.some((e) => (e.tagName === "IMG" && getComputedStyle(e).objectFit === "cover" && cx(e).p > 0.06) || (giro(e) > 0.5 && giro(e) < 15));
  const palavras = (e) => {
    const w = document.createTreeWalker(e, NodeFilter.SHOW_TEXT), nos = [], antes = [], novas = [], html = e.innerHTML;
    while (w.nextNode()) if (w.currentNode.nodeValue.trim()) nos.push(w.currentNode);
    for (const n of nos) for (const m of n.nodeValue.matchAll(/\S+/g)) { const g = document.createRange(); g.setStart(n, m.index); g.setEnd(n, m.index + m[0].length); antes.push(g.getBoundingClientRect()); }
    for (const n of nos) {
      const f = document.createDocumentFragment();
      for (const p of n.nodeValue.split(/(\s+)/)) {
        if (!p.trim()) { f.append(p); continue; }
        const s = document.createElement("span"); s.textContent = p; s.style.cssText = "display:inline-block;transform-origin:left bottom"; f.append(s); novas.push(s);
      }
      n.replaceWith(f);
    }
    // Separar as palavras não pode mudar a arte: se alguma saiu do lugar, volta ao que era e o título anda inteiro
    const mudou = () => novas.some((s, i) => { const g = document.createRange(); g.selectNodeContents(s); const r = g.getBoundingClientRect(); return Math.abs(r.left - antes[i].left) > 2 || Math.abs(r.top - antes[i].top) > 2; });
    if (mudou()) novas.forEach((s) => { s.style.lineHeight = "0"; });
    if (mudou()) { e.innerHTML = html; return false; }
    for (const s of novas) {
      feito.add(s);
      const t = capa ? 350 + nPalavra * 90 : nPalavra * 85; nPalavra++;
      if (capa) anima(s, [{ scale: "1" }, { scale: "1.06", offset: 0.4 }, { scale: "1" }], { duration: 480, delay: t });
      else anima(s, [{ opacity: 0, translate: "0 60px" }, { opacity: 1, translate: "0 0" }], { duration: 420, delay: t });
      if (nPalavra % 2) som(t + (capa ? 0 : 90), "toque");
    }
    return true;
  };
  for (const e of todos) {
    if (feito.has(e)) continue;
    const c = getComputedStyle(e), r = cx(e), tag = e.tagName.toLowerCase();
    if (!r.l || !r.a || c.display === "none") continue;
    // 2. Foto grande respira devagar, dentro da própria moldura (vai e volta: o laço não dá tranco)
    if (tag === "img" && c.objectFit === "cover" && r.p > 0.06) {
      anima(e, [{ objectViewBox: "inset(0%)" }, { objectViewBox: "inset(6% 6% 6% 6%)" }, { objectViewBox: "inset(0%)" }], { duration: dur, easing: "ease-in-out" });
      if (linhas.length && c.borderRadius.startsWith("50%")) { salta(e, naLinha(e)); som(naLinha(e), "salta"); }
      feito.add(e); continue;
    }
    if (tag === "img" || tag === "br") { usa(e); continue; }
    const fundo = !vazio(c.backgroundColor), degrade = /gradient/.test(c.backgroundImage), g = giro(e);
    // 3. Peça torta (foto revelada, fita, bilhete): cai no lugar
    if (g > 0.5 && g < 15) {
      const pequena = r.p < 0.06, t = capa ? 250 + nRecorte * 170 : nRecorte * 190;
      if (capa && !pequena) anima(e, [{ rotate: "0deg" }, { rotate: "-1.6deg", offset: 0.5 }, { rotate: "0deg" }], { duration: 900, delay: 300 });
      else { anima(e, [{ opacity: 0, translate: "0 -70px", rotate: "7deg", scale: "1.18" }, { opacity: opaco(e), translate: "0 0", rotate: "0deg", scale: "1" }], { duration: 460, delay: t, easing: "cubic-bezier(.3,.1,.2,1.15)" }); som(t + 260, pequena ? "toque" : "papel"); }
      nRecorte++; e.querySelectorAll("*").forEach((f) => { if (f.tagName !== "IMG") feito.add(f); }); feito.add(e); continue;
    }
    // 4. Número gigante ou ícone sozinho
    if (texto(e).length <= 3 && texto(e) && letra(e) > 90 && !e.children.length) {
      const t = linhas.length && r.y < 420 && fundo ? naLinha(e) : 120; salta(e, t); som(t, "salta"); feito.add(e); continue;
    }
    // 5. Forma sem texto: cresce. Faixa ou bloco com texto: entra pela borda em que encosta
    if (!texto(e) && !e.children.length) {
      if (degrade || r.p > 0.85 || (!fundo && c.borderTopWidth === "0px")) { feito.add(e); continue; }
      if (r.p > 0.02) { anima(e, [{ scale: capa ? ".82" : ".5" }, { scale: "1" }], { duration: 1000, delay: 100 }); if (!capa) som(150, "bloco"); }
      feito.add(e); continue;
    }
    if (fundo && r.p > 0.012 && r.p < 0.62 && !/^h[12]$/.test(tag) && e !== tela) {
      const de = r.l > T.width * 0.95 ? (r.b < 4 && r.y > 200 ? `0 ${T.height - r.y}px` : null) : r.x < 4 ? `${-r.l}px 0` : r.d < 4 ? `${r.l}px 0` : null;
      if (de && !capa) { const t = r.p > 0.2 ? 150 : 250; anima(e, [{ translate: de }, { translate: "0 0" }], { duration: 650, delay: t }); som(t, "bloco"); usa(e); continue; }
      if (r.p < 0.2) { usa(e); continue; } // logo e etiqueta: ficam quietos
      continue;
    }
    if (tag === "svg") { if (!capa && r.p > 0.001) salta(e, 300); usa(e); continue; }
    if (!texto(e)) continue;
    const soTexto = [...e.childNodes].some((n) => n.nodeType === 3 && n.nodeValue.trim());
    if (!soTexto) continue;
    // 6. Título: visível desde o começo; o trecho em destaque chama a atenção. Texto de apoio sobe em seguida
    if (/^h[1-3]$/.test(tag) || letra(e) >= 66) {
      if (soLetra && (!e.children.length || [...e.children].every((d) => d.tagName === "BR")) && palavras(e)) { tTexto = Math.max(tTexto, nPalavra * 85 + 250); usa(e); continue; }
      if (!capa) anima(e, [{ translate: "0 14px" }, { translate: "0 0" }], { duration: 600, delay: 0 });
      for (const d of e.querySelectorAll("span, b, em, i, mark")) {
        const cd = getComputedStyle(d);
        if (/gradient/.test(cd.backgroundImage)) { d.style.backgroundRepeat = "no-repeat"; anima(d, [{ backgroundSize: "0% 100%" }, { backgroundSize: "100% 100%" }], { duration: 650, delay: 750, easing: "cubic-bezier(.4,0,.2,1)" }); som(750, "marca"); }
        else if (cd.color !== c.color || cd.fontSize !== c.fontSize) { d.style.display = cd.display === "inline" ? "inline-block" : cd.display; d.style.transformOrigin = "left center"; anima(d, [{ scale: "1" }, { scale: "1.05", offset: 0.4 }, { scale: "1" }], { duration: 650, delay: 800 }); som(850, "toque"); }
      }
      usa(e); continue;
    }
    if (letra(e) >= 28 && r.y > 130 && !(texto(e).length <= 5)) { surge(e, tTexto); if (tTexto < 1700) som(tTexto, "toque"); tTexto += 220; }
    usa(e);
  }
  an.forEach((a) => a.pause());
  window.__ir = (t) => an.forEach((a) => { a.currentTime = t; });
  window.__ir(0);
  return sons.sort((a, b) => a.t - b.t);
};
