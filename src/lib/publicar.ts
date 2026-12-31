// Publicar nas redes: prepara as mídias no formato que a Meta aceita e pede a publicação.
// O pedido passa pelo Revisor (no Mac) e pela fila de aprovação; quem publica é o servidor.
import { useRows, uploadFile } from "./db";
import { blobUrl, sb } from "./supabase";
import { ETAPAS_POST, type MidiaItem, type Post } from "./types";
import type { MetaConexao } from "./meta";

export type StatusEnvio = "em_revisao" | "aguardando_aprovacao" | "agendado" | "enviando" | "processando" | "publicado" | "erro" | "conferir" | "cancelado";
export interface Envio { id: string; grupo: string; cliente_id: string; post_id: string | null; conexao_id: string | null; rede: "instagram" | "facebook"; conta: string | null;
  formato: FormatoEnvio; quando: string | null; status: StatusEnvio; aprovado_em: string | null; link: string | null; publicado_em: string | null; erro: string | null; criado_em: string;
  /** Até quando pode sair. Vazio = sem horário marcado, sem prazo. */ limite?: string | null; vencido_em?: string | null; legenda?: string; editado_em?: string | null }
export type FormatoEnvio = "imagem" | "carrossel" | "reels" | "story";
export interface MidiaPronta { id: string; tipo: string; /** Tela de carrossel com movimento: vai para o Instagram no lugar da imagem. */ video?: string }
export interface PublicacaoPedida { grupo: string; contas: { rede: string; conta: string }[]; formato: FormatoEnvio; legenda: string; midias: MidiaPronta[]; capa_id?: string | null; quando?: string | null }

export const FORMATO_ENVIO: Record<FormatoEnvio, string> = { imagem: "Imagem", carrossel: "Carrossel", reels: "Reels", story: "Story" };
export const STATUS_ENVIO: Record<StatusEnvio, [string, string]> = {
  em_revisao: ["Com o Revisor", "violet"], aguardando_aprovacao: ["Na fila de aprovação", "warn"], agendado: ["Agendado", "violet"],
  enviando: ["Enviando", "warn"], processando: ["A Meta está processando", "warn"], publicado: ["Publicado", "ok"],
  erro: ["Não saiu", "bad"], conferir: ["Confira na conta", "bad"], cancelado: ["Cancelado", ""],
};

export const useEnvios = (postId: string) =>
  useRows<Envio>("meta_envios", (q) => q.select("id,grupo,cliente_id,post_id,conexao_id,rede,conta,formato,quando,status,aprovado_em,link,publicado_em,erro,criado_em,limite,vencido_em,legenda,editado_em")
    .eq("post_id", postId).order("criado_em", { ascending: false }), [postId]);

const ehVideo = (m: MidiaItem) => /^video\//.test(m.tipo ?? "") || /\.(mp4|mov|m4v)$/i.test(m.id);

export function formatoDoPost(p: Post): FormatoEnvio {
  const itens = p.etapas.midia.itens;
  if (p.canal === "Stories") return "story";
  if (itens.length > 1) return "carrossel";
  return itens[0] && ehVideo(itens[0]) ? "reels" : "imagem";
}

/** O que ainda falta para o post poder ir para as redes. */
export function pendencias(p: Post): string[] {
  const f: string[] = [];
  const abertas = ETAPAS_POST.filter((e) => p.etapas[e.k].status !== "Aprovado").map((e) => e.n);
  if (abertas.length) f.push(`Aprovar: ${abertas.join(", ")}`);
  const n = p.etapas.midia.itens.length;
  if (!n) f.push("Colocar a mídia do post");
  if (n > 10) f.push("Deixar no máximo 10 mídias");
  if (p.canal === "Stories" && n > 1) f.push("Deixar uma mídia só (cada story é um post)");
  if (p.canal !== "Stories" && !p.etapas.legenda.texto.trim()) f.push("Escrever a legenda");
  return f;
}

/** Por que esta conta não recebe este post (ou null se recebe). */
export function contaRecusa(c: MetaConexao, p: Post): string | null {
  if (c.status !== "ativa") return "reconecte na aba Redes";
  if (c.rede === "facebook") {
    if (p.canal === "Stories") return "stories no Facebook: em breve";
    if (p.etapas.midia.itens.length > 1 && p.etapas.midia.itens.some(ehVideo)) return "o carrossel do Facebook só aceita imagens";
  }
  return null;
}

/** Post programado só sai até 15 minutos depois do horário marcado. Quem garante é o banco (`_envio_limite`). */
export const PRAZO_MIN = 15;
export const limiteDe = (quando: Date | string) => new Date(new Date(quando).getTime() + PRAZO_MIN * 60_000);

