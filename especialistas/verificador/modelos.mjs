// Peça aprovada vira modelo: o post que a equipe marcou serve de jeito para os próximos do mesmo cliente e do mesmo tipo.
// O banco manda os modelos junto com o pedido (`cliente.modelos`); aqui fica só o que serve para aquele pedido.

/** Mesma regra da tela (src/lib/modelo.ts) e do banco. */
export const tipoDeModelo = (p) => (p?.canal === "Stories" ? "Stories" : p?.formato);

const corte = (v, n) => (typeof v === "string" && v.trim() ? v.trim().slice(0, n) : undefined);

/** Os modelos que servem para este pedido. Um post nunca é modelo de si mesmo. */
export function modelosDoPedido(d) {
  const todos = (Array.isArray(d?.cliente?.modelos) ? d.cliente.modelos : []).filter((m) => typeof m?.id === "string" && m.tipo && m.id !== d.entrada?.post_id);
  const limpos = todos.map((m) => ({ id: m.id, tipo: String(m.tipo), titulo: corte(m.titulo, 200) ?? "Sem título", nota: corte(m.nota, 600), tema: corte(m.tema, 600),
    roteiro: corte(m.roteiro, 6000), direcao: corte(m.direcao, 4000), legenda: corte(m.legenda, 3000),
    artes: (Array.isArray(m.artes) ? m.artes : []).filter((a) => /^[A-Za-z0-9._-]{1,200}$/.test(a?.id ?? "")) }));
  if (d.tipo === "gerar_calendario") return limpos;
  if (d.agente_id === "designer") {
    const tipo = d.tipo === "criar_capa" ? "Reels" : d.tipo === "criar_arte" ? tipoDeModelo(d.entrada?.post) : undefined;
    return limpos.filter((m) => m.tipo === tipo && (d.tipo !== "criar_capa" || m.artes.length));
  }
  if (d.agente_id !== "redator" || !["escrever_post", "reescrever_com_feedback"].includes(d.tipo)) return [];
  const post = d.entrada?.post_atual;
  return post ? limpos.filter((m) => m.tipo === tipoDeModelo(post)) : limpos;
}

/** O que cada um lê do modelo. As artes vão como arquivo, não no texto. */
export const textoDosModelos = (l) => l.map(({ tipo, titulo, nota, tema, roteiro, direcao, legenda }) => ({ tipo, titulo, nota, tema, roteiro, direcao, legenda }));
export const planoDosModelos = (l) => l.map(({ tipo, titulo, nota, tema, direcao }) => ({ tipo, titulo, nota, tema, direcao }));

export const avisoDosModelos = (l) => (l.length ? `
A equipe marcou ${l.length === 1 ? "um post aprovado como modelo" : `${l.length} posts aprovados como modelo, um por tipo`} (em "modelos"). Siga o jeito do modelo do mesmo tipo, como diz a parte "Modelo do cliente" do seu CLAUDE.md.\n` : "");

/** Do carrossel, bastam a capa, uma tela do meio e a última. */
export function artesParaVer(artes) {
  if (artes.length <= 3) return artes;
  return [artes[0], artes[Math.floor(artes.length / 2)], artes.at(-1)];
}

/** A página que gerou a arte, sem as fotos dela: o Designer copia a montagem, nunca a foto de outro post. O logo fica. */
export function montagemDoModelo(html, base, logo) {
  if (typeof html !== "string" || html.length < 50) return null;
  const limpo = html.replace(/data:(?:image|font)\/[^"')\s]{200,}/g, "FOTO-DO-MODELO")
    .replace(/https?:\/\/[^"'()\s<>]+\/storage\/v1\/object\/public\/midias\/[^"'()\s<>]+/g, (u) => (logo && u === base(logo) ? u : "FOTO-DO-MODELO"))
    .replace(/\{\{(?:banco|quadro)-\d+\}\}/g, "FOTO-DO-MODELO");
  return limpo.length > 60_000 ? null : limpo;
}
