// Um caminho só para guardar arquivos do cliente: quem envia não escolhe onde. Vídeo de post e vídeo grande vão para o espaço de vídeos (R2); o resto, para o Storage.
import { useState } from "react";
import { passaDoLimite } from "./anexos";
import { saveDoc, uploadFile } from "./db";
import type { Arquivo } from "./types";
import { ehArquivoDeVideo, enviarVideo } from "./videos";

/** Lado maior de uma foto guardada: o dobro do que a arte de um post usa. */
const LADO = 2160;
const HEIC = /hei[cf]$/i;
/** Foto de câmera ou celular vem com até 15 MB: fica do tamanho que a arte aproveita. PNG, imagem pequena e o que o navegador não abre seguem como vieram. */
export async function reduzirFoto(f: File): Promise<File> {
  const heic = HEIC.test(f.type) || HEIC.test(f.name);
  if (!heic && !/^image\/(jpeg|webp)$/.test(f.type)) return f;
  try {
    const img = await createImageBitmap(f), k = Math.min(1, LADO / Math.max(img.width, img.height));
    if (k === 1 && !heic) { img.close(); return f; }
    const c = document.createElement("canvas"); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
    c.getContext("2d")!.drawImage(img, 0, 0, c.width, c.height); img.close();
    const b = await new Promise<Blob | null>((ok) => c.toBlob(ok, "image/jpeg", 0.88));
    return b && (heic || b.size < f.size) ? new File([b], f.name.replace(/\.[^.]+$/, "") + ".jpg", { type: "image/jpeg" }) : f;
  } catch { return f; }
}

export interface Destino { clienteId: string; postId?: string; pasta: string; /** Logo e contrato são guardados como vieram. */ original?: boolean }
export interface Enviados { fotos: number; outros: number; videos: number; avisos: string[] }

export async function enviarArquivos(lista: File[], d: Destino, andou: (feitos: number) => void = () => undefined): Promise<Enviados> {
  const r: Enviados = { fotos: 0, outros: 0, videos: 0, avisos: [] };
  let i = 0;
  for (const bruto of lista) {
    andou(i++);
    if (ehArquivoDeVideo(bruto) && (d.postId || passaDoLimite(bruto))) { const m = enviarVideo(bruto, d.clienteId, d.postId ?? "", false, d.pasta); if (m) r.avisos.push(m); else r.videos++; continue; }
    const f = d.original ? bruto : await reduzirFoto(bruto), motivo = passaDoLimite(f);
    if (motivo) { r.avisos.push(motivo); continue; }
    if (!d.original && (HEIC.test(f.type) || HEIC.test(f.name))) r.avisos.push(`${f.name} foi guardada, mas este navegador não converte HEIC. Para ela entrar nas artes, envie em JPG ou pelo Safari.`);
    try {
      const u = await uploadFile(f);
      await saveDoc<Arquivo>("arquivos", { clienteId: d.clienteId, ...(d.postId ? { postId: d.postId } : {}), nome: u.nome, tipo: u.tipo, tamanho: u.tamanho, pasta: d.pasta, assetId: u.id, em: new Date().toISOString() });
    } catch (e) { throw new Error(`${f.name} não foi enviado (${e instanceof Error ? e.message : "falhou"}). ${i > 1 ? `Os ${i - 1} anteriores já foram.` : ""}`.trim()); }
    if (/^image\//.test(f.type)) r.fotos++; else r.outros++;
  }
  return r;
}

/** Envio com contagem, para a tela mostrar "Enviando 3 de 40". */
export function useEnvio() {
  const [indo, setIndo] = useState<{ n: number; de: number } | null>(null);
  const enviar = async (lista: File[], d: Destino) => {
    setIndo({ n: 1, de: lista.length });
    try { return await enviarArquivos(lista, d, (n) => setIndo({ n: n + 1, de: lista.length })); } finally { setIndo(null); }
  };
  return { indo, enviar, rotulo: indo && (indo.de > 1 ? `Enviando ${indo.n} de ${indo.de}…` : "Enviando…") };
}