/** Data e hora do post, em Brasília. */
export const quandoDoPost = (p: Post) => (p.data ? new Date(`${p.data}T${p.hora || "10:00"}:00-03:00`) : null);

async function comoJpeg(m: MidiaItem, story: boolean): Promise<MidiaPronta> {
  const nome = m.nome || "imagem";
  const r = await fetch(blobUrl(m.id));
  if (!r.ok) throw new Error(`não consegui abrir ${nome}`);
  const bmp = await createImageBitmap(await r.blob()).catch(() => { throw new Error(`${nome} não é uma imagem que dá para publicar`); });
  const prop = bmp.width / bmp.height;
  if (!story && (prop < 0.795 || prop > 1.915)) throw new Error(`${nome} está fora da proporção do feed (de 4:5 em pé até 1,91:1 deitada)`);
  const largura = Math.min(1440, bmp.width);
  const cv = document.createElement("canvas");
  cv.width = largura; cv.height = Math.floor(largura / Math.max(prop, story ? 0 : 0.8));
  const cx = cv.getContext("2d")!;
  cx.fillStyle = "#fff"; cx.fillRect(0, 0, cv.width, cv.height); // transparência vira branco
  cx.drawImage(bmp, 0, 0, cv.width, cv.width / prop);
  for (const q of [0.93, 0.85, 0.7]) {
    const b = await new Promise<Blob | null>((ok) => cv.toBlob(ok, "image/jpeg", q));
    if (b && b.size < 7.9e6) { const u = await uploadFile(new File([b], "publicar.jpg", { type: "image/jpeg" })); return { id: u.id, tipo: "image/jpeg" }; }
  }
  throw new Error(`${nome} ficou grande demais para o Instagram`);
}

async function conferirVideo(m: MidiaItem, f: FormatoEnvio, redes: string[]): Promise<MidiaPronta> {
  const nome = m.nome || "o vídeo";
  const mov = /quicktime/.test(m.tipo ?? "") || /\.mov$/i.test(m.id);
  if (!mov && !/mp4/.test(m.tipo ?? "") && !/\.mp4$/i.test(m.id)) throw new Error(`${nome} precisa ser MP4 ou MOV`);
  const seg = await new Promise<number>((ok, falha) => {
    const v = document.createElement("video"); v.preload = "metadata";
    v.onloadedmetadata = () => ok(v.duration); v.onerror = () => falha(new Error(`não consegui abrir ${nome}`)); v.src = blobUrl(m.id);
  });
  const max = redes.includes("facebook") ? 90 : f === "reels" ? 900 : 60;
  if (seg < 3 || seg > max) throw new Error(`${nome} tem ${Math.round(seg)} s; aqui o vídeo precisa ter de 3 a ${max} s`);
  return { id: m.id, tipo: mov ? "video/quicktime" : "video/mp4" };
}

export async function pedirPublicacao(id: string, p: Post, contas: MetaConexao[], quando: Date | null) {
  const f = formatoDoPost(p);
  const midias: MidiaPronta[] = [];
  for (const m of p.etapas.midia.itens) midias.push(ehVideo(m) ? await conferirVideo(m, f, contas.map((c) => c.rede)) : { ...(await comoJpeg(m, f === "story")), ...(m.video && f === "carrossel" ? { video: (await conferirVideo({ ...m, id: m.video, tipo: "video/mp4" }, f, [])).id } : {}) });
  let capa: string | null = null;
  const capaId = p.etapas.midia.capaId;
  if (f === "reels" && capaId && capaId !== p.etapas.midia.itens[0].id) capa = (await comoJpeg({ id: capaId, nome: "a capa" }, true)).id;
  const { error } = await sb.rpc("publicacao_pedir", { p_post: id, p_conexoes: contas.map((c) => c.id), p_midias: midias, p_capa: capa, p_quando: quando?.toISOString() ?? null });
  if (error) throw error;
}

const acao = async (fn: string, id: string) => { const { error } = await sb.rpc(fn, { p_envio: id }); if (error) throw error; };
export const cancelarEnvio = (id: string) => acao("publicacao_cancelar", id);
/** Edita o texto ou apaga um post que já está no Facebook. */
export async function mexerNoPost(envio: string, acao: "editar" | "apagar", texto?: string) {
  const { error } = await sb.functions.invoke("meta-post", { body: { envio, acao, texto } });
  if (!error) return;
  const d = await (error as { context?: Response }).context?.json?.().catch(() => null);
  throw new Error(d?.erro ?? "Não consegui falar com o Facebook agora.");
}
export const repetirEnvio = (id: string) => acao("publicacao_repetir", id);
