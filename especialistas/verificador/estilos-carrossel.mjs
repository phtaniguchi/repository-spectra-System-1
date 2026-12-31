// Estilo visual do carrossel: a equipe escolhe ao confirmar o material (`material.estilo`) ou ao pedir ajuste (`entrada.estilo`).
// Sem escolha, o Designer decide. O jeito de montar cada um está na habilidade estilos-de-carrossel do Designer.
import { readFileSync } from "node:fs";

export const ESTILOS = JSON.parse(readFileSync(new URL("./estilos-carrossel.json", import.meta.url), "utf8"));
const achar = (id) => ESTILOS.find((e) => e.id === id) ?? null;
export const ehCarrossel = (d) => d?.tipo === "criar_arte" && d.entrada?.post?.formato === "Carrossel" && d.entrada.post.canal !== "Stories";

/** O que a equipe escolheu para este pedido, ou nada. */
export const estiloDoPedido = (d) => (ehCarrossel(d) ? achar(d.entrada.estilo) ?? achar(d.entrada.material?.estilo) : null);

/** O estilo que a arte entregue tem: o escolhido pela equipe vale mais que o que a resposta diz. */
export function estiloDaEntrega(d, resposta) {
  if (!ehCarrossel(d)) return null;
  const e = estiloDoPedido(d) ?? (d.modelos?.length ? null : achar(resposta));
  return e && { id: e.id, nome: e.nome };
}

export function avisoDoEstilo(d) {
  if (!ehCarrossel(d)) return "";
  const e = estiloDoPedido(d);
  if (e) return `\nA equipe escolheu o estilo "${e.nome}" para este carrossel. Leia a habilidade estilos-de-carrossel e monte as telas a partir de ${e.id}.html, com as cores, as fontes e as fotos deste cliente.${d.entrada.ajuste_pedido && d.entrada.estilo ? " A entrega anterior era em outro jeito: refaça a montagem inteira neste estilo e mantenha os textos." : ""}\n`;
  if (d.modelos?.length || d.entrada.ajuste_pedido) return "";
  return "\nA equipe deixou o estilo deste carrossel com você. Leia a habilidade estilos-de-carrossel, escolha um e diga qual no campo \"estilo\" da resposta.\n";
}
