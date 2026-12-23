import type { Analise, Concorrente, EstudoConcorrentes, PostDestaque } from "./types";

/** Só endereço da internet vira link: o texto veio de uma pesquisa. */
export const linkSeguro = (u?: string) => (u && /^https?:\/\//i.test(u) ? u : undefined);
export const nomeDoLink = (u: string) => { try { return new URL(u).hostname.replace(/^www\./, ""); } catch { return "fonte"; } };
const TIPOS: Record<string, string> = { REELS: "Reels", VIDEO: "Vídeo", IMAGE: "Estático", CAROUSEL_ALBUM: "Carrossel" };
const n = (v: number) => v.toLocaleString("pt-BR");
export const vezesDoPost = (x: PostDestaque) => (x.vezes ? `${n(x.vezes)}x o normal do perfil` : "");
export const dadosDoPost = (x: PostDestaque) => [x.perfil, x.tipo && (TIPOS[x.tipo] ?? x.tipo), x.data?.split("-").reverse().join("/")].filter(Boolean).join(" · ");
export const numerosDoPost = (x: PostDestaque) => x.curtidas == null ? "Achado na busca, sem números"
  : [`${n(x.curtidas)} curtidas`, x.comentarios != null && `${n(x.comentarios)} comentários`, x.visualizacoes != null && `${n(x.visualizacoes)} visualizações`].filter(Boolean).join(" · ");
type DoEstudo = EstudoConcorrentes["concorrentes"][number];
export const baseDosPosts = (c: DoEstudo) => `Os que mais tiveram curtidas e comentários entre os ${c.posts_lidos ?? "últimos"} posts lidos. O normal do perfil é ${n(c.posts_normal ?? 0)} por post.`;

export const CAMPOS_CONCORRENTE = [["promete", "O que promete"], ["publica", "O que publica"], ["funciona", "O que funciona melhor"], ["anuncios", "Anúncios ativos"]] as const;
const dia = (iso?: string) => (iso ? new Date(iso).toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" }) : "");
const fonte = (u?: string) => (linkSeguro(u) ? ` ([${nomeDoLink(u!)}](${u}))` : "");

/** A pesquisa inteira em Markdown, sem passar pela IA de novo: o que está na tela é o que vai no arquivo. */
export function pesquisaMd(e: EstudoConcorrentes, em?: string, confirmados: Concorrente[] = []) {
  const b: string[] = [];
  const lista = (titulo: string, v?: { texto: string; fonte: string }[], nivel = "###") => { if (v?.length) b.push(`${nivel} ${titulo}`, v.map((x) => `- ${x.texto}${fonte(x.fonte)}`).join("\n")); };
  const post = (x: PostDestaque) => [`- **${x.tema}**${fonte(x.link)}`, `  - ${[dadosDoPost(x), numerosDoPost(x), vezesDoPost(x)].filter(Boolean).join(" · ")}`, x.gancho && `  - Gancho: ${x.gancho}`, x.por_que && `  - Por que deve ter funcionado: ${x.por_que}`, x.ideia && `  - Ideia para o cliente: ${x.ideia}`].filter(Boolean).join("\n");
  b.push(`Pesquisado em ${dia(em) || "data não registrada"}.${confirmados.length ? ` Concorrentes confirmados: ${confirmados.map((c) => c.nome).join(", ")}.` : ""}`);
  if (e.resumo) b.push(e.resumo);
  lista("Mercado e público", e.mercado); lista("Tendências", e.tendencias);
  if (e.espaco_livre.length) b.push("### O que nenhum concorrente está fazendo", e.espaco_livre.map((x) => `- **${x.texto}**${x.base ? ` ${x.base}` : ""}${x.fontes.map(fonte).join("")}`).join("\n"));
  lista("O que mudou desde o estudo anterior", e.mudou);
  for (const c of e.concorrentes) {
    b.push(`### ${c.nome}${c.instagram ? ` · ${c.instagram}` : ""}`);
    if (c.posts?.length) b.push("#### Posts que mais deram certo", baseDosPosts(c), c.posts.map(post).join("\n"));
    for (const [k, titulo] of CAMPOS_CONCORRENTE) lista(titulo, c[k], "####");
    if (c.nao_encontrado.length) b.push(`Não encontrado: ${c.nao_encontrado.join("; ")}`);
  }
  if (e.conteudos?.length) b.push("### Melhores conteúdos do nicho", ...(e.referencias?.length ? [`Perfis de referência lidos: ${e.referencias.join(", ")}.`] : []), e.conteudos.map(post).join("\n"));
  if (e.avisos?.length) b.push(`Avisos da pesquisa: ${e.avisos.join(" ")}`);
  return b.join("\n\n");
}

/** O arquivo único: a pesquisa completa e, depois, a análise. */
export function estrategiaMd(cliente: string, a: Analise, atual?: { estudo?: EstudoConcorrentes; estudoEm?: string; confirmados?: Concorrente[] }) {
  const e = a.pesquisa ?? atual?.estudo, em = a.pesquisa ? a.pesquisaEm : atual?.estudoEm;
  return [`# Estratégia de ${cliente} · v${a.versao ?? 1}`, `Análise de ${dia(a.em)}.${a.promessa ? ` Promessa escolhida: ${a.promessa}` : ""}`,
    "## Parte 1 · Pesquisa: concorrentes, mercado e nicho", e ? pesquisaMd(e, em, atual?.confirmados) : "Os concorrentes ainda não foram pesquisados.",
    "## Parte 2 · Análise de público, mercado e tendências", (a.documento ?? "").replace(/^(#{1,4}) /gm, "$1# ")].join("\n\n");
}

const esc = (t: string) => t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const linha = (t: string) => esc(t).replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, '<a href="$2" target="_blank" rel="noreferrer noopener">$1</a>')
  .replace(/(^|[\s(])(https?:\/\/[^\s<)]+[^\s<).,;:])/g, '$1<a href="$2" target="_blank" rel="noreferrer noopener">$2</a>').replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>").replace(/`([^`]+)`/g, "<code>$1</code>");

/** Markdown simples (títulos, listas, tabelas, negrito e links) em HTML. Todo o texto é escapado antes: nada da pesquisa vira código na página. */
export function mdHtml(md: string) {
  const out: string[] = []; let par: string[] = []; const listas: { rec: number; tag: string }[] = [];
  const fimPar = () => { if (par.length) { out.push(`<p>${par.map(linha).join("<br>")}</p>`); par = []; } };
  const fechar = (ate = -1) => { while (listas.length && listas[listas.length - 1].rec > ate) out.push(`</li></${listas.pop()!.tag}>`); };
  const ls = md.replace(/\r/g, "").split("\n");
  for (let i = 0; i < ls.length; i++) {
    const l = ls[i], h = l.match(/^(#{1,6})\s+(.*)$/), it = l.match(/^(\s*)([-*]|\d+[.)])\s+(.*)$/);
    if (h) { fimPar(); fechar(); out.push(`<h${h[1].length}>${linha(h[2])}</h${h[1].length}>`); }
    else if (it) {
      fimPar(); const rec = it[1].length, tag = /\d/.test(it[2]) ? "ol" : "ul"; fechar(rec);
      const topo = listas[listas.length - 1];
      if (topo?.rec === rec) out.push("</li><li>"); else { listas.push({ rec, tag }); out.push(`<${tag}><li>`); }
      out.push(linha(it[3]));
    } else if (/^\s*\|.*\|\s*$/.test(l)) {
      fimPar(); fechar(); const linhas: string[][] = [];
      for (; i < ls.length && /^\s*\|.*\|\s*$/.test(ls[i]); i++) if (!/^[\s|:-]+$/.test(ls[i])) linhas.push(ls[i].trim().slice(1, -1).split("|").map((c) => linha(c.trim())));
      i--; out.push(`<table>${linhas.map((c, k) => `<tr>${c.map((x) => (k ? `<td>${x}</td>` : `<th>${x}</th>`)).join("")}</tr>`).join("")}</table>`);
    } else if (/^\s*(-{3,}|\*{3,})\s*$/.test(l)) { fimPar(); fechar(); out.push("<hr>"); }
    else if (!l.trim()) { fimPar(); if (!/^\s*([-*]|\d+[.)])\s/.test(ls[i + 1] ?? "")) fechar(); }
    else if (listas.length && /^\s{2,}/.test(l)) out.push(`<br>${linha(l.trim())}`);
    else { fechar(); par.push(l); }
  }
  fimPar(); fechar();
  return out.join("");
}

/** Arquivo que abre em qualquer navegador e imprime em PDF. */
export const arquivoHtml = (titulo: string, md: string) => `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>${esc(titulo)}</title><style>
body{font:16px/1.6 Inter,system-ui,sans-serif;color:#15131d;max-width:820px;margin:40px auto;padding:0 20px}h1,h2,h3,h4{line-height:1.25;break-after:avoid}h2{margin-top:48px;padding-top:20px;border-top:2px solid #6a45c9}h3{margin-top:32px}a{color:#6a45c9}li{margin:6px 0}table{border-collapse:collapse;width:100%}td,th{border:1px solid #ddd;padding:6px 8px;text-align:left;vertical-align:top}
</style></head><body>${mdHtml(md)}</body></html>`;
