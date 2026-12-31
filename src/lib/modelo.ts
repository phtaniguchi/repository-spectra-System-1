// Peça aprovada vira modelo: a equipe marca um post aprovado, e os próximos do mesmo cliente e do mesmo tipo seguem o jeito dele.
// A marca mora no próprio post (`modelo`). Quem entrega o modelo aos agentes é o banco (`_modelos_do_cliente`), na hora em que o pedido começa.
import { patchDoc, recarregar, type Doc } from "./db";
import { postStatus, type MarcaDeModelo, type Post } from "./types";

/** Stories têm outro tamanho e outro texto: contam como um tipo à parte. Mesma regra do banco e do Mac. */
export const tipoDeModelo = (p: Pick<Post, "canal" | "formato">) => (p.canal === "Stories" ? "Stories" : p.formato);

/** Os marcados deste tipo, do mais novo para o mais antigo. */
const marcados = (posts: Doc<Post>[], tipo: string) =>
  posts.filter((p) => p.modelo && tipoDeModelo(p) === tipo).sort((a, b) => b.modelo!.em.localeCompare(a.modelo!.em));

/** O modelo que vale hoje. Se ele voltou para ajuste, deixa de valer até ser aprovado de novo. */
export const modeloEmUso = (posts: Doc<Post>[], tipo: string) => marcados(posts.filter((p) => postStatus(p) === "Aprovado"), tipo)[0];

/** Marca o post e desmarca o anterior do mesmo tipo. */
export async function usarComoModelo(post: Doc<Post>, nota: string, posts: Doc<Post>[]) {
  const modelo: MarcaDeModelo = { em: new Date().toISOString(), ...(nota.trim() ? { nota: nota.trim().slice(0, 600) } : {}) };
  await patchDoc<Post>("posts", post.id, { modelo });
  for (const p of marcados(posts, tipoDeModelo(post))) if (p.id !== post.id) await patchDoc<Post>("posts", p.id, { modelo: null });
  recarregar("posts");
}
export async function deixarDeUsar(id: string) {
  await patchDoc<Post>("posts", id, { modelo: null });
  recarregar("posts");
}
