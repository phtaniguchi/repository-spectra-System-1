// Edição automática de Reels: as gravações do post viram o vídeo pronto, no Mac. Quem monta o pedido é o banco (editar_reels).
import { recarregar } from "./db";
import type { Escolhas } from "./edicaoOpcoes";
import { sb } from "./supabase";
import type { Aprovacao, Demanda, MidiaItem, Post } from "./types";

/** O que o Editor de vídeo devolve junto com o vídeo. */
export interface EntregaEdicao { video?: MidiaItem; resumo?: string; fora?: string; avisos?: string[]; seg?: number; minutos?: number; checagens?: NonNullable<Aprovacao["checagens"]>; decisoes?: { legenda?: "grande" | "pequena" | "sem" }; /** Só o começo do vídeo, para a equipe ver o estilo antes. */ amostra?: boolean; outras?: { video: MidiaItem; seg?: number; gancho?: string }[] }

const ABERTAS = ["na_fila", "em_producao", "aguardando_cota"];
export type SituacaoEdicao = { s: "nenhuma" } | { s: "fazendo"; demanda: Demanda } | { s: "erro"; demanda: Demanda } | { s: "pronta"; demanda: Demanda };

export const edicoesDoPost = (id: string | undefined, demandas: Demanda[]) =>
  demandas.filter((d) => d.tipo === "editar_reels" && !!id && d.entrada?.post_id === id && d.status !== "cancelada").sort((a, b) => b.criado_em.localeCompare(a.criado_em));

export function situacaoEdicao(id: string | undefined, demandas: Demanda[]): SituacaoEdicao {
  const d = edicoesDoPost(id, demandas)[0];
  if (!d) return { s: "nenhuma" };
  return { s: ABERTAS.includes(d.status) ? "fazendo" : d.status === "erro" ? "erro" : "pronta", demanda: d };
}

/** A entrega que deu origem ao vídeo que está no post. */
export function entregaDoVideo(p: Post, id: string | null | undefined, demandas: Demanda[]): EntregaEdicao | null {
  const ids = new Set(p.etapas.midia.itens.map((m) => m.id));
  const d = edicoesDoPost(id ?? undefined, demandas).find((x) => ids.has((x.resultado as EntregaEdicao | null)?.video?.id ?? ""));
  return d ? (d.resultado as EntregaEdicao) : null;
}

/** Todo vídeo deste post que saiu da edição automática, com as outras aberturas. */
const videosDaEdicao = (id: string | undefined, demandas: Demanda[]) =>
  new Set(edicoesDoPost(id, demandas).flatMap((d) => { const r = d.resultado as EntregaEdicao | null; return [r?.video?.id, ...(r?.outras ?? []).map((o) => o.video.id)]; }));

/** O que ainda falta no post para a edição poder começar. Mesmas regras do banco. */
export function faltaParaEditar(p: Post, gravacoes: number, id: string | undefined, demandas: Demanda[]): string | null {
  const e = p.etapas, nossos = videosDaEdicao(id, demandas);
  if (["Publicado", "Programação automática"].includes(p.publicacao ?? "")) return "Este post já foi publicado ou programado.";
  if (e.midia.itens.some((m) => !nossos.has(m.id))) return "Este post já tem um arquivo pronto. Para usar a edição automática, tire o arquivo do material pronto e salve.";
  if (!gravacoes) return "Envie as gravações deste Reels aqui para o Editor de vídeo começar.";
  if (e.roteiro.status !== "Aprovado" || e.direcao.status !== "Aprovado") return "A edição começa depois que o roteiro e a direção forem aprovados.";
  return null;
}

/** Versão nova do vídeo editado: a antiga sai da mídia que está aberta na tela. */
export function semEdicaoVelha(itens: MidiaItem[], servidor: MidiaItem[], id: string | undefined, demandas: Demanda[]): MidiaItem[] {
  const nossos = videosDaEdicao(id, demandas), la = new Set(servidor.map((m) => m.id));
  return servidor.some((m) => nossos.has(m.id)) ? itens.filter((m) => !nossos.has(m.id) || la.has(m.id)) : itens;
}

export async function pedirEdicao(postId: string, o: { ajuste?: string; escolhas?: Escolhas; continuar?: boolean } = {}) {
  const { error } = await sb.rpc("editar_reels", { p_post: postId, p_ajuste: o.ajuste ?? null, p_opcoes: o.escolhas ?? null, p_continuar: !!o.continuar });
  if (error) throw error;
  recarregar("demandas");
}
