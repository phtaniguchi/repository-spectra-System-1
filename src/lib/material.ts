// Material do post: a arte só é pedida ao Designer quando a equipe envia e confirma as fotos dele.
import { patchDoc, recarregar, type Doc } from "./db";
import type { Arquivo, MaterialDoPost, MidiaItem, Post } from "./types";

/** O verificador entrega ao Designer no máximo estas fotos por post. */
export const MAX_FOTOS = 12;

export const fotosDoPost = (postId: string | undefined, arquivos: Doc<Arquivo>[]): MidiaItem[] =>
  postId ? arquivos.filter((a) => a.postId === postId && a.assetId && /^image\//.test(a.tipo ?? "")).map((a) => ({ id: a.assetId!, nome: a.nome, tipo: a.tipo })) : [];

export const textosAprovados = (p: Post) => (["tema", "roteiro", "direcao", "legenda"] as const).every((k) => p.etapas[k].status === "Aprovado" || (k === "legenda" && p.canal === "Stories"));

/** Já tem mídia, ou é Reels: nada é pedido sozinho ao Designer. Mesma regra do banco (_diretor_passa_post). */
export const pedeArte = (p: Post) => p.formato !== "Reels" && !p.etapas.midia.itens.length && p.etapas.midia.status !== "Aprovado" && p.publicacao !== "Publicado";
export const esperaMaterial = (p: Post) => pedeArte(p) && textosAprovados(p) && !p.material;

/** As fotos do post mudaram depois da confirmação. */
export function materialMudou(m: MaterialDoPost, fotos: MidiaItem[]) {
  const ids = (l: MidiaItem[]) => l.map((x) => x.id).sort().join();
  return ids(m.fotos) !== ids(fotos);
}

export async function confirmarMaterial(postId: string, fotos: MidiaItem[]) {
  await patchDoc<Post>("posts", postId, { material: { fotos, em: new Date().toISOString() } });
  recarregar("posts");
}
