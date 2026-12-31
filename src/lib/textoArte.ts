// Corrigir o texto da arte sem refazer a arte: acha a página que gerou cada arte e prepara a prévia.
// O pedido sai por `corrigirTexto` (lib/fila), e o Mac troca só o texto e tira a foto de novo.
import { SUPA_URL, blobUrl, sb } from "./supabase";
import type { Aprovacao, MidiaItem } from "./types";

export { arrumarTexto, textosDaArte, trocarTextos } from "../../especialistas/verificador/textos-arte.mjs";
export interface ArteComTexto { id: string; nome: string; formato: string; html: string; video?: string }

/** Arte feita pelo Designer do Mac: só ela tem a página guardada. O que a equipe enviou pronto é só imagem. */
export const temTextoEditavel = (m: { id: string }) => /^esp-[0-9a-f]{64}-\d+\.png$/.test(m.id);

export const TAMANHO: Record<string, [number, number]> = { "4:5": [1080, 1350], "1:1": [1080, 1080], "9:16": [1080, 1920] };

/** As páginas das artes, na ordem dos itens. O que não tem página guardada fica de fora. */
export async function buscarArtes(clienteId: string, itens: MidiaItem[], entrega?: Aprovacao | null): Promise<ArteComTexto[]> {
  const achadas = new Map<string, ArteComTexto>();
  const juntar = (conteudo: unknown) => { for (const a of (conteudo as { artes?: ArteComTexto[] } | null)?.artes ?? []) if (a.html && TAMANHO[a.formato] && !achadas.has(a.id)) achadas.set(a.id, a); };
  juntar(entrega?.conteudo);
  for (const m of itens.filter(temTextoEditavel)) {
    if (achadas.has(m.id)) continue; // um carrossel costuma vir inteiro da mesma entrega
    const { data, error } = await sb.from("aprovacoes").select("conteudo").eq("cliente_id", clienteId).contains("conteudo", { artes: [{ id: m.id }] }).limit(5);
    if (error) throw error;
    for (const x of data ?? []) juntar(x.conteudo);
  }
  return itens.flatMap((m) => { const a = achadas.get(m.id); return a ? [{ id: a.id, nome: a.nome, formato: a.formato, html: a.html, ...(a.video ? { video: a.video } : {}) }] : []; });
}

/** A mesma trava que o Mac usa: nenhum código e só os endereços permitidos. A cena do vídeo entra no lugar do código dela. */
export function paginaDaPrevia(html: string, cena?: string) {
  const csp = `default-src 'none'; script-src 'none'; style-src 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com data:; img-src data: ${new URL(SUPA_URL).origin}; base-uri 'none'; form-action 'none'`;
  const vazia = "data:image/svg+xml," + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="1080" height="1920"><rect width="1080" height="1920" fill="#8a8597"/></svg>`);
  const pagina = html.replace(/\{\{quadro-\d+\}\}/g, () => cena ?? vazia), meta = `<meta http-equiv="Content-Security-Policy" content="${csp}">`;
  return /<head[^>]*>/i.test(pagina) ? pagina.replace(/<head[^>]*>/i, (m) => m + meta) : meta + pagina;
}

/** A cena do vídeo que está na capa, só para a prévia. Mesmos momentos que o Mac usa (`momentos`, em verificar.mjs). */
export function cenaDaCapa(html: string, videoId: string): Promise<string | undefined> {
  const n = Number(html.match(/\{\{quadro-(\d+)\}\}/)?.[1]);
  if (!n) return Promise.resolve(undefined);
  return new Promise((ok) => {
    const v = document.createElement("video"), fim = (x?: string) => { clearTimeout(t); v.removeAttribute("src"); v.load(); ok(x); };
    const t = setTimeout(() => fim(), 15_000);
    v.crossOrigin = "anonymous"; v.muted = true; v.playsInline = true; v.preload = "auto";
    v.onerror = () => fim();
    v.onloadedmetadata = () => { v.currentTime = v.duration * (0.04 + (0.88 * (n - 1)) / 7); };
    v.onseeked = () => {
      try {
        const c = document.createElement("canvas"); c.width = 1080; c.height = 1920;
        const k = Math.max(1080 / v.videoWidth, 1920 / v.videoHeight), w = v.videoWidth * k, h = v.videoHeight * k;
        c.getContext("2d")!.drawImage(v, (1080 - w) / 2, (1920 - h) / 2, w, h); fim(c.toDataURL("image/jpeg", 0.85));
      } catch { fim(); }
    };
    v.src = blobUrl(videoId);
  });
}

const LINHA = /^(SPAN|EM|STRONG|B|I|U|S|A|SMALL|MARK|SUP|SUB|FONT|BR|WBR|tspan)$/;
/** Quantos textos saem da arte, somem numa caixa ou encostam em outro. Compara-se com a arte original: só conta o que a correção causou. */
export function apertos(doc: Document, [w, h]: [number, number]) {
  const grupos = new Map<Element, DOMRect[]>(), anda = doc.createTreeWalker(doc.body, NodeFilter.SHOW_TEXT), faixa = doc.createRange();
  let n = 0;
  for (let t = anda.nextNode(); t; t = anda.nextNode()) {
    if (!t.textContent?.trim() || /^(STYLE|TITLE)$/i.test(t.parentElement?.tagName ?? "")) continue;
    let dono = t.parentElement!; while (LINHA.test(dono.tagName) && dono.parentElement) dono = dono.parentElement;
    faixa.selectNodeContents(t);
    const caixas = [...faixa.getClientRects()].filter((r) => r.width > 1 && r.height > 1);
    if (caixas.some((r) => r.left < -2 || r.top < -2 || r.right > w + 2 || r.bottom > h + 2)) n++;
    for (let p: HTMLElement | null = t.parentElement; p && p !== doc.body; p = p.parentElement) {
      if (doc.defaultView!.getComputedStyle(p).overflow === "visible") continue;
      const c = p.getBoundingClientRect(); if (caixas.some((r) => r.right > c.right + 4 || r.bottom > c.bottom + 4)) { n++; break; }
    }
    grupos.set(dono, [...(grupos.get(dono) ?? []), ...caixas]);
  }
  for (const img of doc.images) { const r = img.getBoundingClientRect(); if (r.width * r.height < w * h * 0.15) grupos.set(img, [r]); } // logo
  const l = [...grupos.values()];
  for (let i = 0; i < l.length; i++) for (let j = i + 1; j < l.length; j++)
    if (l[i].some((a) => l[j].some((b) => Math.min(a.right, b.right) - Math.max(a.left, b.left) > 6 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 6))) n++;
  return n;
}
