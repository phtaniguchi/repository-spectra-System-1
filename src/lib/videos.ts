// Vídeos brutos: ficam no Cloudflare R2 e sobem em pedaços, para aguentar arquivo grande e internet que oscila.
// O envio continua enquanto a pessoa navega pela plataforma; só para se a página for fechada.
import { useSyncExternalStore } from "react";
import { getDoc, patchDoc, recarregar, saveDoc } from "./db";
import { R2, sb } from "./supabase";
import { resumoPortal, type Arquivo, type Post } from "./types";

export const MAX_VIDEO_GB = 10;
/** Vídeo pronto: o maior que o Instagram aceita por Reels e por story. */
export const MAX_PRONTO_MB = { Feed: 300, Stories: 100 };
/** Espaço grátis do R2; acima disso a Cloudflare cobra por GB. */
export const GRATIS_GB = 10;
export const ehArquivoDeVideo = (f: File) => /^video\//.test(f.type) || /\.(mp4|mov|m4v|webm|mkv|avi|3gp|mts)$/i.test(f.name);
export const videoUrl = (id: string) => `/api/videos/${id}`;

export interface EnvioVideo { /** Vídeo editado: entra na mídia do post, e não no material bruto. */ pronto?: boolean; chave: number; /** Vazio: vídeo do cliente, sem post. */ postId: string; clienteId: string; nome: string; tamanho: number; enviado: number; estado: "fila" | "enviando" | "erro"; erro?: string }
interface Trabalho extends EnvioVideo { file: File; pasta: string; remoto?: { id: string; envio: string; parte: number }; partes: Map<number, unknown>; xhrs: Set<XMLHttpRequest>; cancelado?: boolean }

let trabalhos: Trabalho[] = [], foto: EnvioVideo[] = [], seq = 0, rodando = false;
const ouvintes = new Set<() => void>();
const avisar = () => { foto = trabalhos.map(({ chave, pronto, postId, clienteId, nome, tamanho, enviado, estado, erro }) => ({ chave, pronto, postId, clienteId, nome, tamanho, enviado, estado, erro })); ouvintes.forEach((f) => f()); };
const segurar = (e: BeforeUnloadEvent) => { e.preventDefault(); e.returnValue = ""; };

class Falha extends Error { constructor(m: string, readonly status: number) { super(m); } }
const token = async () => (await sb.auth.getSession()).data.session?.access_token ?? "";
async function api<T>(caminho: string, method: string, corpo?: unknown): Promise<T> {
  const r = await fetch(`/api/videos${caminho}`, { method, headers: { Authorization: `Bearer ${await token()}`, ...(corpo ? { "Content-Type": "application/json" } : {}) }, body: corpo ? JSON.stringify(corpo) : undefined });
  const j = await r.json().catch(() => null) as (T & { erro?: string }) | null;
  if (!r.ok || !j) throw new Falha(j?.erro ?? "o espaço de vídeos não respondeu", r.status);
  return j;
}

function mandarParte(t: Trabalho, n: number, dado: Blob, tk: string, andou: (b: number) => void) {
  return new Promise<unknown>((ok, falhou) => {
    const x = new XMLHttpRequest(); t.xhrs.add(x);
    x.open("PUT", `/api/videos/${t.remoto!.id}/partes/${n}?envio=${encodeURIComponent(t.remoto!.envio)}`);
    x.setRequestHeader("Authorization", `Bearer ${tk}`);
    x.upload.onprogress = (e) => andou(e.loaded);
    x.onloadend = () => {
      t.xhrs.delete(x);
      let j: { erro?: string } | null = null; try { j = JSON.parse(x.responseText); } catch { /* sem resposta */ }
      if (x.status === 200 && j) ok(j); else falhou(new Falha(j?.erro ?? "a internet caiu durante o envio", x.status));
    };
    x.send(dado);
  });
}

/** O vídeo editado entra na mídia do post. Se ela já tinha sido enviada ou aprovada, volta para Aprovações. */
async function porNaMidia(t: Trabalho, id: string) {
  const p = await getDoc<Post>("posts", t.postId);
  if (!p) throw new Error("o post deste vídeo não existe mais");
  const m = p.etapas.midia;
  if (m.itens.some((x) => x.id === R2 + id)) return;
  const midia = { ...m, itens: [...m.itens, { id: R2 + id, nome: t.nome, tipo: /\.mov$/i.test(t.nome) ? "video/quicktime" : "video/mp4" }], status: m.status === "Rascunho" ? m.status : "Em aprovação" as const };
  const etapas = { ...p.etapas, midia };
  await patchDoc<Post>("posts", t.postId, { etapas, status: resumoPortal({ ...p, etapas }) });
  recarregar("posts");
}

