// Vídeos a gravar: os brutos ficam numa pasta do Mac, criada pelo verificador quando o roteiro é aprovado.
import { fmtDay } from "./format";
import { useMacs } from "./especialistas";
import type { Post } from "./types";

export interface PastaGravacao { pasta: string; videos: number }

/** Mesma regra do banco (especialista_gravacoes), sem os que já receberam vídeo. */
export const paraGravar = (p: Post) => p.formato === "Reels" && p.etapas.roteiro.status === "Aprovado" && !!p.etapas.roteiro.texto.trim() && p.etapas.midia.status !== "Aprovado"
  && p.publicacao !== "Publicado" && !p.etapas.midia.itens.some((m) => /^video/.test(m.tipo ?? ""));

/** Pasta de cada post e quantos vídeos o Mac encontrou nela na última verificação. */
export function useGravacoes() {
  const { macs, online } = useMacs();
  const pastas: Record<string, PastaGravacao> = {};
  for (const m of [...macs].reverse()) Object.assign(pastas, m.info?.gravacoes ?? {});
  return { pastas, ligado: online.length > 0 };
}

export const textoGravacao = (posts: Post[]) => posts.map((p, i) => [`${i + 1}. ${p.titulo || "Sem título"}${p.data ? ` (vai ao ar em ${fmtDay(p.data)})` : ""}`,
  `ROTEIRO\n${p.etapas.roteiro.texto.trim()}`, p.etapas.direcao.texto.trim() && `COMO GRAVAR\n${p.etapas.direcao.texto.trim()}`].filter(Boolean).join("\n\n")).join("\n\n----------\n\n");
