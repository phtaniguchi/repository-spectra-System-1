// Janela de decisão de um post na aba Aprovações: uma etapa de cada vez, com a arte ao lado.
import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { Check, CheckCheck, ChevronLeft, ChevronRight, ExternalLink, MessageCircle, PartyPopper, RotateCcw, ShieldCheck, X } from "lucide-react";
import { blobUrl, sb } from "@/lib/supabase";
import { recarregar } from "@/lib/db";
import { useAuth } from "@/lib/auth";
import { useAgentes, useClientes } from "@/lib/hooks";
import type { RespostaCliente } from "@/lib/cliente";
import { ajustarEtapa, aprovarEtapas, etapasAbertas, nomeAgente, nomeEtapa, recusar, situacoes, type Cartao, type Resultado } from "@/lib/fila";
import { giveXp, RECOMPENSAS } from "@/lib/game";
import { fmtDateTime, plural } from "@/lib/format";
import { ETAPAS_POST, type Demanda, type EtapaKey, type Memoria } from "@/lib/types";
import LinkPortal from "./LinkPortal";
import { CartoesEtapa, PilulaData, Previa } from "./PostVisual";
import { Avatar, Field, Modal, Xp, errMsg, useToast } from "./ui";

export const CATS: Memoria["categoria"][] = ["regra", "tom", "recusa", "compliance", "publico", "oferta", "posicionamento", "aprendizado"];

