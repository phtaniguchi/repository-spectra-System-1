// Edição automática no material do Reels: o botão que manda as gravações para o Editor de vídeo e o que está acontecendo com elas.
import { useState } from "react";
import { AlertTriangle, Clapperboard, Loader2, Play, RotateCcw } from "lucide-react";
import { recarregar } from "@/lib/db";
import { escolhaInicial, sugestaoDoRedator, type Escolhas } from "@/lib/edicaoOpcoes";
import { faltaParaEditar, pedirEdicao, situacaoEdicao, type EntregaEdicao } from "@/lib/edicao";
import { mudarDemanda, useDemandas, useMacs } from "@/lib/especialistas";
import { plural } from "@/lib/format";
import { useClientes } from "@/lib/hooks";
import type { Arquivo, Doc, Post } from "@/lib/types";
import { blobUrl } from "@/lib/supabase";
import EscolhasReels from "./EscolhasReels";
import { errMsg, useToast } from "./ui";

export default function EdicaoReels({ post, postId, arquivos }: { post: Post; postId: string; arquivos: Doc<Arquivo>[] }) {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const [escolhendo, setEscolhendo] = useState(false);
  const { rows: demandas, loading } = useDemandas(post.clienteId);
  const { online } = useMacs();
  const { items: clientes, loading: abrindo } = useClientes();
  if (loading || abrindo) return null;
  const gravacoes = arquivos.filter((a) => a.postId === postId && (a.videoId || (a.assetId && /^video\//.test(a.tipo ?? "")))).length;
  const sit = situacaoEdicao(postId, demandas), falta = faltaParaEditar(post, gravacoes, postId, demandas);
  const fazer = async (f: () => Promise<unknown>, ok: string) => { setBusy(true); try { await f(); recarregar("demandas"); toast(ok); return true; } catch (e) { toast(errMsg(e)); return false; } finally { setBusy(false); } };
  const editar = async (escolhas: Escolhas) => {
    const ok = await fazer(() => pedirEdicao(postId, { escolhas }), escolhas.entrega === "amostra" ? "Pedido enviado. A amostra aparece aqui." : "Pedido enviado. O vídeo pronto chega em Aprovações.");
    if (ok) setEscolhendo(false);
    return ok;
  };
  const d = sit.s === "nenhuma" ? null : sit.demanda, r = d?.resultado as EntregaEdicao | null | undefined, amostra = sit.s === "pronta" && !!r?.amostra;
  const sugerido = sugestaoDoRedator(post.etapas.direcao.texto), antes = d?.entrada?.opcoes as Escolhas | undefined, cliente = clientes.find((c) => c.id === post.clienteId);
  const fotos = arquivos.filter((a) => a.postId === postId && a.assetId && /^image\//.test(a.tipo ?? "")).length;
  const abre = antes?.modelo ? { e: { ...antes, manter: cliente?.edicao?.manter ?? antes.manter, evitar: cliente?.edicao?.evitar ?? antes.evitar } } : escolhaInicial(cliente?.edicao, sugerido, gravacoes, fotos);
  const texto = sit.s === "fazendo"
    ? d!.status === "aguardando_cota" ? "A assinatura do Claude chegou ao limite. A edição volta sozinha quando ele renovar."
      : !online.length ? "Pedido guardado. A edição anda quando o Mac do Pedro estiver ligado e aberto."
      : d!.status === "em_producao" ? "O Editor de vídeo está trabalhando. Costuma levar de 5 a 15 minutos; gravação longa demora mais."
      : d!.erro ? `Não deu certo na tentativa ${d!.tentativas}. Vai tentar de novo sozinho.` : "Na fila. Começa assim que o Editor de vídeo ficar livre."
    : sit.s === "erro" ? <span style={{ color: "var(--danger)" }}><AlertTriangle size={13} aria-hidden="true" /> A edição não saiu: {d!.erro ?? "deu erro."}</span>
    : falta ?? (amostra ? "A amostra ficou pronta. Veja o começo do vídeo e diga se pode seguir assim." : sit.s === "pronta" ? `Vídeo editado${r?.seg ? `, com ${Math.round(r.seg)} segundos` : ""}. Para mudar algo, peça o ajuste em Aprovações. Se enviou gravações novas, edite de novo.`
      : `${plural(gravacoes, "gravação enviada", "gravações enviadas")}. Já enviou todas? O Editor de vídeo corta, legenda e monta o Reels.`);
  return (
    <div className="col" style={{ gap: 8 }} role="group" aria-label="Edição do vídeo">
      <span className="small" role="status">{sit.s === "fazendo" && d!.status === "em_producao" && !!online.length && <Loader2 size={13} className="spin" aria-hidden="true" />} {texto}</span>
      <div className="row" style={{ gap: 6 }}>
        {sit.s === "fazendo" && <button type="button" className="btn sm" disabled={busy} onClick={() => fazer(() => mudarDemanda(d!.id, "cancelada"), "Edição cancelada. As gravações continuam no post.")}>Cancelar edição</button>}
        {amostra && r?.video && <a className="btn sm" href={blobUrl(r.video.id)} target="_blank" rel="noreferrer"><Play size={14} />Ver a amostra</a>}
        {amostra && !falta && <button type="button" className="btn sm primary" disabled={busy} onClick={() => fazer(() => pedirEdicao(postId, { continuar: true }), "Pedido enviado. O vídeo inteiro chega em Aprovações.")}>Fazer o vídeo inteiro</button>}
        {sit.s !== "fazendo" && !falta && <button type="button" className={`btn sm ${sit.s === "pronta" ? "" : "primary"}`} disabled={busy} onClick={() => setEscolhendo(true)}>{sit.s === "nenhuma" ? <Clapperboard size={14} /> : <RotateCcw size={14} />}{sit.s === "nenhuma" ? "Editar vídeo" : sit.s === "erro" ? "Tentar de novo" : amostra ? "Mudar o estilo" : "Editar de novo"}</button>}
      </div>
      {!!r?.outras?.length && <span className="small muted">Outras aberturas, em Arquivos: {r.outras.map((o, i) => <span key={o.video.id}>{i > 0 && ", "}<a href={blobUrl(o.video.id)} target="_blank" rel="noreferrer">{o.gancho || `abertura ${i + 2}`}</a></span>)}</span>}
      {escolhendo && <EscolhasReels post={post} postId={postId} arquivos={arquivos} demandas={demandas} sugerido={sugerido} inicial={abre.e} trocou={abre.trocou} cliente={cliente} onClose={() => setEscolhendo(false)} onPedir={editar} />}
      {sit.s === "erro" && falta && <span className="small muted">{falta}</span>}
    </div>
  );
}
