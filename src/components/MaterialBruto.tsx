// O material bruto de um post: um botão só e uma lista só, para fotos e vídeos. Onde cada um fica guardado é problema da plataforma (ver lib/envio).
import { Check, Film, Plus, Upload, X } from "lucide-react";
import { patchDoc } from "@/lib/db";
import { ehImagem } from "@/lib/anexos";
import { useEnvio } from "@/lib/envio";
import { fmtSize, plural } from "@/lib/format";
import { blobUrl, R2 } from "@/lib/supabase";
import type { Arquivo, Doc, MidiaItem, Post } from "@/lib/types";
import { MAX_PRONTO_MB, MAX_VIDEO_GB, useEnviosVideo, videoUrl } from "@/lib/videos";
import { EnviosVideo } from "./EnviosVideo";
import { errMsg, useToast } from "./ui";

const midiaDe = (a: Arquivo): MidiaItem => ({ id: a.videoId ? R2 + a.videoId : a.assetId!, nome: a.nome, tipo: a.tipo });

/** O botão de envio de um post, igual em todas as telas. */
export function EnviarMaterial({ clienteId, postId, garantirSalvo, rotulo = "Enviar material", primario }: { clienteId: string; postId?: string; garantirSalvo?: () => Promise<string | null>; rotulo?: string; primario?: boolean }) {
  const toast = useToast(), { indo, enviar, rotulo: andamento } = useEnvio();
  const mandar = async (lista: File[]) => {
    const id = lista.length ? postId ?? await garantirSalvo?.() : null;
    if (!id) return;
    try {
      const r = await enviar(lista, { clienteId, postId: id, pasta: "A usar" }), n = r.fotos + r.outros;
      r.avisos.forEach((m) => toast(m));
      if (n) toast(`${plural(n, "arquivo guardado", "arquivos guardados")} neste post.`);
    } catch (e) { toast(errMsg(e)); }
  };
  return <label className={`btn sm aq-enviar ${primario ? "primary" : ""}`}><Upload size={14} aria-hidden="true" />{andamento || rotulo}<input type="file" className="sr" multiple disabled={!!indo} accept="image/*,video/*,.mov,.mp4,.m4v,.mkv,.mts,.heic" onChange={(e) => { const l = Array.from(e.target.files ?? []); e.target.value = ""; void mandar(l); }} /></label>;
}

export default function MaterialBruto({ clienteId, postId, post, arquivos, garantirSalvo, onUsar, nota }: {
  clienteId: string; postId?: string; post: Post; arquivos: Doc<Arquivo>[]; garantirSalvo?: () => Promise<string | null>; /** Sem isto, o botão de pôr na mídia não aparece. */ onUsar?: (m: MidiaItem) => void; nota?: string;
}) {
  const toast = useToast(), envios = useEnviosVideo(postId);
  const itens = postId ? arquivos.filter((a) => a.postId === postId && (a.assetId || a.videoId)) : [];
  const fotos = itens.filter((a) => a.assetId && ehImagem(a as never)), outros = itens.filter((a) => !fotos.includes(a));
  const usado = (a: Arquivo) => post.etapas.midia.itens.some((m) => m.id === midiaDe(a).id);
  /** Só o que as redes aceitam entra direto na mídia. */
  const serve = (a: Arquivo) => !a.videoId || (/\.(mp4|mov)$/i.test(a.nome) && (a.tamanho ?? 0) <= MAX_PRONTO_MB[post.canal] * 1024 * 1024);
  const tirar = async (a: Doc<Arquivo>) => { try { await patchDoc<Arquivo>("arquivos", a.id, { postId: null }); toast("Fora deste post. O arquivo continua em Arquivos."); } catch (e) { toast(errMsg(e)); } };
  const acoes = (a: Doc<Arquivo>, cresce = "") => <div className="row nowrap" style={{ gap: 4 }}>
    {onUsar && serve(a) && <button type="button" className={`btn sm ${cresce}`} disabled={usado(a)} onClick={() => onUsar(midiaDe(a))}>{usado(a) ? <><Check size={12} />Na mídia</> : <><Plus size={12} />Usar</>}</button>}
    <button type="button" className="btn sm icon" aria-label={`Tirar ${a.nome} do material`} title="Tira deste post. O arquivo continua em Arquivos." onClick={() => tirar(a)}><X size={12} /></button></div>;
  return (
    <div className="col" style={{ gap: 10 }} role="group" aria-label="Material bruto">
      <div className="row"><b className="grow">Material bruto{itens.length ? ` · ${itens.length}` : ""}</b><EnviarMaterial clienteId={clienteId} postId={postId} garantirSalvo={garantirSalvo} /></div>
      {nota && <span className="small muted">{nota}</span>}
      {!!outros.length && <div className="col" style={{ gap: 6 }}>{outros.map((a) => <div key={a.id} className="mb-video"><Film size={16} aria-hidden="true" /><a href={a.videoId ? videoUrl(a.videoId) : blobUrl(a.assetId)} target="_blank" rel="noreferrer">{a.nome}</a><small>{fmtSize(a.tamanho)}</small>{acoes(a)}</div>)}</div>}
      {!!fotos.length && <div className="row" style={{ alignItems: "flex-start" }}>{fotos.map((a) => (
        <div key={a.id} className="col" style={{ width: 110, gap: 6 }}>
          <a href={blobUrl(a.assetId)} target="_blank" rel="noreferrer" title={a.nome}><img src={blobUrl(a.assetId)} alt={a.nome} loading="lazy" style={{ width: 110, height: 110, objectFit: "cover", borderRadius: 10, display: "block" }} /></a>
          {acoes(a, "grow")}
        </div>))}</div>}
      <EnviosVideo envios={envios} />
      <span className="small muted">{envios.length ? "Pode continuar usando a plataforma, mas não feche esta página até terminar." : `Imagens até 25 MB e vídeos até ${MAX_VIDEO_GB} GB. Tudo fica também em Arquivos, na pasta deste post.`}</span>
    </div>
  );
}
