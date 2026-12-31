// A capa do Reels dentro do "Material pronto": o que está acontecendo com ela e o que dá para fazer.
import { useState } from "react";
import { Link } from "react-router-dom";
import { AlertTriangle, Image, Inbox, Loader2, RotateCcw, Type, Upload, X } from "lucide-react";
import { recarregar, uploadFile } from "@/lib/db";
import { pedirCapa, type SituacaoCapa } from "@/lib/capa";
import { passaDoLimite } from "@/lib/anexos";
import { mudarDemanda } from "@/lib/especialistas";
import { blobUrl } from "@/lib/supabase";
import type { CapaDoReels, Doc, MidiaItem, Post } from "@/lib/types";
import { errMsg, useToast } from "./ui";

export default function CapaReels({ sit, video, salvo, capa, onCapa, onTexto }: {
  sit: SituacaoCapa; video: MidiaItem | null; /** O post como está no banco, se já tiver este mesmo vídeo. */ salvo?: Doc<Post>;
  capa?: CapaDoReels; onCapa: (c: CapaDoReels | undefined) => void; /** Abre a correção do texto; sem isto, a capa não tem texto que dê para corrigir. */ onTexto?: () => void;
}) {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const fazer = async (f: () => Promise<unknown>, ok: string) => { setBusy(true); try { await f(); recarregar("demandas"); toast(ok); } catch (e) { toast(errMsg(e)); } finally { setBusy(false); } };
  const naoSalva = !!capa && capa.id !== salvo?.etapas.midia.capa?.id;
  const s = naoSalva ? "pronta" : sit.s;
  const mostrar = naoSalva ? capa.id : "id" in sit ? sit.id : capa?.id;
  const enviar = async (f?: File) => {
    if (!f || !video) return;
    const motivo = passaDoLimite(f); if (motivo) { toast(motivo); return; }
    setBusy(true);
    try { const u = await uploadFile(f); onCapa({ id: u.id, nome: u.nome, video: video.id }); } catch (e) { toast(errMsg(e)); } finally { setBusy(false); }
  };
  const pedir = () => fazer(() => pedirCapa(salvo!), "Pedido enviado. A capa chega em Aprovações.");
  const outra = () => fazer(() => pedirCapa(salvo!, { texto: "Faça outra opção: escolha um quadro diferente do vídeo e outra frase.", anterior: [{ id: capa!.id, nome: capa!.nome }] }), "Pedido enviado. A nova capa chega em Aprovações.");
  const Enviar = <label className="btn sm" style={{ cursor: "pointer" }}><Upload size={14} />{busy ? "Um instante…" : "Enviar uma pronta"}<input type="file" hidden disabled={busy} accept="image/png,image/jpeg,image/webp" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; void enviar(f); }} /></label>;
  return (
    <section className="capa-reels" aria-label="Capa do Reels">
      <div className="capa-img">{mostrar ? <a href={blobUrl(mostrar)} target="_blank" rel="noreferrer" title="Abrir em tamanho real"><img src={blobUrl(mostrar)} alt="Capa do Reels" /></a>
        : s === "fazendo" ? <Loader2 size={22} className="spin" aria-hidden="true" /> : <Image size={22} aria-hidden="true" />}</div>
      <div className="col grow" style={{ gap: 8, minWidth: 0 }}>
        <b>Capa do Reels</b>
        <span className="small" role="status">
          {s === "sem_video" ? "É criada sozinha, a partir de uma cena do vídeo, quando o vídeo editado entra no post."
            : s === "fazendo" ? "A capa está a caminho, feita com uma cena deste vídeo. Ela chega em Aprovações junto com ele."
            : s === "esperando" ? "Pronta. Falta aprovar: o vídeo e a capa são decididos juntos."
            : s === "erro" ? <span style={{ color: "var(--danger)" }}><AlertTriangle size={13} aria-hidden="true" /> A capa não saiu: {sit.s === "erro" && sit.motivo}</span>
            : s === "pronta" ? naoSalva ? "Capa nova. Salve o post para valer." : "Vai junto com o vídeo na publicação."
            : salvo ? "Este Reels está sem capa. Sem ela, a rede escolhe uma cena do vídeo sozinha." : "Salve o post para a capa começar a ser criada."}</span>
        <div className="row" style={{ gap: 6 }}>
          {s === "fazendo" && sit.s === "fazendo" && <button type="button" className="btn sm" disabled={busy} title="Cancela o pedido da capa" onClick={() => fazer(() => mudarDemanda(sit.demanda.id, "cancelada"), "Pedido cancelado. O Reels segue sem capa nova.")}>Seguir sem capa</button>}
          {s === "esperando" && <Link className="btn sm" to={`/aprovacoes?post=${salvo?.id ?? ""}`}><Inbox size={14} />Abrir em Aprovações</Link>}
          {(s === "nenhuma" || s === "erro") && salvo && <button type="button" className="btn sm primary" disabled={busy} onClick={pedir}>{s === "erro" ? "Pedir de novo" : "Criar capa"}</button>}
          {s === "pronta" && !naoSalva && salvo && <button type="button" className="btn sm" disabled={busy} onClick={outra}><RotateCcw size={14} />Criar outra</button>}
          {s === "pronta" && !naoSalva && onTexto && <button type="button" className="btn sm" disabled={busy} onClick={onTexto}><Type size={14} />Corrigir texto</button>}
          {["nenhuma", "erro", "pronta", "fazendo"].includes(s) && Enviar}
          {s === "pronta" && <button type="button" className="btn sm" onClick={() => onCapa(undefined)}><X size={14} />Tirar</button>}
        </div>
      </div>
    </section>
  );
}