async function enviar(t: Trabalho) {
  t.remoto ??= await api<{ id: string; envio: string; parte: number }>("", "POST", { nome: t.nome, tipo: t.file.type, tamanho: t.tamanho });
  const { id, envio, parte } = t.remoto, total = Math.ceil(t.tamanho / parte), meio = new Map<number, number>();
  const faltam = Array.from({ length: total }, (_, i) => i + 1).filter((n) => !t.partes.has(n));
  const tam = (n: number) => Math.min(parte, t.tamanho - (n - 1) * parte);
  const medir = () => { let b = 0; for (const n of t.partes.keys()) b += tam(n); for (const v of meio.values()) b += v; t.enviado = Math.min(b, t.tamanho); avisar(); };
  let parou = false;
  const fila = async () => {
    for (let n = faltam.shift(); n && !parou && !t.cancelado; n = faltam.shift()) {
      const k = n;
      for (let tentativa = 1; ; tentativa++) {
        try {
          const r = await mandarParte(t, k, t.file.slice((k - 1) * parte, k * parte), await token(), (b) => { meio.set(k, Math.min(b, tam(k))); medir(); });
          meio.delete(k); t.partes.set(k, r); medir(); break;
        } catch (e) {
          meio.delete(k);
          const s = e instanceof Falha ? e.status : 0;
          if (parou || t.cancelado || tentativa >= 5 || (s >= 400 && s < 500 && s !== 401)) { parou = true; throw e; }
          await new Promise((r) => setTimeout(r, 1000 * 2 ** tentativa));
        }
      }
    }
  };
  const fim = (await Promise.allSettled([fila(), fila(), fila()])).find((r) => r.status === "rejected");
  if (t.cancelado) return;
  if (fim) throw (fim as PromiseRejectedResult).reason;
  await api(`/${id}/concluir?envio=${encodeURIComponent(envio)}`, "POST", { partes: [...t.partes.entries()].sort((a, b) => a[0] - b[0]).map((x) => x[1]) });
  try {
    await saveDoc<Arquivo>("arquivos", { clienteId: t.clienteId, postId: t.pronto ? null : t.postId || null, nome: t.nome, tipo: t.file.type || "video/mp4", tamanho: t.tamanho, pasta: t.pronto ? "Usados" : t.pasta, videoId: id, url: videoUrl(id), em: new Date().toISOString() }, `video-${id.slice(0, 40)}`);
  } catch (e) { // sem registro na plataforma, o vídeo ficaria guardado sem ninguém ver
    t.remoto = undefined; t.partes.clear(); await apagarVideo(id).catch(() => undefined); throw e;
  }
  if (t.pronto) await porNaMidia(t, id);
}

async function rodar() {
  if (rodando) return;
  rodando = true; window.addEventListener("beforeunload", segurar);
  for (let t = trabalhos.find((x) => x.estado === "fila"); t; t = trabalhos.find((x) => x.estado === "fila")) {
    const atual = t; atual.estado = "enviando"; atual.erro = undefined; avisar();
    try { await enviar(atual); trabalhos = trabalhos.filter((x) => x !== atual); }
    catch (e) { if (!atual.cancelado) { atual.estado = "erro"; atual.erro = e instanceof Error ? e.message : "o envio falhou"; } }
    avisar();
  }
  rodando = false; window.removeEventListener("beforeunload", segurar);
}

/** Põe um vídeo na fila de envio. Devolve o motivo quando ele não pode ser enviado. */
export function enviarVideo(file: File, clienteId: string, postId: string, pronto = false, pasta = "A usar"): string | null {
  if (!file.size) return `${file.name} está vazio.`;
  if (file.size > MAX_VIDEO_GB * 1024 ** 3) return `${file.name} passa de ${MAX_VIDEO_GB} GB, o limite por vídeo.`;
  trabalhos = [...trabalhos, { chave: ++seq, pronto, postId, clienteId, pasta, nome: file.name, tamanho: file.size, enviado: 0, estado: "fila", file, partes: new Map(), xhrs: new Set() }];
  avisar(); void rodar(); return null;
}
/** Continua de onde parou. */
export function tentarDeNovo(chave: number) { const t = trabalhos.find((x) => x.chave === chave); if (t?.estado === "erro") { t.estado = "fila"; avisar(); void rodar(); } }
export function cancelarVideo(chave: number) {
  const t = trabalhos.find((x) => x.chave === chave); if (!t) return;
  t.cancelado = true; t.xhrs.forEach((x) => x.abort()); trabalhos = trabalhos.filter((x) => x !== t); avisar();
  if (t.remoto) void api(`/${t.remoto.id}/cancelar?envio=${encodeURIComponent(t.remoto.envio)}`, "POST").catch(() => undefined); // o R2 descarta sozinho em 7 dias
}
const useTodos = () => useSyncExternalStore((f) => { ouvintes.add(f); return () => { ouvintes.delete(f); }; }, () => foto);
export const useEnviosVideo = (postId?: string, pronto = false) => useTodos().filter((x) => x.postId === postId && !!x.pronto === pronto);
/** Vídeos brutos deste cliente que estão subindo, de qualquer post. */
export const useEnviosCliente = (clienteId: string) => useTodos().filter((x) => x.clienteId === clienteId && !x.pronto);

export const apagarVideo = (id: string) => api(`/${id}`, "DELETE");
export const espacoVideos = () => api<{ bytes: number; videos: number }>("", "GET");
