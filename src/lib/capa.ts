// Capa do Reels: nasce de um quadro do vídeo editado, passa por Aprovações junto com ele e vai com ele na publicação.
// Quem pede sozinho é o banco (`_diretor_passa_capa`), quando o vídeo entra no post. Aqui ficam a situação e os pedidos feitos à mão.
import { pedirAoEspecialista } from "./especialistas";
import type { Cartao } from "./fila";
import type { Demanda, Doc, MidiaItem, Post } from "./types";

const ehVideo = (m: MidiaItem) => /^video\//.test(m.tipo ?? "") || /\.(mp4|mov|m4v)$/i.test(m.id);

/** O vídeo do Reels, quando ele é a única mídia de um post do feed. Mesma regra do banco (_video_do_reels). */
export function videoDoReels(p: Post): MidiaItem | null {
  const { itens } = p.etapas.midia;
  return p.formato === "Reels" && p.canal !== "Stories" && itens.length === 1 && ehVideo(itens[0]) ? itens[0] : null;
}

/** A capa é de um vídeo só: se ele saiu do post, ela sai junto. */
export function semCapaVelha(m: Post["etapas"]["midia"]): Post["etapas"]["midia"] {
  if (!m.capa || m.itens.some((x) => x.id === m.capa!.video)) return m;
  return { ...m, capa: undefined, capaId: m.capaId === m.capa.id ? undefined : m.capaId };
}

const ABERTAS = ["na_fila", "em_producao", "aguardando_cota"];
export type SituacaoCapa =
  | { s: "sem_video" | "nenhuma" }
  | { s: "fazendo"; demanda: Demanda }
  | { s: "esperando"; id: string }
  | { s: "pronta"; id: string }
  | { s: "erro"; motivo: string };

export function situacaoCapa(p: Post, id: string | undefined, cartoes: Cartao[], demandas: Demanda[]): SituacaoCapa {
  const video = videoDoReels(p);
  if (!video) return { s: "sem_video" };
  const a = id ? cartoes.find((c) => c.postId === id)?.etapas.midia : null;
  const arte = a?.tipo === "criar_capa" ? (a.conteudo as { artes?: MidiaItem[] }).artes?.[0] : undefined;
  if (arte) return { s: "esperando", id: arte.id };
  const minhas = demandas.filter((d) => d.tipo === "criar_capa" && !!id && d.entrada?.post_id === id && (d.entrada.video as MidiaItem | undefined)?.id === video.id)
    .sort((x, y) => y.criado_em.localeCompare(x.criado_em));
  const demanda = minhas.find((d) => ABERTAS.includes(d.status));
  if (demanda) return { s: "fazendo", demanda };
  if (p.etapas.midia.capa) return { s: "pronta", id: p.etapas.midia.capa.id };
  return minhas[0]?.status === "erro" ? { s: "erro", motivo: minhas[0].erro ?? "Deu erro." } : { s: "nenhuma" };
}

/** Pede a capa do vídeo que está salvo no post. Com `ajuste`, refaz a capa anterior. */
export async function pedirCapa(post: Doc<Post>, ajuste?: { texto: string; anterior: MidiaItem[]; demandaAnterior?: string }) {
  const video = videoDoReels(post), e = post.etapas;
  if (!video) throw new Error("o post precisa ter só o vídeo do Reels na mídia");
  await pedirAoEspecialista({
    agente_id: "designer", cliente_id: post.clienteId, tipo: "criar_capa", prioridade: "normal", titulo: `${ajuste ? "Ajuste na capa" : "Capa"}: ${post.titulo || "Reels"}`.slice(0, 200),
    instrucoes: "Criar a capa deste Reels a partir de um quadro do próprio vídeo.",
    entrada: { post_id: post.id, etapas: ["midia"], video: { id: video.id, nome: video.nome ?? "", tipo: video.tipo ?? "" },
      post: { titulo: post.titulo, data: post.data, formato: post.formato, canal: post.canal, tema: e.tema.texto, roteiro: e.roteiro.texto, direcao: e.direcao.texto, legenda: e.legenda.texto },
      ...(ajuste ? { ajuste_pedido: ajuste.texto, entrega_anterior: { artes: ajuste.anterior }, ...(ajuste.demandaAnterior ? { demanda_anterior: ajuste.demandaAnterior } : {}) } : {}) },
  });
}
