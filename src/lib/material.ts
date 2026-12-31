// Material do post: a arte só é pedida quando ele tem fotos, escolhidas no banco do cliente ou enviadas e confirmadas pela equipe.
import { patchDoc, recarregar, type Doc } from "./db";
import { paraGravar } from "./gravacao";
import { sb } from "./supabase";
import type { Arquivo, Demanda, MaterialDoPost, MidiaItem, Post } from "./types";

/** O verificador entrega ao Designer no máximo estas fotos por post. */
export const MAX_FOTOS = 12;

export const fotosDoPost = (postId: string | undefined, arquivos: Doc<Arquivo>[]): MidiaItem[] =>
  postId ? arquivos.filter((a) => a.postId === postId && a.assetId && /^image\//.test(a.tipo ?? "")).map((a) => ({ id: a.assetId!, nome: a.nome, tipo: a.tipo })) : [];

/** Pastas que não entram no banco de fotos. Mesma regra do banco de dados (_banco_de_fotos). */
export const FORA_DO_BANCO = ["Marca", "Contratos", "Onboarding", "Usados"];
/** Fotos do cliente que podem ir para as artes: soltas em Arquivos, sem post, e que não são arte pronta. */
export const bancoDeFotos = (arquivos: Doc<Arquivo>[]) => arquivos.filter((a) => !a.postId && a.assetId && !a.assetId.startsWith("esp-") && /^image\/(jpeg|png|webp)$/.test(a.tipo ?? "") && !FORA_DO_BANCO.includes(a.pasta))
  .sort((a, b) => (b.em ?? "").localeCompare(a.em ?? ""));
export const comoFoto = (a: Arquivo): MidiaItem => ({ id: a.assetId!, nome: a.nome, tipo: a.tipo, banco: true });

/** Pede a escolha das fotos: de um post, ou de todos os que esperam. Devolve quantos posts entraram. */
export async function pedirFotos(clienteId: string, postId?: string): Promise<number> {
  const { data, error } = await sb.rpc("pedir_fotos", { p_cliente: clienteId, p_post: postId ?? null });
  if (error) throw new Error(error.message);
  recarregar("demandas");
  return Number(data ?? 0);
}
export const escolhendoFotos = (postId: string | undefined, demandas: Demanda[]) => !!postId && demandas.some((d) => d.tipo === "escolher_fotos" && ["na_fila", "em_producao", "aguardando_cota"].includes(d.status) && Array.isArray(d.entrada?.posts) && (d.entrada.posts as string[]).includes(postId));

/** Com a arte ou o vídeo pronto aprovado, o bruto sai do post e fica só na pasta dele em Arquivos. */
export const prontoAprovado = (p: Post) => p.etapas.midia.status === "Aprovado" && p.etapas.midia.itens.length > 0;
export const pastaDoPost = (p: Post) => `${p.titulo || "Sem título"} · ${p.data ? p.data.split("-").reverse().join("/") : "sem data"}`;

export interface PastaDePost { postId: string; nome: string; post: Doc<Post>; /** Reels com o roteiro aprovado, ainda sem vídeo. */ falta: boolean }
/** A pasta de cada post nasce sozinha: quando o roteiro de um Reels é aprovado, ou quando chega o primeiro arquivo do post.
 *  É calculada, não gravada: muda junto com o nome e a data do post. As que esperam vídeo vêm primeiro, pela data. */
export function pastasDosPosts(arquivos: Doc<Arquivo>[], posts: Doc<Post>[]): PastaDePost[] {
  const com = new Set(arquivos.filter((a) => a.postId && !a.pastaFixa).map((a) => a.postId!)), video = new Set(arquivos.filter((a) => a.postId && (a.videoId || /^video\//.test(a.tipo ?? ""))).map((a) => a.postId!));
  const l = posts.filter((p) => com.has(p.id) || paraGravar(p)).map((p) => ({ postId: p.id, nome: pastaDoPost(p), post: p, falta: paraGravar(p) && !video.has(p.id) }))
    .sort((a, b) => Number(b.falta) - Number(a.falta) || (a.falta ? 1 : -1) * (a.post.data ?? (a.falta ? "9" : "")).localeCompare(b.post.data ?? (b.falta ? "9" : "")) || a.postId.localeCompare(b.postId));
  const vezes = new Map<string, number>();
  for (const x of l) { const n = (vezes.get(x.nome) ?? 0) + 1; vezes.set(x.nome, n); if (n > 1) x.nome = `${x.nome} (${n})`; }
  return l;
}
export function comPastaDoPost(arquivos: Doc<Arquivo>[], pastas: PastaDePost[]): Doc<Arquivo>[] {
  const nomes = new Map(pastas.map((p) => [p.postId, p.nome]));
  return arquivos.map((a) => { const pasta = a.postId && !a.pastaFixa ? nomes.get(a.postId) : undefined; return pasta ? { ...a, pasta } : a; });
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
  await patchDoc<Post>("posts", postId, { escolha: null, material: { fotos, em: new Date().toISOString(), ...(estilo ? { estilo } : {}), ...(movimento ? { movimento } : {}) } });
  recarregar("posts");
}
