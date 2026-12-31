// As escolhas de edição de cada Reels. A lista é a mesma que o Mac usa; o que ainda não rodou num vídeo inteiro aparece com o selo "novo".
import lista from "../../especialistas/verificador/opcoes-edicao.json";
import type { JeitoDeEditar } from "./types";

export interface Opcao { id: string; nome: string; desc?: string; pronta: boolean }
export interface EstiloVideo { id: string; nome: string; desc: string; pronta: boolean; imagens?: boolean; /** Usa vídeos de apoio, marcados entre os do post. */ cenas?: boolean; muda: Record<string, string>; /** Legenda e gancho que combinam com o estilo, enquanto a equipe não marcar outros. */ sugere?: Record<string, string>; base?: string[]; so?: string[]; soma?: string[]; tira?: string[] }
export interface ItemEdicao { id: string; nome: string; oculto?: boolean; /** Só aparece neste estilo. */ estilo?: string; varios?: boolean; padrao: string | string[]; opcoes: Opcao[] }
export interface ModeloEdicao { id: string; nome: string; desc: string; pronta: boolean; muda: Record<string, string | string[]>; imagens?: boolean; pergunta?: string; aprovado?: boolean; referencia?: boolean }
/** O que vai no pedido. Só o que a equipe mudou de verdade vai marcado; o resto segue o modelo. */
export type Escolhas = { modelo: string; estilo?: string; detalhe?: string; livre?: string; referencia?: string; musica_arquivo?: string; aprovado?: string; /** Ids dos vídeos do post que são cena de apoio. */ cenas?: string[]; /** Cor da palavra forte, #rrggbb. */ cor?: string; /** O que o Editor mantém e o que nunca usa neste cliente. */ manter?: string; evitar?: string } & Record<string, unknown>;

export const MODELOS = lista.modelos as unknown as ModeloEdicao[];
export const ESTILOS = lista.estilos as unknown as EstiloVideo[];
const cheio = (lista.grupos as unknown as { nome: string; passo?: number; itens: ItemEdicao[] }[]).map((g) => ({ ...g, itens: g.itens.filter((i) => !i.oculto) }));
/** Legenda e gancho são passos da tela; o resto fica em "Mais opções". */
export const [LEGENDA, GANCHO] = cheio.filter((g) => g.passo).map((g) => g.itens[0]);
export const GRUPOS = cheio.filter((g) => !g.passo);
const ITENS = cheio.flatMap((g) => g.itens);
export const estiloDe = (e: Escolhas) => ESTILOS.find((x) => x.id === e.estilo) ?? ESTILOS.find((x) => x.id === "animacoes")!;
/** O que cabe na tela no estilo escolhido. */
export const cabe = (e: Escolhas, id: string) => { const x = estiloDe(e); return x.so ? x.so.includes(id) : !x.tira?.includes(id); };
export const modeloDe = (id: string) => MODELOS.find((m) => m.id === id) ?? MODELOS[0];

/** O valor que está valendo: o que a equipe marcou, ou o do modelo, ou o de sempre. */
export function valor(e: Escolhas, i: ItemEdicao): string | string[] {
  const est = estiloDe(e), v = (e[i.id] ?? est.sugere?.[i.id] ?? modeloDe(e.modelo).muda[i.id] ?? i.padrao) as string | string[], ids = i.opcoes.map((o) => o.id);
  if (i.varios) return [...new Set([...(v as string[]).filter((x) => e[i.id] || !est.base || est.base.includes(x)), ...(estiloDe(e).imagens || !e[i.id] ? estiloDe(e).soma ?? [] : [])])].filter((x) => ids.includes(x) && cabe(e, x));
  return ids.includes(v as string) ? v : i.padrao;
}
export const nomes = (e: Escolhas, i: ItemEdicao) => { const v = valor(e, i); return i.opcoes.filter((o) => (Array.isArray(v) ? v.includes(o.id) : v === o.id)).map((o) => o.nome); };

/** Trocar o tipo de vídeo volta as opções para as dele; estilo, legenda, gancho e texto livre ficam. */
export const trocarModelo = (e: Escolhas, modelo: string): Escolhas => ({ modelo, ...Object.fromEntries(["estilo", "cenas", "legenda", "gancho", "livre", "cor", "manter", "evitar"].filter((k) => e[k]).map((k) => [k, e[k]])) });

