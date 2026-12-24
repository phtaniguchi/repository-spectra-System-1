// Material de um post: fotos e trechos que servem de base para a criação. Ficam em Arquivos, ligados a este post.
import { useState } from "react";
import { Link } from "react-router-dom";
import { Check, Plus, Upload, X } from "lucide-react";
import { patchDoc, saveDoc, uploadFile } from "@/lib/db";
import { blobUrl } from "@/lib/supabase";
import { ehImagem, LIMITES, passaDoLimite } from "@/lib/anexos";
import { plural } from "@/lib/format";
import { useGravacoes } from "@/lib/gravacao";
import { pastaDoPost, prontoAprovado } from "@/lib/material";
import type { Arquivo, Doc, Post } from "@/lib/types";
import { ehArquivoDeVideo, enviarVideo } from "@/lib/videos";
import ConfirmarMaterial from "./ConfirmarMaterial";
import PastaMac from "./PastaMac";
import VideosBrutos from "./VideosBrutos";
import { errMsg, useToast } from "./ui";

export default function MaterialPost({ postId, post, arquivos, garantirSalvo, onUsar }: {
  postId?: string; post: Post; arquivos: Doc<Arquivo>[]; garantirSalvo: () => Promise<string | null>; /** Sem isto, o botão de pôr na mídia não aparece. */ onUsar?: (a: Doc<Arquivo>) => void;
}) {
  const toast = useToast();
  const [enviando, setEnviando] = useState(false);
  const { pastas, ligado } = useGravacoes();
  const itens = postId ? arquivos.filter((a) => a.postId === postId && a.assetId) : [];
  const usado = (a: Arquivo) => post.etapas.midia.itens.some((m) => m.id === a.assetId);
  const video = post.formato === "Reels";
  const enviar = async (lista: File[]) => {
    if (!lista.length) return;
    setEnviando(true);
    try {
      const id = postId ?? await garantirSalvo();
      if (!id) return;
      let n = 0;
      for (const f of lista) {
        const motivo = passaDoLimite(f);
        // vídeo grande de Reels vai para os vídeos brutos, em vez de ser recusado
        if (motivo && video && ehArquivoDeVideo(f)) { const m = enviarVideo(f, post.clienteId, id); if (m) toast(m); continue; }
        if (motivo) { toast(motivo); continue; }
        const u = await uploadFile(f);
        await saveDoc<Arquivo>("arquivos", { clienteId: post.clienteId, postId: id, nome: u.nome, tipo: u.tipo, tamanho: u.tamanho, pasta: "A usar", assetId: u.id, em: new Date().toISOString() }); n++;
      }
      if (n) toast(`${plural(n, "arquivo guardado", "arquivos guardados")} no material deste post.`);
    } catch (e) { toast(errMsg(e)); } finally { setEnviando(false); }
  };
  if (postId && prontoAprovado(post)) {
    const n = arquivos.filter((a) => a.postId === postId && !a.pastaFixa).length;
    return n ? <p className="small muted" role="note" style={{ margin: 0 }}>O material bruto ({plural(n, "arquivo", "arquivos")}) está em Arquivos, na pasta <Link to={`/arquivos?cliente=${post.clienteId}&pasta=${encodeURIComponent(pastaDoPost(post))}`}>{pastaDoPost(post)}</Link>.</p> : null;
  }
  return (
    <section className="col card soft" style={{ padding: 14 }} aria-label="Material deste post">
      <div className="row"><b className="grow">Material bruto{itens.length ? ` · ${itens.length}` : ""}</b>
        <label className="btn sm" style={{ cursor: "pointer" }}><Upload size={14} />{enviando ? "Enviando…" : "Enviar material"}<input type="file" hidden multiple disabled={enviando} accept="image/*,video/*" onChange={(e) => { const l = Array.from(e.target.files ?? []); e.target.value = ""; enviar(l); }} /></label></div>
      <span className="small muted">{video ? "O que foi gravado para este Reels." : "As fotos que vão para a arte deste post."} Não vão para as redes nem para o portal enquanto você não puser na mídia. {LIMITES}</span>
      {!!itens.length && <div className="row" style={{ alignItems: "flex-start" }}>{itens.map((a) => (
        <div key={a.id} className="col" style={{ width: 110, gap: 6 }}>
          <a href={blobUrl(a.assetId!)} target="_blank" rel="noreferrer" title={a.nome}>{ehImagem(a as never) ? <img src={blobUrl(a.assetId!)} alt={a.nome} loading="lazy" style={{ width: 110, height: 110, objectFit: "cover", borderRadius: 10 }} />
            : <span className="empty small" style={{ width: 110, height: 110, padding: 6, overflowWrap: "anywhere" }}>{a.nome}</span>}</a>
          <div className="row nowrap" style={{ gap: 4 }}>
            {onUsar && <button type="button" className="btn sm grow" disabled={usado(a)} onClick={() => onUsar(a)}>{usado(a) ? <><Check size={12} />Na mídia</> : <><Plus size={12} />Usar</>}</button>}
            <button type="button" className="btn sm icon" aria-label={`Tirar ${a.nome} do material`} title="Tira deste post. O arquivo continua em Arquivos." onClick={async () => { try { await patchDoc<Arquivo>("arquivos", a.id, { postId: null }); toast("Fora do material. O arquivo continua em Arquivos."); } catch (e) { toast(errMsg(e)); } }}><X size={12} /></button></div>
        </div>))}</div>}
      {!video && postId && <ConfirmarMaterial post={post} postId={postId} arquivos={arquivos} />}
      {video && <><VideosBrutos clienteId={post.clienteId} postId={postId} arquivos={arquivos} garantirSalvo={garantirSalvo} />
        {postId && !!pastas[postId]?.videos && <PastaMac g={pastas[postId]} ligado={ligado} />}
        <span className="small muted">A edição automática destes vídeos ainda está em construção. Por enquanto, o vídeo editado entra acima, na mídia.</span></>}
    </section>
  );
}
