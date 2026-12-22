// Arquivos enviados junto com um pedido ao Diretor. Ficam no Storage; o pedido guarda só a referência.
import { uploadFile } from "./db";
import { sb } from "./supabase";
import type { MidiaItem } from "./types";

/** Limite por arquivo do plano atual do Supabase (grátis). No plano Pro dá para aumentar. */
export const MAX_MB = 50;
/** Limites das telas de arquivos, com o texto que aparece nelas. */
export const LIMITES = `Imagens e documentos até 25 MB e vídeos até ${MAX_MB} MB por arquivo.`;
export function passaDoLimite(f: File): string | null {
  const max = f.type.startsWith("video") ? MAX_MB : 25;
  return f.size > max * 1024 * 1024 ? `${f.name} passa de ${max} MB, o limite por arquivo.` : null;
}
export const MAX_ANEXOS = 5;
export const ACEITA = "video/*,image/*,audio/*,application/pdf,.mov,.mp4,.m4a,.heic,.pdf";

export const ehVideo = (m: MidiaItem) => /^video\//.test(m.tipo ?? "") || /\.(mp4|mov|webm|m4v)$/i.test(m.nome ?? "");
export const ehImagem = (m: MidiaItem) => /^image\//.test(m.tipo ?? "") || /\.(png|jpe?g|webp|gif|heic)$/i.test(m.nome ?? "");

export const anexosDe = (entrada?: Record<string, unknown>) =>
  (Array.isArray(entrada?.anexos) ? entrada.anexos : []).filter((x): x is MidiaItem => typeof x?.id === "string");

/** Motivo para não aceitar o arquivo, ou null. */
export function recusarAnexo(f: File): string | null {
  if (!/^(video|image|audio)\/|^application\/pdf$/.test(f.type) && !/\.(mp4|mov|m4v|webm|m4a|mp3|wav|png|jpe?g|webp|gif|heic|pdf)$/i.test(f.name)) return `${f.name}: envie vídeo, imagem, áudio ou PDF.`;
  if (f.size > MAX_MB * 1024 * 1024) return `${f.name} passa de ${MAX_MB} MB, o limite por arquivo do plano atual.`;
  return null;
}

/** Envia todos ou nenhum: se um falhar, os que já subiram são apagados. */
export async function enviarAnexos(files: File[]): Promise<MidiaItem[]> {
  const prontos: MidiaItem[] = [];
  try {
    for (const f of files) { const u = await uploadFile(f); prontos.push({ id: u.id, nome: u.nome, tipo: u.tipo }); }
    return prontos;
  } catch (e) { await apagarAnexos(prontos); throw e; }
}

export async function apagarAnexos(itens: MidiaItem[]) {
  if (itens.length) await sb.storage.from("midias").remove(itens.map((x) => x.id)).catch(() => undefined);
}
