// Material do post: a arte só é pedida ao Designer quando a equipe envia e confirma as fotos dele.
import { patchDoc, recarregar, type Doc } from "./db";
import type { Arquivo, MaterialDoPost, MidiaItem, Post } from "./types";

/** O verificador entrega ao Designer no máximo estas fotos por post. */
export const MAX_FOTOS = 12;

export const fotosDoPost = (postId: string | undefined, arquivos: Doc<Arquivo>[]): MidiaItem[] =>
  postId ? arquivos.filter((a) => a.postId === postId && a.assetId && /^image\//.test(a.tipo ?? "")).map((a) => ({ id: a.assetId!, nome: a.nome, tipo: a.tipo })) : [];

/** Com a arte ou o vídeo pronto aprovado, o bruto sai do post e fica na pasta dele em Arquivos.
 *  A pasta é calculada, não gravada: muda junto com o nome e a data do post, e o bruto volta para o post se ele voltar para ajuste. */
export const prontoAprovado = (p: Post) => p.etapas.midia.status === "Aprovado" && p.etapas.midia.itens.length > 0;
export const pastaDoPost = (p: Post) => `${p.titulo || "Sem título"} · ${p.data ? p.data.split("-").reverse().join("/") : "sem data"}`;
export function comPastaDoPost(arquivos: Doc<Arquivo>[], posts: Doc<Post>[]): Doc<Arquivo>[] {
  const prontos = new Map(posts.filter(prontoAprovado).map((p) => [p.id, pastaDoPost(p)]));
  return arquivos.map((a) => { const pasta = a.postId && !a.pastaFixa ? prontos.get(a.postId) : undefined; return pasta ? { ...a, pasta } : a; });
}

export const textosAprovados = (p: Post) => (["tema", "roteiro", "direcao", "legenda"] as const).every((k) => p.etapas[k].status === "Aprovado" || (k === "legenda" && p.canal === "Stories"));

/** Já tem mídia, ou é Reels: nada é pedido sozinho ao Designer. Mesma regra do banco (_diretor_passa_post). */
export const pedeArte = (p: Post) => p.formato !== "Reels" && !p.etapas.midia.itens.length && p.etapas.midia.status !== "Aprovado" && p.publicacao !== "Publicado";
export const esperaMaterial = (p: Post) => pedeArte(p) && textosAprovados(p) && !p.material;

/** As fotos do post mudaram depois da confirmação. */
export function materialMudou(m: MaterialDoPost, fotos: MidiaItem[]) {
  const ids = (l: MidiaItem[]) => l.map((x) => x.id).sort().join();
  return ids(m.fotos) !== ids(fotos);
}

export async function confirmarMaterial(postId: string, fotos: MidiaItem[], estilo?: string, movimento?: boolean) {
  await patchDoc<Post>("posts", postId, { material: { fotos, em: new Date().toISOString(), ...(estilo ? { estilo } : {}), ...(movimento ? { movimento } : {}) } });
  recarregar("posts");
}
