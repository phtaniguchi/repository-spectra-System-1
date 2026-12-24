// Vídeos brutos de um post: envio com andamento e lista do que já chegou.
import { Film, RotateCcw, Upload, X } from "lucide-react";
import { fmtSize } from "@/lib/format";
import type { Arquivo, Doc } from "@/lib/types";
import { cancelarVideo, ehArquivoDeVideo, enviarVideo, MAX_VIDEO_GB, tentarDeNovo, useEnviosVideo, videoUrl, type EnvioVideo } from "@/lib/videos";
import { Bar, useToast } from "./ui";

/** Andamento dos vídeos que estão subindo. */
export function EnviosVideo({ envios }: { envios: EnvioVideo[] }) {
  return <>{envios.map((v) => { const pct = Math.floor((v.enviado / v.tamanho) * 100); return (
        <div key={v.chave} className="col" style={{ gap: 6, background: "#fff", borderRadius: 12, padding: 10 }}>
          <div className="row nowrap small"><span className="grow" style={{ overflowWrap: "anywhere" }}>{v.nome}</span><span className="muted">{v.estado === "fila" ? "Na fila" : v.estado === "erro" ? "Parou" : `${pct}% de ${fmtSize(v.tamanho)}`}</span>
            {v.estado === "erro" && <button type="button" className="btn sm" onClick={() => tentarDeNovo(v.chave)}><RotateCcw size={12} />Continuar</button>}
            <button type="button" className="btn sm icon" aria-label={`Cancelar o envio de ${v.nome}`} onClick={() => cancelarVideo(v.chave)}><X size={12} /></button></div>
          <Bar pct={pct} />
          {v.erro && <span className="small" style={{ color: "var(--danger)" }}>O envio parou: {v.erro}.</span>}
        </div>); })}</>;
}

export default function VideosBrutos({ clienteId, postId, arquivos, garantirSalvo }: { clienteId: string; postId?: string; arquivos: Doc<Arquivo>[]; garantirSalvo?: () => Promise<string | null> }) {
  const toast = useToast();
  const envios = useEnviosVideo(postId);
  const prontos = postId ? arquivos.filter((a) => a.postId === postId && a.videoId) : [];
  const enviar = async (lista: File[]) => {
    const id = lista.length ? postId ?? await garantirSalvo?.() : null;
    if (!id) return;
    for (const f of lista) { const motivo = ehArquivoDeVideo(f) ? enviarVideo(f, clienteId, id) : `${f.name} não é um vídeo.`; if (motivo) toast(motivo); }
  };
  return (
    <div className="col" style={{ gap: 8 }} role="group" aria-label="Vídeos brutos">
      <div className="row"><b className="small grow">Vídeos brutos{prontos.length ? ` · ${prontos.length}` : ""}</b>
        <label className="btn sm" style={{ cursor: "pointer" }}><Upload size={14} />Enviar vídeos<input type="file" hidden multiple accept="video/*,.mov,.mp4,.m4v,.mkv,.mts" onChange={(e) => { const l = Array.from(e.target.files ?? []); e.target.value = ""; void enviar(l); }} /></label></div>
      {prontos.map((a) => <a key={a.id} className="row nowrap small" href={videoUrl(a.videoId!)} target="_blank" rel="noreferrer"><Film size={14} aria-hidden="true" /><span className="grow" style={{ overflowWrap: "anywhere" }}>{a.nome}</span><span className="muted">{fmtSize(a.tamanho)}</span></a>)}
      <EnviosVideo envios={envios} />
      <span className="small muted">{envios.length ? "Pode continuar usando a plataforma, mas não feche esta página até terminar." : `Até ${MAX_VIDEO_GB} GB por vídeo. Para apagar, use Arquivos.`}</span>
    </div>
  );
}