// ---------- o jeito de cada cliente ----------
const DO_JEITO = ["legenda", "gancho", "ritmo", "visual", "letra", "forca", "som"] as const;
export const COR = /^#[0-9a-f]{6}$/i;
/** O que está marcado na tela, pronto para guardar no cliente. Só o que foi escolhido mesmo; o resto continua livre. */
export function jeitoDaEscolha(e: Escolhas): JeitoDeEditar {
  const l = limpar(e), r: JeitoDeEditar = { estilo: l.estilo! };
  for (const k of DO_JEITO) if (typeof l[k] === "string") r[k] = l[k] as string;
  for (const k of ["cor", "manter", "evitar"] as const) if (l[k]) r[k] = l[k];
  return r;
}
/** Preenche com o jeito do cliente o que ainda não foi escolhido. */
export const comJeito = (e: Escolhas, j?: JeitoDeEditar | null): Escolhas => ({ ...(j ? Object.fromEntries(Object.entries(j).filter(([k, v]) => k !== "em" && v)) : {}), ...e });
export const mesmoJeito = (e: Escolhas, j: JeitoDeEditar) => { const a = jeitoDaEscolha(e), b = jeitoDaEscolha(comJeito({ modelo: "ia" }, j)); return [...new Set([...Object.keys(a), ...Object.keys(b)])].every((k) => a[k as keyof JeitoDeEditar] === b[k as keyof JeitoDeEditar]); };
/** Como a tela abre num vídeo novo: o jeito do cliente manda; sem ele, a sugestão do Redator. Estilo que pede material que o post não tem abre em Limpa. */
export function escolhaInicial(j: JeitoDeEditar | null | undefined, sugerido: { modelo?: string; estilo?: string }, videos: number, imagens: number): { e: Escolhas; trocou?: string } {
  const e = comJeito({ modelo: sugerido.modelo ?? "ia" }, j), est = estiloDe(j ? e : { ...e, estilo: sugerido.estilo });
  const falta = !!j && ((est.cenas && videos < 2) || (est.imagens && !imagens));
  return { e: { ...e, estilo: falta ? "limpa" : est.id }, ...(falta ? { trocou: est.nome } : {}) };
}

/** O Redator pode deixar sugestões na direção: "Edição sugerida: Aula curta" e "Estilo sugerido: Tela dividida". */
export function sugestaoDoRedator(direcao: string): { modelo?: string; estilo?: string } {
  const ler = (re: RegExp, l: { id: string; nome: string }[]) => { const n = re.exec(direcao ?? "")?.[1].trim().toLowerCase(); return n ? l.find((x) => x.nome.toLowerCase() === n || x.id === n)?.id : undefined; };
  // "Explicação animada" já foi um tipo de vídeo; hoje é um estilo. Direção antiga continua valendo.
  const antiga = /^\s*edi[çc][ãa]o sugerida:\s*explica[çc][ãa]o animada\.?\s*$/im.test(direcao ?? "");
  return { modelo: antiga ? "explicacao" : ler(/^\s*edi[çc][ãa]o sugerida:\s*(.+?)\.?\s*$/im, MODELOS), estilo: ler(/^\s*estilo sugerido:\s*(.+?)\.?\s*$/im, ESTILOS) };
}

/** O que falta para o modelo escolhido funcionar. */
export function faltaNaEscolha(e: Escolhas, imagens: number, videos: string[] = []): string | null {
  const m = modeloDe(e.modelo), cenas = videos.filter((v) => e.cenas?.includes(v)).length;
  if (estiloDe(e).cenas && !cenas) return "Marque, no passo 1, quais vídeos são cenas de apoio.";
  if (estiloDe(e).cenas && cenas === videos.length) return "Deixe sem marcar o vídeo de quem fala.";
  if (estiloDe(e).imagens && !imagens) return "A tela verde usa fotos no fundo. Envie as imagens aqui em cima, no passo 1.";
  if (m.imagens && !imagens) return "Este tipo de vídeo usa fotos ou prints. Envie as imagens no passo 4.";
  if (m.id === "pergunta" && !e.detalhe?.trim()) return "Escreva a pergunta que o vídeo responde.";
  if (m.aprovado && !e.aprovado) return "Escolha qual vídeo aprovado serve de modelo.";
  if (m.referencia && !e.referencia) return "Envie o arquivo do vídeo de referência.";
  if (e.musica === "arquivo" && !e.musica_arquivo) return "Envie o arquivo da música.";
  return null;
}

/** Só campos preenchidos e opções conhecidas vão para o pedido. */
export function limpar(e: Escolhas): Escolhas {
  const r: Escolhas = { modelo: modeloDe(e.modelo).id, estilo: estiloDe(e).id };
  for (const i of ITENS) if (e[i.id] !== undefined && (!i.estilo || i.estilo === r.estilo)) r[i.id] = valor(e, i);
  if (estiloDe(e).cenas && e.cenas?.length) r.cenas = e.cenas;
  if (e.cor && COR.test(e.cor) && (r.visual ?? "marca") === "marca") r.cor = e.cor.toLowerCase();
  for (const k of ["detalhe", "livre", "manter", "evitar", "referencia", "musica_arquivo", "aprovado"] as const) { const v = e[k]?.trim(); if (v) r[k] = v; }
  return r;
}

export const AJUSTES = ["Mudar só um trecho", "Tirar pausas que sobraram", "Deixar mais curto", "Trocar o gancho", "Está parado", "Tem coisa demais na tela", "Texto em cima do rosto", "Palavra errada na legenda", "Pôr animação num ponto", "Som demais", "Som em cada animação", "Barulho de fundo", "Música mais baixa", "Música mais alta"];
/** Junta os ajustes marcados, o trecho e o texto num pedido só. */
export function textoDoAjuste(marcados: string[], de: string, ate: string, texto: string): string {
  const t = de.trim() || ate.trim() ? `Trecho: de ${de.trim() || "o começo"} até ${ate.trim() || "o fim"}.` : "";
  return [marcados.length ? `${marcados.join("; ")}.` : "", t, texto.trim()].filter(Boolean).join(" ");
}
