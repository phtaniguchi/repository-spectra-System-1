// Três começos para o mesmo Reels. O Redator manda as opções em "ganchos" e o roteiro a partir da cena seguinte;
// aqui a primeira opção (ou a que a equipe já tinha escolhido) entra no alto do roteiro. O mesmo bloco é lido pela tela em src/lib/ganchos.ts.
const txt = (x, max) => (typeof x === "string" ? x : "").replace(/\s+/g, " ").trim().slice(0, max).trim();
const BLOCO = /^\s*GANCHO \(0–3 s\)[^\n]*\n[\s\S]*?(?=\n\s*\n|$)/;
export const blocoDoGancho = (g) => ["GANCHO (0–3 s)", g.cena && `O que aparece: ${g.cena}`, `O que é dito: ${g.fala}`, g.tela && `Texto na tela: ${g.tela}`].filter(Boolean).join("\n");

/** Um post do Redator com as opções conferidas e o começo no roteiro. `atual` é o post de onde veio o pedido: no ajuste, a escolha da equipe continua. */
export function montarGanchos(post, atual) {
  if (!post || typeof post !== "object" || !("ganchos" in post)) return post;
  const { ganchos, ...resto } = post, vistas = new Set();
  const g = (Array.isArray(ganchos) ? ganchos : []).map((x) => ({ jeito: txt(x?.jeito, 40), fala: txt(x?.fala, 300), cena: txt(x?.cena, 300), tela: txt(x?.tela, 120) }))
    .filter((x) => x.fala && !vistas.has(x.fala.toLowerCase()) && vistas.add(x.fala.toLowerCase())).slice(0, 3)
    .map((x) => Object.fromEntries(Object.entries(x).filter(([, v]) => v)));
  const roteiro = typeof post.roteiro === "string" ? post.roteiro.trim() : "";
  if ((post.formato ?? atual?.formato) !== "Reels" || !roteiro || !g.length) return resto;
  const noRoteiro = BLOCO.exec(roteiro)?.[0].trim(), blocos = g.map(blocoDoGancho), jaEscolhido = blocos.indexOf(BLOCO.exec(atual?.etapas?.roteiro?.texto ?? "")?.[0].trim());
  if (noRoteiro && blocos.includes(noRoteiro)) return { ...resto, roteiro, ...(g.length > 1 ? { ganchos: g } : {}) };
  return { ...resto, roteiro: [blocos[Math.max(0, jaEscolhido)], roteiro.replace(BLOCO, "").trim()].filter(Boolean).join("\n\n"), ...(g.length > 1 ? { ganchos: g } : {}) };
}