function Conteudo({ c, k }: { c: Cartao; k: EtapaKey }) {
  const e = c.post.etapas;
  if (k === "midia") return e.midia.itens.length ? (
    <div className="row" style={{ gap: 12, alignItems: "flex-start" }}>{e.midia.itens.map((m) => (
      <a key={m.id} href={blobUrl(m.id)} target="_blank" rel="noreferrer" title="Abrir em tamanho real" className="small" style={{ width: 150, textDecoration: "none" }}>
        {/image/.test(m.tipo ?? "") ? <img src={blobUrl(m.id)} alt={m.nome || "Arte"} loading="lazy" style={{ width: 150, borderRadius: 12, border: "1px solid var(--line)", display: "block" }} /> : <span className="empty" style={{ height: 150 }}>Vídeo</span>}
        <span className="muted" style={{ overflowWrap: "anywhere" }}>{m.nome}</span></a>))}</div>) : <div className="empty">A arte ainda não ficou pronta.</div>;
  const refs = k === "tema" ? e.tema.refs?.filter(Boolean) ?? [] : [];
  return <>
    {e[k].texto.trim() ? <div className="texto-etapa">{e[k].texto}</div> : <div className="empty">Este post está sem {nomeEtapa(k).toLowerCase()}.</div>}
    {k === "direcao" && e.direcao.edicao?.trim() && <div className="texto-etapa"><b>Edição</b>{"\n"}{e.direcao.edicao}</div>}
    {!!refs.length && <div className="col small" style={{ gap: 4 }}><b>Referências</b>{refs.map((r, i) => /^https?:\/\//.test(r) ? <a key={i} href={r} target="_blank" rel="noreferrer" style={{ overflowWrap: "anywhere" }}>{r}</a> : <span key={i}>{r}</span>)}</div>}
  </>;
}

export default function AprovarPost({ cartao: recebido, demandas, posicao, total, resposta, onIr, onClose, onDecidiu }: {
  cartao: Cartao | null; demandas: Demanda[]; posicao: number; total: number; resposta?: RespostaCliente;
  onIr: (passo: number) => void; onClose: () => void; onDecidiu: () => void;
}) {
  // Depois de uma decisão, posts e entregas recarregam em momentos diferentes: segura o cartão nesse intervalo.
  const [guardado, setGuardado] = useState(recebido);
  useEffect(() => {
    if (recebido) { setGuardado(recebido); return; }
    const t = setTimeout(() => setGuardado(null), 1200);
    return () => clearTimeout(t);
  }, [recebido]);
  const cartao = recebido ?? guardado;
  const { me } = useAuth();
  const toast = useToast();
  const { ativos: clientes } = useClientes();
  const { rows: agentes } = useAgentes();
  const [etapa, setEtapa] = useState<EtapaKey>(() => (cartao ? etapasAbertas(cartao)[0] : "tema") ?? "tema");
  const [modo, setModo] = useState<null | "ajuste" | "recusar">(null);
  const [fb, setFb] = useState(""); const [vira, setVira] = useState(true); const [erro, setErro] = useState(false);
  const [cat, setCat] = useState<Memoria["categoria"]>("regra");
  const [ocupado, setBusy] = useState(false);
  const busy = ocupado || !recebido;
  const [festa, setFesta] = useState<null | { aprovado: boolean; postId: string; clienteId: string; titulo: string }>(null);
  const abertas = cartao ? etapasAbertas(cartao) : [];
  const chaveAbertas = abertas.join();
  // Etapa decidida: anda sozinho para a próxima que espera decisão.
  const ultima = useRef(chaveAbertas);
  useEffect(() => {
    if (chaveAbertas === ultima.current) return;
    ultima.current = chaveAbertas;
    if (abertas.length && !abertas.includes(etapa)) setEtapa(abertas[0]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chaveAbertas]);
  const mudarEtapa = (k: EtapaKey) => { setEtapa(k); setModo(null); };

  if (festa) return (
    <Modal size="mid" solto title="Post decidido" onClose={onClose}>
      <div className="festa"><span className="etapa-ic">{festa.aprovado ? <PartyPopper size={36} /> : <CheckCheck size={36} />}</span>
        <h2>{festa.aprovado ? "Post aprovado!" : "Tudo decidido neste post."}</h2>
        <p className="muted" style={{ margin: 0 }}>{festa.titulo}<br />{festa.aprovado ? "As cinco etapas estão aprovadas. Agora é a vez do cliente: o post já aparece no portal dele." : "As etapas que faltam voltam para cá assim que ficarem prontas."}</p>
        <div className="row" style={{ justifyContent: "center" }}>
          <Link className="btn" to={`/clientes/${festa.clienteId}/conteudo?post=${festa.postId}`}>Ver o post</Link>{festa.aprovado && <LinkPortal className="btn" clienteId={festa.clienteId} />}
          {total > 0 ? <button className="btn primary" onClick={() => onIr(0)}>Próximo da fila ({total})</button> : <button className="btn primary" onClick={onClose}>Fechar</button>}</div></div>
    </Modal>);
  if (!cartao) return (
    <Modal size="mid" title="Nada para decidir aqui." onClose={onClose} footer={<><span className="grow" /><button className="btn primary" onClick={onClose}>Voltar para a fila</button></>}>
      <p className="muted" style={{ margin: 0 }}>Este post não tem nenhuma etapa esperando aprovação agora.</p></Modal>);

  const c = cartao;
  const cli = clientes.find((x) => x.id === c.clienteId);
  const sit = situacoes(c.post, c.postId ?? c.chave, [{ ...c, postId: c.postId ?? c.chave }], demandas);
  const espera = abertas.includes(etapa);
  const origem = c.etapas[etapa] ?? null;
  const ag = origem && agentes.find((x) => x.id === origem.agente_id);
  const novaVersao = !!origem && c.postId !== null;
  const recusavel = c.proposta !== undefined || novaVersao;
  const rapido = !!origem && Date.now() - new Date(origem.criado_em).getTime() < 4 * 3600e3;

  /** XP uma vez por entrega fechada (ou por post decidido, quando a etapa veio da equipe). */
  const premiar = async (fechadas: number, sobraram: number, ensinou: boolean, pegouErro: boolean) => {
    let pts = 0;
    const dar = async (t: Parameters<typeof giveXp>[0]) => { await giveXp(t, origem?.id ?? c.chave, c.clienteId); pts += RECOMPENSAS[t].pts; };
    if (fechadas || !sobraram) await dar(rapido ? "aprovar_rapido" : "aprovar");
    if (ensinou) await dar("feedback_ensina");
    if (pegouErro) await dar("erro_pego");
    return pts || undefined;
  };
  const depois = (r: Pick<Resultado, "postId" | "postAprovado"> | null, sobraram: number) => {
    setModo(null); setFb(""); setErro(false);
    if (!sobraram) { if (r) setFesta({ aprovado: r.postAprovado, postId: r.postId, clienteId: c.clienteId, titulo: c.post.titulo || "Sem título" }); else if (total > 1) onIr(0); else onClose(); onDecidiu(); }
  };
  const aprovar = async (ks: EtapaKey[]) => {
    setBusy(true);
    try {
      const r = await aprovarEtapas(c, ks, me?.id), sobraram = abertas.length - ks.length;
      toast(ks.length === 1 ? `${nomeEtapa(ks[0])}: aprovado.` : `${plural(ks.length, "etapa aprovada", "etapas aprovadas")}.`, await premiar(r.fechadas, sobraram, false, false));
      depois(r, sobraram);
    } catch (e) { toast(errMsg(e)); } finally { setBusy(false); recarregar("posts", "aprovacoes", "demandas"); }
  };
  const devolver = async () => {
    const texto = fb.trim();
    if (!texto) { toast("Explique o motivo: é assim que o agente aprende."); return; }
    setBusy(true);
    try {
      const tudo = modo === "recusar" && c.proposta !== undefined;
      const sobraram = tudo ? 0 : abertas.length - 1;
      let r: Resultado | null = null, fechadas: number, msg: string;
      if (modo === "ajuste") {
        const x = await ajustarEtapa(c, etapa, texto, me?.id); r = x; fechadas = x.fechadas;
        msg = x.quem === "equipe" ? "Ajuste anotado. Como a mídia é um vídeo, a equipe troca o arquivo no post." : `O Diretor repassou o ajuste ao ${x.quem === "designer" ? "Designer" : "Redator"}. A nova versão volta para cá.`;
      } else { fechadas = await recusar(c, tudo ? null : etapa, texto, me?.id); msg = tudo ? "Post recusado. Ele não entra no calendário." : "Versão recusada. O post fica como estava."; }
      if (vira) await sb.from("marca_memoria").insert({ cliente_id: c.clienteId, categoria: cat, texto, fonte: "feedback" });
      toast(msg, await premiar(fechadas, sobraram, vira, erro));
      depois(r, sobraram);
    } catch (e) { toast(errMsg(e)); } finally { setBusy(false); recarregar("posts", "aprovacoes", "demandas"); }
  };

  return (
    <Modal size="post" solto title={`Aprovar: ${c.post.titulo || "post"}`} onClose={onClose}>
      <header className="post-topo">
        <Avatar name={cli?.nome} color={cli?.cor} photo={cli?.fotoId} size={40} />
        <div className="grow" style={{ flexBasis: 220 }}><span className="small muted">{cli?.nome} · {c.post.canal} · {c.post.formato}</span><h2>{c.post.titulo || "Sem título"}</h2></div>
        <PilulaData p={c.post} />
        {c.postId && <Link className="btn icon" aria-label="Abrir o post" title="Abrir o post no calendário" to={`/clientes/${c.clienteId}/conteudo?post=${c.postId}`}><ExternalLink size={17} /></Link>}
        <button className="btn icon" aria-label="Fechar janela" onClick={onClose}><X size={18} /></button>
      </header>
      {c.proposta !== undefined && <div className="faixa">Post novo proposto por um agente. Ele entra no calendário quando você decidir a primeira etapa.</div>}
      {resposta?.status === "ajuste" && resposta.nota && <div className="faixa warn"><MessageCircle size={14} aria-hidden="true" /><span>O cliente pediu: “{resposta.nota}”</span></div>}
      <div className="post-corpo">
        <Previa post={c.post} />
        <div className="col" style={{ gap: 18, minWidth: 0 }}>
          <CartoesEtapa valor={etapa} situacao={sit} onChange={mudarEtapa} />
          <div className="row"><h3 className="grow" style={{ fontSize: 20 }}>{ETAPAS_POST.find((e) => e.k === etapa)!.t}</h3>
            {espera && <span className="row small muted" style={{ gap: 6 }}>{ag ? <><Avatar name={ag.nome} color={ag.cor} size={24} square />{ag.nome} · {fmtDateTime(origem!.criado_em)}</> : origem ? <>{nomeAgente(origem.agente_id)} · {fmtDateTime(origem.criado_em)}</> : resposta?.status === "ajuste" && resposta.etapas?.includes(etapa) ? "Devolvida pelo cliente" : "Enviada pela equipe"}</span>}</div>
          {origem && novaVersao && <span className="small muted">Versão nova. O post só muda se você aprovar.</span>}
          <Conteudo c={c} k={etapa} />
          {!!origem?.checagens?.length && <div className="row" style={{ gap: 6 }}><ShieldCheck size={16} color="var(--muted)" aria-hidden="true" />
            {origem.checagens.map((x, i) => <span key={i} title={x.nota} className={`pill ${x.ok ? "ok" : "bad"}`}>{x.ok ? <Check size={11} /> : <X size={11} />}{x.regra}{!x.ok && x.nota ? `: ${x.nota}` : ""}</span>)}</div>}
          {origem?.resumo && <span className="small muted">Recado do agente: {origem.resumo}</span>}

          {espera && !modo && <div className="row">
            <button className="btn ok" disabled={busy} onClick={() => aprovar([etapa])}><Check size={16} />Aprovar {nomeEtapa(etapa).toLowerCase()}</button>
            <button className="btn" disabled={busy} onClick={() => { setModo("ajuste"); if (!fb && resposta?.status === "ajuste" && resposta.etapas?.includes(etapa)) setFb(resposta.nota ?? ""); }}><RotateCcw size={16} />Pedir ajuste</button>
            {recusavel && <button className="btn ghost danger" disabled={busy} onClick={() => setModo("recusar")}>{c.proposta !== undefined ? "Recusar o post" : "Recusar esta versão"}</button>}
          </div>}
          {espera && modo && <div className="col" style={{ border: "1px solid var(--line)", borderRadius: 16, padding: 16 }}>
            <Field label={modo === "ajuste" ? `O que precisa mudar em ${nomeEtapa(etapa)}, e por quê?` : "Por que recusar?"} hint="Explicar o porquê ensina o agente para as próximas vezes.">
              <textarea className="ta" autoFocus value={fb} onChange={(e) => setFb(e.target.value)} placeholder="Ex.: não prometer resultado em números; o público é dono de empresa, não gerente." /></Field>
            <label className="row small"><input type="checkbox" checked={vira} onChange={(e) => setVira(e.target.checked)} />Transformar em regra do cérebro da marca
              <select className="sel" style={{ width: 160, minHeight: 34 }} value={cat} onChange={(e) => setCat(e.target.value as Memoria["categoria"])} aria-label="Categoria da regra">{CATS.map((x) => <option key={x}>{x}</option>)}</select><Xp>+10</Xp></label>
            <label className="row small"><input type="checkbox" checked={erro} onChange={(e) => setErro(e.target.checked)} />Era um erro de fato ou de compliance que chegaria ao cliente <Xp>+15</Xp></label>
            <div className="row"><button className="btn" onClick={() => setModo(null)}>Cancelar</button><button className="btn primary" disabled={busy} onClick={devolver}>{modo === "ajuste" ? "Enviar ajuste" : "Recusar"}</button></div>
          </div>}
          {!espera && <span className="small muted">{sit[etapa] === "Aprovado" ? "Esta etapa já está aprovada." : sit[etapa] === "Em produção" ? "O agente está trabalhando nesta etapa. Ela aparece aqui quando ficar pronta." : sit[etapa] === "Em ajuste" ? "Esta etapa está em ajuste e volta para cá quando ficar pronta." : "Esta etapa ainda não foi enviada para aprovação."}</span>}
        </div>
      </div>
      <footer className="post-pe">
        <button className="btn ghost" disabled={total < 2} onClick={() => onIr(-1)}><ChevronLeft size={16} />Anterior</button>
        <span className="small muted">{posicao} de {total}</span>
        <button className="btn ghost" disabled={total < 2} onClick={() => onIr(1)}>Próximo<ChevronRight size={16} /></button>
        <span className="grow" />
        {abertas.length > 1 && <button className="btn ok" disabled={busy || !!modo} onClick={() => aprovar(abertas)}><CheckCheck size={16} />Aprovar as {abertas.length} etapas</button>}
      </footer>
    </Modal>
  );
}
