// Janela de decisão de um post na aba Aprovações: uma etapa de cada vez, com a arte ao lado.
import { useCallback, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { Check, CheckCheck, ChevronLeft, ChevronRight, ExternalLink, Hourglass, MessageCircle, Play, Square, PartyPopper, RotateCcw, Type, ShieldCheck, X } from "lucide-react";
import { blobUrl, sb } from "@/lib/supabase";
import { recarregar } from "@/lib/db";
import { useAuth } from "@/lib/auth";
import { useDocs } from "@/lib/db";
import { bancoDeFotos } from "@/lib/material";
import { useAgentes, useClientes } from "@/lib/hooks";
import type { RespostaCliente } from "@/lib/cliente";
import { ajustarEtapa, aprovarEtapas, etapasAbertas, mudarMovimento, temMovimento, nomeAgente, nomeEtapa, recusar, situacoes, type Cartao, type Resultado } from "@/lib/fila";
import { fmtDateTime, plural } from "@/lib/format";
import { ETAPAS_POST, type Demanda, type Arquivo, type EtapaKey, type Memoria, type MidiaItem } from "@/lib/types";
import { situacaoCapa, videoDoReels } from "@/lib/capa";
import { comGancho } from "@/lib/ganchos";
import { tipoDeModelo } from "@/lib/modelo";
import { nomeDoEstilo, temEstilo } from "@/lib/estiloCarrossel";
import type { AgentOutput } from "@/lib/agents";
import { entregaDoVideo } from "@/lib/edicao";
import { AJUSTES, textoDoAjuste } from "@/lib/edicaoOpcoes";
import { temTextoEditavel } from "@/lib/textoArte";
import CorrigirTexto from "./CorrigirTexto";
import EscolherEstilo from "./EscolherEstilo";
import EscolherFotos from "./EscolherFotos";
import EscolherGancho from "./EscolherGancho";
import { CartoesEtapa, ICONE_ETAPA, PilulaData, Previa } from "./PostVisual";
import { Avatar, Field, Modal, Seg, errMsg, useToast } from "./ui";

export const CATS: Memoria["categoria"][] = ["regra", "tom", "recusa", "compliance", "publico", "oferta", "posicionamento", "aprendizado"];

function Conteudo({ c, k }: { c: Cartao; k: EtapaKey }) {
  const e = c.post.etapas;
  if (k === "midia") return e.midia.itens.length ? (
    <div className="row" style={{ gap: 12, alignItems: "flex-start" }}>{e.midia.capa && <a href={blobUrl(e.midia.capa.id)} target="_blank" rel="noreferrer" title="Abrir em tamanho real" className="small" style={{ width: 150, textDecoration: "none" }}>
      <img src={blobUrl(e.midia.capa.id)} alt="Capa do Reels" style={{ width: 150, borderRadius: 12, border: "1px solid var(--line)", display: "block" }} /><b>Capa</b></a>}{e.midia.itens.map((m) => (
      <a key={m.id} href={blobUrl(m.video ?? m.id)} target="_blank" rel="noreferrer" title="Abrir em tamanho real" className="small" style={{ width: 150, textDecoration: "none" }}>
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
  const [alvo, setAlvo] = useState<"capa" | "video">("capa");
  const [marcas, setMarcas] = useState<string[]>([]); const [de, setDe] = useState(""); const [ate, setAte] = useState("");
  const [estilo, setEstilo] = useState(""); // carrossel refeito em outro estilo
  const [fotos, setFotos] = useState<MidiaItem[] | null>(null); // arte refeita com outras fotos
  const { items: arquivos } = useDocs<Arquivo>("arquivos", [["clienteId", cartao?.clienteId ?? ""]], !!cartao);
  const [fb, setFb] = useState(""); const [vira, setVira] = useState(true);
  const [cat, setCat] = useState<Memoria["categoria"]>("regra");
  const [escolha, setEscolha] = useState<null | { chave: string; i: number }>(null);
  const [ocupado, setBusy] = useState(false);
  const [corrigindo, setCorrigindo] = useState(false);
  const fechar = useCallback(() => { if (!corrigindo) onClose(); }, [corrigindo, onClose]); // Esc fecha só a janela de cima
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
        <p className="muted" style={{ margin: 0 }}>{festa.titulo}<br />{festa.aprovado ? "As cinco etapas estão aprovadas. Falta só publicar." : "As etapas que faltam voltam para cá assim que ficarem prontas."}</p>
        <div className="row" style={{ justifyContent: "center" }}>
          <Link className="btn" to={`/clientes/${festa.clienteId}/conteudo?post=${festa.postId}`}>{festa.aprovado ? "Abrir o post para publicar" : "Ver o post"}</Link>
          {total > 0 ? <button className="btn primary" onClick={() => onIr(0)}>Próximo da fila ({total})</button> : <button className="btn primary" onClick={onClose}>Fechar</button>}</div></div>
    </Modal>);
  if (!cartao) return (
    <Modal size="mid" title="Nada para decidir aqui." onClose={onClose} footer={<><span className="grow" /><button className="btn primary" onClick={onClose}>Voltar para a fila</button></>}>
      <p className="muted" style={{ margin: 0 }}>Este post não tem nenhuma etapa esperando aprovação agora.</p></Modal>);

  const gancho = escolha?.chave === cartao.chave ? escolha.i : undefined;
  const c: Cartao = { ...cartao, gancho };
  const cli = clientes.find((x) => x.id === c.clienteId);
  const sit = situacoes(c.post, c.postId ?? c.chave, [{ ...c, postId: c.postId ?? c.chave }], demandas);
  const espera = abertas.includes(etapa);
  const IconeEtapa = ICONE_ETAPA[etapa];
  const origem = c.etapas[etapa] ?? null;
  const ag = origem && agentes.find((x) => x.id === origem.agente_id);
  const modelo = etapa === "tema" ? undefined : (origem?.conteudo as AgentOutput | undefined)?.modelos?.find((m) => m.tipo === tipoDeModelo(c.post));
  const estiloFeito = etapa === "midia" ? (origem?.conteudo as AgentOutput | undefined)?.estilo : undefined;
  /** Carrossel feito em imagem: dá para pedir a mesma arte em outro estilo. */
  const trocaEstilo = etapa === "midia" && temEstilo(c.post) && !c.post.etapas.midia.itens.some((m) => /^video\//.test(m.tipo ?? ""));
  /** Arte feita aqui: dá para pedir a mesma com outras fotos do banco do cliente. */
  const banco = bancoDeFotos(arquivos), usadas = c.post.material?.fotos ?? [];
  const trocaFotos = etapa === "midia" && c.post.formato !== "Reels" && !!banco.length && (origem ? origem.tipo === "criar_arte" : !!c.post.material) && !c.post.etapas.midia.itens.some((m) => /^video\//.test(m.tipo ?? ""));
  const novasFotos = trocaFotos && fotos?.length && fotos.map((f) => f.id).join() !== usadas.map((f) => f.id).join() ? fotos : undefined;
  const novaVersao = !!origem && c.postId !== null;
  const recusavel = c.proposta !== undefined || novaVersao;

  const daCapa = etapa === "midia" && origem?.tipo === "criar_capa";
  const comCapa = etapa === "midia" && !!c.post.etapas.midia.capa && !!videoDoReels(c.post);
  const edicao = etapa === "midia" ? entregaDoVideo(c.post, c.postId, demandas) : null;
  /** O ajuste é do vídeo que saiu da edição automática: abre os atalhos do Editor. */
  const noEditor = !!edicao && (!comCapa || alvo === "video");
  const capaVindo = etapa === "midia" && !!c.postId && situacaoCapa(c.post, c.postId, [c], demandas).s === "fazendo";

  /** Texto errado na arte do Designer: a equipe escreve o certo, e o resto fica igual. */
  const textoAberto = etapa === "midia" && !!c.postId && (comCapa ? temTextoEditavel(c.post.etapas.midia.capa!) : c.post.etapas.midia.itens.some(temTextoEditavel));
  /** Carrossel feito aqui: dá para ligar ou tirar o movimento sem refazer a arte. */
  const comMovimento = temMovimento(c.post), entregue = etapa === "midia" ? (origem?.conteudo as AgentOutput | undefined)?.movimento : undefined;
  const mudaMovimento = trocaEstilo && !!c.postId && c.post.etapas.midia.itens.length > 1 && c.post.etapas.midia.itens.every(temTextoEditavel);
  const correcao = etapa === "midia" ? (origem?.conteudo as AgentOutput | undefined)?.correcao : undefined;

  const depois = (r: Pick<Resultado, "postId" | "postAprovado"> | null, sobraram: number) => {
    setModo(null); setFb(""); setEstilo(""); setFotos(null); setMarcas([]); setDe(""); setAte("");
    if (!sobraram) { if (r) setFesta({ aprovado: r.postAprovado, postId: r.postId, clienteId: c.clienteId, titulo: c.post.titulo || "Sem título" }); else if (total > 1) onIr(0); else onClose(); onDecidiu(); }
  };
  const aprovar = async (ks: EtapaKey[]) => {
    setBusy(true);
    try {
      const r = await aprovarEtapas(c, ks, me?.id), sobraram = abertas.length - ks.length;
      toast(ks.length === 1 ? `${nomeEtapa(ks[0])}: aprovado.` : `${plural(ks.length, "etapa aprovada", "etapas aprovadas")}.`);
      depois(r, sobraram);
    } catch (e) { toast(errMsg(e)); } finally { setBusy(false); recarregar("posts", "aprovacoes", "demandas"); }
  };
  const mexer = async () => {
    setBusy(true);
    try {
      await mudarMovimento({ postId: c.postId!, post: c.post, cartao: c, movimento: !comMovimento }, me?.id);
      toast(comMovimento ? "Pedido enviado. O carrossel volta para cá parado." : "Pedido enviado. O carrossel volta para cá com movimento e som.");
      depois(null, abertas.length - 1);
    } catch (e) { toast(errMsg(e)); } finally { setBusy(false); recarregar("posts", "aprovacoes", "demandas"); }
  };
  const devolver = async () => {
    const texto = modo === "ajuste" && noEditor ? textoDoAjuste(marcas, de, ate, fb) : fb.trim() || (modo !== "ajuste" ? "" : [trocaEstilo && estilo ? `Refazer no estilo ${nomeDoEstilo(estilo)}, com os mesmos textos.` : "", novasFotos ? "Refazer com as fotos que a equipe escolheu agora, com os mesmos textos." : ""].filter(Boolean).join(" "));
    if (!texto) { toast("Explique o motivo: é assim que o agente aprende."); return; }
    setBusy(true);
    try {
      const tudo = modo === "recusar" && c.proposta !== undefined;
      const sobraram = tudo ? 0 : abertas.length - 1;
      let r: Resultado | null = null, msg: string;
      if (modo === "ajuste") {
        const x = await ajustarEtapa(c, etapa, texto, me?.id, alvo, trocaEstilo && estilo ? estilo : undefined, novasFotos); r = x;
        msg = x.quem === "editor" ? "Ajuste enviado ao Editor de vídeo. A nova versão volta para cá, e a capa é refeita com ela." : x.quem === "equipe" ? comCapa ? "Ajuste anotado. A equipe troca o vídeo no post, e a capa é refeita com o vídeo novo." : "Ajuste anotado. Como a mídia é um vídeo, a equipe troca o arquivo no post." : `O Diretor repassou o ajuste ao ${x.quem === "designer" ? "Designer" : "Redator"}. A nova versão volta para cá.`;
      } else { await recusar(c, tudo ? null : etapa, texto, me?.id); msg = tudo ? "Post recusado. Ele não entra no calendário." : "Versão recusada. O post fica como estava."; }
      if (vira && fb.trim()) await sb.from("marca_memoria").insert({ cliente_id: c.clienteId, categoria: cat, texto: fb.trim(), fonte: "feedback" });
      toast(msg);
      depois(r, sobraram);
    } catch (e) { toast(errMsg(e)); } finally { setBusy(false); recarregar("posts", "aprovacoes", "demandas"); }
  };

  return (<>
    <Modal size="post" solto title={`Aprovar: ${c.post.titulo || "post"}`} onClose={fechar}>
      <header className="post-topo">
        <Avatar name={cli?.nome} color={cli?.cor} photo={cli?.fotoId} size={40} />
        <div className="grow" style={{ flexBasis: 220 }}><span className="small muted">{cli?.nome} · {c.post.canal} · {c.post.formato}</span><h2>{c.post.titulo || "Sem título"}</h2></div>
        <PilulaData p={c.post} />
        {c.postId && <Link className="btn icon" aria-label="Abrir o post" title="Abrir o post no calendário" to={`/clientes/${c.clienteId}/conteudo?post=${c.postId}`}><ExternalLink size={17} /></Link>}
        <button className="btn icon" aria-label="Fechar janela" onClick={onClose}><X size={18} /></button>
      </header>
      {c.proposta !== undefined && <div className="faixa">Post novo proposto por um agente. Ele entra no calendário quando você decidir a primeira etapa.{c.post.etapas.roteiro.status === "Rascunho" && " Com o tema aprovado, o Redator escreve o roteiro e a legenda."}</div>}
      {resposta?.status === "ajuste" && resposta.nota && <div className="faixa warn"><MessageCircle size={14} aria-hidden="true" /><span>O cliente pediu: “{resposta.nota}”</span></div>}
      <div className="post-corpo">
        <Previa post={c.post} />
        <div className="col" style={{ gap: 18, minWidth: 0 }}>
          <CartoesEtapa valor={etapa} situacao={sit} onChange={mudarEtapa} />
          <section className="decisao" data-s={sit[etapa]}>
          <header><span aria-hidden="true"><IconeEtapa size={20} /></span><div className="grow"><p className="eb">{nomeEtapa(etapa)}</p><h3>{ETAPAS_POST.find((e) => e.k === etapa)!.t}</h3></div>
            {espera && <span className="row small muted" style={{ gap: 6 }}>{ag ? <><Avatar name={ag.nome} color={ag.cor} size={24} square />{ag.nome} · {fmtDateTime(origem!.criado_em)}</> : origem ? <>{nomeAgente(origem.agente_id)} · {fmtDateTime(origem.criado_em)}</> : resposta?.status === "ajuste" && resposta.etapas?.includes(etapa) ? "Devolvida pelo cliente" : edicao ? "Editor de vídeo" : "Enviada pela equipe"}</span>}</header>
          <div className="decisao-corpo">
          {origem && novaVersao && <span className="small muted">{daCapa ? "A capa deste vídeo ficou pronta. Ao aprovar, o vídeo e a capa ficam aprovados juntos." : "Versão nova. O post só muda se você aprovar."}</span>}
          {capaVindo && <div className="faixa warn"><Hourglass size={14} aria-hidden="true" /><span>A capa deste Reels ainda está sendo feita. Se esperar, você aprova o vídeo e a capa de uma vez.</span></div>}
          {etapa === "roteiro" && <EscolherGancho post={comGancho(c.post, gancho)} onEscolher={espera && !busy ? (i) => setEscolha({ chave: c.chave, i }) : undefined} />}
          <Conteudo c={etapa === "roteiro" ? { ...c, post: comGancho(c.post, gancho) } : c} k={etapa} />
          {!!origem?.checagens?.length && <div className="row" style={{ gap: 6 }}><ShieldCheck size={16} color="var(--muted)" aria-hidden="true" />
            {origem.checagens.map((x, i) => <span key={i} title={x.nota} className={`pill ${x.ok ? "ok" : "bad"}`}>{x.ok ? <Check size={11} /> : <X size={11} />}{x.regra}{!x.ok && x.nota ? `: ${x.nota}` : ""}</span>)}</div>}
          {edicao && <>
            {edicao.resumo && <span className="small muted">Recado do Editor de vídeo: {edicao.resumo}</span>}
            {edicao.fora && <span className="small muted">O que ficou de fora: {edicao.fora}</span>}
            {!!edicao.avisos?.length && <ul className="small" style={{ margin: 0, paddingLeft: 18 }}>{edicao.avisos.map((x, i) => <li key={i}>{x}</li>)}</ul>}
            {!!edicao.checagens?.length && <div className="row" style={{ gap: 6 }}><ShieldCheck size={16} color="var(--muted)" aria-hidden="true" />
              {edicao.checagens.map((x, i) => <span key={i} title={x.nota} className={`pill ${x.ok ? "ok" : "bad"}`}>{x.ok ? <Check size={11} /> : <X size={11} />}{x.regra}{!x.ok && x.nota ? `: ${x.nota}` : ""}</span>)}</div>}</>}
          {!!correcao?.trocas.length && <div className="col" style={{ gap: 6 }}><b className="small">Só o texto mudou</b><ul className="ct-trocas">{correcao.trocas.map((t, i) => <li key={i}><s>{t.de.replace(/\n/g, " / ")}</s> → {t.para ? <b>{t.para.replace(/\n/g, " / ")}</b> : "saiu da arte"}</li>)}</ul></div>}
          {etapa === "midia" && c.post.material?.agente && !!usadas.length && <span className="small muted">Fotos escolhidas no banco do cliente: {c.post.material.agente} Para trocar, use Pedir ajuste.</span>}
          {estiloFeito && <span className="small muted">Estilo do carrossel: {estiloFeito.nome}.</span>}
          {comMovimento && etapa === "midia" && <span className="small muted">Com movimento e som: toque na prévia para ver e ouvir. No Facebook, sai a versão parada.</span>}
          {!!entregue?.paradas && <div className="faixa warn"><span>O movimento não deu certo em {plural(entregue.paradas, "tela, que ficou parada", "telas, que ficaram paradas")}.</span></div>}
          {modelo && <span className="small muted">Feito com base no modelo “{modelo.titulo}”.</span>}
          {origem?.resumo && (!correcao || origem.resumo.startsWith("⚠")) && <span className="small muted">Recado do agente: {origem.resumo}</span>}

          </div>
          {espera && !modo && <footer className="ap-pe">
            <button className="btn ok" disabled={busy} onClick={() => aprovar([etapa])}><Check size={16} />Aprovar {nomeEtapa(etapa).toLowerCase()}</button>
            <button className="btn" disabled={busy} onClick={() => { setModo("ajuste"); if (!fb && resposta?.status === "ajuste" && resposta.etapas?.includes(etapa)) setFb(resposta.nota ?? ""); }}><RotateCcw size={16} />Pedir ajuste</button>
            {textoAberto && <button className="btn" disabled={busy} title="Troca só o texto da arte, sem refazer o resto" onClick={() => setCorrigindo(true)}><Type size={16} />Corrigir texto</button>}
            {mudaMovimento && <button className="btn" disabled={busy} title={comMovimento ? "Volta a ser só imagem, sem refazer a arte" : "Cada tela vira um vídeo curto com som, sem refazer a arte"} onClick={mexer}>{comMovimento ? <><Square size={16} />Deixar parado</> : <><Play size={16} />Pôr movimento</>}</button>}
            {recusavel && <button className="btn ghost danger" disabled={busy} onClick={() => setModo("recusar")}>{c.proposta !== undefined ? "Recusar o post" : daCapa ? "Recusar a capa" : "Recusar esta versão"}</button>}
          </footer>}
          {espera && modo && <div className="ap-pe ap-motivo">
            {modo === "ajuste" && comCapa && <div className="field">O que precisa mudar?<Seg label="O que precisa mudar" value={alvo} onChange={setAlvo} options={[{ k: "capa", n: "A capa" }, { k: "video", n: "O vídeo" }]} /></div>}
            {modo === "ajuste" && noEditor && <>
              <div className="row" style={{ gap: 6 }} role="group" aria-label="Ajustes no vídeo">{AJUSTES.map((x) => <button key={x} type="button" className={`chip ${marcas.includes(x) ? "on" : ""}`} aria-pressed={marcas.includes(x)} onClick={() => setMarcas((m) => (m.includes(x) ? m.filter((y) => y !== x) : [...m, x]))}>{x}</button>)}</div>
              <div className="row"><Field label="Do segundo" style={{ width: 120 }}><input className="in" value={de} maxLength={8} onChange={(e) => setDe(e.target.value)} placeholder="0:12" /></Field><Field label="até" style={{ width: 120 }}><input className="in" value={ate} maxLength={8} onChange={(e) => setAte(e.target.value)} placeholder="0:15" /></Field></div></>}
            {modo === "ajuste" && trocaEstilo && <details className="mv-d"><summary><b>Trocar o estilo</b><span className="small muted">{estilo ? nomeDoEstilo(estilo) : "opcional"}</span></summary><EscolherEstilo valor={estilo} onEscolher={setEstilo} atual={estiloFeito?.id} semTroca /></details>}
            {modo === "ajuste" && trocaFotos && <details className="mv-d"><summary><b>Trocar as fotos</b><span className="small muted">{novasFotos ? plural(novasFotos.length, "foto escolhida", "fotos escolhidas") : "opcional"}</span></summary><EscolherFotos banco={banco} valor={fotos ?? usadas} onMudar={setFotos} /></details>}
            <Field label={modo === "ajuste" ? `O que precisa mudar em ${nomeEtapa(etapa)}, e por quê?` : "Por que recusar?"} hint="Explicar o porquê ensina o agente para as próximas vezes.">
              <textarea className="ta" autoFocus value={fb} onChange={(e) => setFb(e.target.value)} placeholder={modo === "ajuste" && noEditor ? "Ex.: põe a legenda mais para cima" : "Ex.: não prometer resultado em números; o público é dono de empresa, não gerente."} /></Field>
            <label className="row small"><input type="checkbox" checked={vira} onChange={(e) => setVira(e.target.checked)} />Transformar em regra do cérebro da marca
              <select className="sel" style={{ width: 160, minHeight: 34 }} value={cat} onChange={(e) => setCat(e.target.value as Memoria["categoria"])} aria-label="Categoria da regra">{CATS.map((x) => <option key={x}>{x}</option>)}</select></label>
            <div className="row"><button className="btn" onClick={() => setModo(null)}>Cancelar</button><button className="btn primary" disabled={busy} onClick={devolver}>{modo === "ajuste" ? "Enviar ajuste" : "Recusar"}</button></div>
          </div>}
          {!espera && <footer className="ap-pe"><span className="small muted">{sit[etapa] === "Aprovado" ? "Esta etapa já está aprovada." : sit[etapa] === "Em produção" ? "O agente está trabalhando nesta etapa. Ela aparece aqui quando ficar pronta." : sit[etapa] === "Em ajuste" ? "Esta etapa está em ajuste e volta para cá quando ficar pronta." : "Esta etapa ainda não foi enviada para aprovação."}</span></footer>}
          </section>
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
    {corrigindo && c.postId && <CorrigirTexto post={c.post} postId={c.postId} cartao={c} capa={comCapa} onClose={() => setCorrigindo(false)} onEnviado={() => { setCorrigindo(false); depois(null, abertas.length - 1); }} />}
  </>
  );
}
