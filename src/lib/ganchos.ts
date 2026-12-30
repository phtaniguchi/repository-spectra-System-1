// Três começos para o mesmo Reels: o Redator escreve, a equipe escolhe um antes da gravação.
// O começo escolhido mora no próprio roteiro, num bloco no alto. Assim a pasta de gravação, o portal e o Editor leem sempre o certo.
// O bloco tem o mesmo formato no Mac (montarGanchos, em especialistas/verificador/ganchos.mjs): mudou aqui, mude lá.
import type { Gancho, Post } from "./types";

const BLOCO = /^\s*GANCHO \(0–3 s\)[^\n]*\n[\s\S]*?(?=\n\s*\n|$)/;
export const blocoDoGancho = (g: Gancho) => ["GANCHO (0–3 s)", g.cena && `O que aparece: ${g.cena}`, `O que é dito: ${g.fala}`, g.tela && `Texto na tela: ${g.tela}`].filter(Boolean).join("\n");
const blocoAtual = (roteiro: string) => BLOCO.exec(roteiro)?.[0].trim() ?? null;

/** As opções deste post. Sem o bloco no roteiro (a equipe reescreveu tudo), não há o que trocar. */
export const ganchosDoPost = (p: Post): Gancho[] => (p.formato === "Reels" && (p.etapas.roteiro.ganchos?.length ?? 0) > 1 && blocoAtual(p.etapas.roteiro.texto) ? p.etapas.roteiro.ganchos! : []);
/** Qual opção está no roteiro; -1 quando a equipe mudou o começo à mão. */
export const ganchoAtual = (p: Post) => { const b = blocoAtual(p.etapas.roteiro.texto); return (p.etapas.roteiro.ganchos ?? []).findIndex((g) => blocoDoGancho(g) === b); };
/** O roteiro com outro começo. O resto fica igual. */
export function comGancho(p: Post, i?: number): Post {
  const g = i === undefined ? undefined : ganchosDoPost(p)[i];
  if (!g) return p;
  const r = p.etapas.roteiro;
  return { ...p, etapas: { ...p.etapas, roteiro: { ...r, texto: r.texto.replace(BLOCO, () => blocoDoGancho(g)) } } };
}
