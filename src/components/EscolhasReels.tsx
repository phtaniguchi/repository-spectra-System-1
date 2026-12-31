// "Como você quer este vídeo?": a equipe escolhe a edição de cada Reels antes de mandar para o Editor de vídeo.
import { Fragment, useEffect, useMemo, useRef, useState } from "react";
import { Check, Clapperboard, Upload } from "lucide-react";
import { MAX_MB, passaDoLimite } from "@/lib/anexos";
import { patchDoc, saveDoc, uploadFile, useDocs } from "@/lib/db";
import { blobUrl } from "@/lib/supabase";
import { edicoesDoPost, type EntregaEdicao } from "@/lib/edicao";
import { cabe, comJeito, COR, ESTILOS, estiloDe, faltaNaEscolha, GANCHO, GRUPOS, jeitoDaEscolha, LEGENDA, limpar, mesmoJeito, modeloDe, MODELOS, nomes, trocarModelo, valor, type Escolhas, type ItemEdicao } from "@/lib/edicaoOpcoes";
import { fmtDay } from "@/lib/format";
import type { Arquivo, Cliente, Demanda, Doc, Post } from "@/lib/types";
import { ehArquivoDeVideo, enviarVideo, useEnviosVideo } from "@/lib/videos";
import { Field, Modal, errMsg, useToast } from "./ui";
import { EnviosVideo } from "./EnviosVideo";

/** Desenho de cada modelo: a pessoa, a imagem e o texto, no lugar em que aparecem. */
function Mini({ id }: { id: string }) {
  const pessoa = <span className="mv-p"><i /><u /></span>, x = (t: string, s: React.CSSProperties) => <span className="mv-x" style={s}>{t}</span>, c = (t: string, s: React.CSSProperties) => <span className="mv-c" style={s}>{t}</span>, img = (s: React.CSSProperties) => <span className="mv-i" style={s} />;
  const d: Record<string, React.ReactNode> = {
    ia: <>{pessoa}{x("legenda", { bottom: "12%" })}</>, conteudo: <>{pessoa}{x("GANCHO", { top: "8%" })}</>,
    dinamico: <><span style={{ position: "absolute", inset: 0, transform: "scale(1.35)" }}>{pessoa}</span>{x("FORTE!", { top: "8%" })}</>,
    anuncio: <>{pessoa}{x("GANCHO", { top: "6%" })}{c("Saiba mais", { bottom: "8%", left: "18%", right: "18%" })}</>, vendas: <>{pessoa}{c("1 2 3", { top: "8%", left: "10%" })}</>,
    aula: <>{pessoa}{c("1. Etapa", { top: "8%", left: "10%" })}</>,
    prova: <>{img({ inset: 0 })}<span style={{ position: "absolute", right: "5%", bottom: "5%", width: "34%", height: "44%", borderRadius: 8, overflow: "hidden", background: "#2b2540" }}><span style={{ position: "absolute", inset: 0, transform: "scale(.6)", transformOrigin: "50% 100%" }}>{pessoa}</span></span></>,
    frases: <>{pessoa}{x("NADA DISSO", { top: "6%", fontSize: 18 })}</>,
    explicacao: <>{c("causa", { left: "8%", top: "20%" })}{x("→", { top: "40%" })}{c("efeito", { right: "8%", top: "58%" })}</>, pergunta: <>{pessoa}{c("Dói muito?", { top: "7%", left: "10%", right: "10%" })}</>,
    produto: img({ inset: "14% 16%", borderRadius: 10 }), aprovado: <>{pessoa}{c("✓ aprovado", { top: "8%", left: "10%" })}</>, referencia: <>{pessoa}{c("▶ referência", { top: "8%", left: "10%" })}</>,
  };
  return <span className="mv" aria-hidden="true">{d[id] ?? pessoa}</span>;
}

/** Trechos de vídeo de verdade que demonstram os estilos. Ficam em Arquivos, nesta pasta, com o nome do estilo: mostram uma pessoa, e o código é público. */
const PASTA_EXEMPLOS = "Exemplos de Reels";
const chave = (s: string) => s.replace(/\.[^.]+$/, "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
function useExemplos() {
  const { items } = useDocs<Arquivo>("arquivos", [["pasta", PASTA_EXEMPLOS]]);
  return useMemo(() => new Map([...items].sort((a, b) => (a.em ?? "").localeCompare(b.em ?? "")).filter((a) => a.assetId && ehArquivoDeVideo({ type: a.tipo ?? "", name: a.nome } as File)).map((a) => [chave(a.nome), blobUrl(a.assetId)])), [items]);
}

/** Demonstração de cada estilo: o trecho de exemplo, sem som. Sem ele, ou se não abrir, um desenho que fica passando. */
function Demo({ id, video }: { id: string; video?: string }) {
  const [falhou, setFalhou] = useState("");
  if (video && falhou !== video) return <span className="dm dm-video" aria-hidden="true"><video src={video} muted loop playsInline autoPlay={!matchMedia("(prefers-reduced-motion: reduce)").matches} preload="auto" tabIndex={-1} onError={() => setFalhou(video)} /></span>;
  const pessoa = <span className="dm-p"><i className="dm-cab"><b /><b /><u /></i><i className="dm-corpo" /></span>;
  const cenas = <><span className="dm-cena a"><i>☀️</i></span><span className="dm-cena b"><i>🏠</i></span></>;
  return <span className={`dm dm-${id}`} aria-hidden="true">
    {id === "verde" && <span className="dm-img">{cenas}</span>}
    {id === "dividida" && <span className="dm-img">{cenas}</span>}
    <span className="dm-q">{pessoa}</span>
    {id === "camadas" && <><span className="dm-tras"><i>FOGO</i><i>LUZ</i></span><span className="dm-q dm-frente">{pessoa}</span></>}
    {id === "limpa" && <span className="dm-frase"><i>virou<br />luz</i></span>}
    {id === "explicacao" && <span className="dm-mapa"><span><i>🔥</i><i>💧</i><i>🌈</i></span></span>}
    {id === "animacoes" && <span className="dm-palco"><i>🔥</i><i>🌈</i></span>}
    {id === "destaque" && <span className="dm-forte"><i><small>tinha o</small>FOGO</i><i><small>virou</small>LUZ</i></span>}
    {id === "reais" && <span className="dm-apoio"><i>🌊</i><i>💡</i></span>}
    <span className="dm-leg"><b>TINHA O FOGO</b><b>E A ÁGUA</b><b>VIROU LUZ</b></span></span>;
}

/** Como o texto fica na tela em cada legenda e gancho. */
const Letra = ({ tipo, id }: { tipo: "legenda" | "gancho"; id: string }) => (
  <span className="mv-l" aria-hidden="true">{id === "sem" ? <s>sem texto</s> : id === "redator" ? <em>do roteiro</em>
    : tipo === "legenda" ? <span className={`ml-${id}`}>{id === "gigante" ? "LUZ" : id === "pequena" || id === "papelaria" ? <>virou luz</> : <>VIROU <i>LUZ</i></>}</span>
    : <span className={`mg-${id}`}>{id === "tarjas" ? <><b>Você sabia</b><b>disso?</b></> : id === "titulo" ? <>Você sabia<br /><i>disso?</i></> : id === "grande" ? "VOCÊ SABIA?" : id === "fala" ? <><small>você</small><b>SABIA</b></> : <>Você sabia <i>disso?</i></>}</span>}</span>);
const Novo = ({ pronta }: { pronta: boolean }) => (pronta ? null : <span className="mv-novo" title="Ainda não rodou num vídeo inteiro">novo</span>);

const Passo = ({ n, nome }: { n: number; nome: string }) => <h3 className="mv-passo"><span aria-hidden="true">{n}</span>{nome}</h3>;

export default function EscolhasReels({ post, postId, inicial, trocou, cliente, sugerido, arquivos, demandas, onClose, onPedir }: {
  post: Post; postId: string; inicial: Escolhas; /** O estilo do cliente, quando este post não tem o material que ele pede. */ trocou?: string; cliente?: Doc<Cliente>; /** O que o Redator indicou na direção. */ sugerido: { modelo?: string; estilo?: string };
  arquivos: Doc<Arquivo>[]; demandas: Demanda[]; onClose: () => void; onPedir: (e: Escolhas) => Promise<boolean>;
}) {
  const toast = useToast();
  const [e, setE] = useState<Escolhas>(inicial);
  const jeito = cliente?.edicao, [guardando, setGuardando] = useState(false);
  const [busy, setBusy] = useState<null | "pedir" | "jeito" | "imagens" | "referencia" | "musica_arquivo">(null);
  const [nomeArq, setNomeArq] = useState<Record<string, string>>({});
  const topo = useRef<HTMLDivElement>(null);
  const [enviadas, setEnviadas] = useState<string[]>([]);
  const m = modeloDe(e.modelo), est = estiloDe(e), imagens = new Set([...arquivos.filter((a) => a.postId === postId && a.assetId && /^image\//.test(a.tipo ?? "")).map((a) => a.id), ...enviadas]).size;
  // Vídeos do post: a gravação de quem fala e, no estilo Cenas reais, as cenas de apoio. A cena enviada por aqui já chega marcada.
  const videos = arquivos.filter((a) => a.postId === postId && (a.videoId || (a.assetId && /^video\//.test(a.tipo ?? "")))).map((a) => ({ id: (a.videoId || a.assetId)!, nome: a.nome }));
  const [mandadas, setMandadas] = useState<{ nome: string; antes: string[] }[]>([]), envios = useEnviosVideo(postId);
  const chegou = mandadas.map((x) => videos.find((v) => v.nome === x.nome && !x.antes.includes(v.id))?.id).filter(Boolean).join();
  useEffect(() => { if (!chegou) return; const ids = chegou.split(","); setE((x) => ({ ...x, cenas: [...new Set([...(x.cenas ?? []), ...ids])] })); setMandadas((l) => l.filter((x) => !videos.some((v) => v.nome === x.nome && !x.antes.includes(v.id)))); }, [chegou]); // eslint-disable-line react-hooks/exhaustive-deps
  const falta = est.cenas && envios.length ? "Espere os vídeos terminarem de subir." : faltaNaEscolha(e, imagens, videos.map((v) => v.id)), por = (k: string, v: unknown) => setE((x) => ({ ...x, [k]: v }));
  const aprovados = m.aprovado ? demandas.filter((d) => d.tipo === "editar_reels" && d.status === "entregue" && !(d.resultado as EntregaEdicao | null)?.amostra && !edicoesDoPost(postId, demandas).includes(d)) : [];
  const marcar = (i: ItemEdicao, id: string) => {
    if (!i.varios) return por(i.id, id);
    const v = valor(e, i) as string[]; por(i.id, v.includes(id) ? v.filter((x) => x !== id) : [...v, id]);
  };
  const mandar = async (campo: "referencia" | "musica_arquivo", f?: File) => {
    if (!f) return;
    const motivo = passaDoLimite(f); if (motivo) { toast(motivo); return; }
    setBusy(campo);
    try {
      const u = await uploadFile(f), tipo = u.tipo || (campo === "referencia" ? "video/mp4" : "audio/mpeg");
      const a = await saveDoc<Arquivo>("arquivos", { clienteId: post.clienteId, nome: u.nome, tipo, tamanho: u.tamanho, pasta: "A usar", assetId: u.id, em: new Date().toISOString() });
      por(campo, a); setNomeArq((x) => ({ ...x, [campo]: u.nome }));
    } catch (er) { toast(errMsg(er)); } finally { setBusy(null); }
  };
  const mandarImagens = async (fs: File[]) => {
    setBusy("imagens");
    try {
      for (const f of fs) {
        const motivo = passaDoLimite(f); if (motivo) { toast(motivo); continue; }
        const u = await uploadFile(f), a = await saveDoc<Arquivo>("arquivos", { clienteId: post.clienteId, postId, nome: u.nome, tipo: u.tipo, tamanho: u.tamanho, pasta: "A usar", assetId: u.id, em: new Date().toISOString() });
        setEnviadas((x) => [...x, a]);
      }
    } catch (er) { toast(errMsg(er)); } finally { setBusy(null); }
  };
  const imagensDoPost = (
    <div className="row"><label className="btn sm" style={{ cursor: "pointer" }}><Upload size={14} />{busy === "imagens" ? "Enviando…" : "Enviar imagens"}
      <input type="file" hidden multiple accept="image/*" disabled={!!busy} onChange={(ev) => { const fs = [...(ev.target.files ?? [])]; ev.target.value = ""; mandarImagens(fs); }} /></label>
      <span className="small muted">{imagens ? `${imagens} ${imagens === 1 ? "imagem" : "imagens"} neste post.` : est.imagens || m.imagens ? "Nenhuma imagem neste post ainda." : est.id === "camadas" ? "Sem imagem, aparecem palavras e desenhos atrás de você." : "Sem imagem, a IA desenha uma ilustração do que você fala."}</span></div>);
  const mandarCenas = (fs: File[]) => { for (const f of fs) { const motivo = ehArquivoDeVideo(f) ? enviarVideo(f, post.clienteId, postId) : `${f.name} não é um vídeo.`; if (motivo) toast(motivo); else setMandadas((l) => [...l, { nome: f.name, antes: videos.map((v) => v.id) }]); } };
  const cenasDoPost = (
    <div className="col" style={{ gap: 8 }}><span className="small"><b>Quais vídeos são cenas de apoio?</b> Marque os que mostram o produto, o serviço ou o lugar. O vídeo de quem fala fica sem marcar.</span>
      <div className="row" style={{ gap: 6 }} role="group" aria-label="Cenas de apoio">{videos.map((v) => { const on = !!e.cenas?.includes(v.id); return <button key={v.id} type="button" className={`chip ${on ? "on" : ""}`} aria-pressed={on} onClick={() => por("cenas", on ? e.cenas!.filter((x) => x !== v.id) : [...(e.cenas ?? []), v.id])}>{on && <Check size={13} aria-hidden="true" />}{v.nome}</button>; })}
        <label className="btn sm" style={{ cursor: "pointer" }}><Upload size={14} />Enviar cenas<input type="file" hidden multiple accept="video/*,.mov,.mp4,.m4v" onChange={(ev) => { const fs = [...(ev.target.files ?? [])]; ev.target.value = ""; mandarCenas(fs); }} /></label></div>
      <EnviosVideo envios={envios} /></div>);
  const Arq = ({ campo, rotulo, aceita }: { campo: "referencia" | "musica_arquivo"; rotulo: string; aceita: string }) => (
    <div className="row"><label className="btn sm" style={{ cursor: "pointer" }}><Upload size={14} />{busy === campo ? "Enviando…" : e[campo] ? "Trocar arquivo" : rotulo}
      <input type="file" hidden accept={aceita} disabled={!!busy} onChange={(ev) => { const f = ev.target.files?.[0]; ev.target.value = ""; mandar(campo, f); }} /></label>
      <span className="small muted">{e[campo] ? nomeArq[campo] ?? arquivos.find((a) => a.id === e[campo])?.nome ?? "Arquivo escolhido" : `Até ${campo === "referencia" ? MAX_MB : 25} MB.`}</span></div>);
  const chips = (i: ItemEdicao) => (
    <div className="row" style={{ gap: 6 }} role="group" aria-label={i.nome}>{i.opcoes.filter((o) => !i.varios || cabe(e, o.id)).map((o) => { const v = valor(e, i), on = Array.isArray(v) ? v.includes(o.id) : v === o.id; return <button key={o.id} type="button" className={`chip ${on ? "on" : ""}`} aria-pressed={on} onClick={() => marcar(i, o.id)}>{o.nome}<Novo pronta={o.pronta} /></button>; })}</div>);
  const vale = (i: ItemEdicao) => !i.estilo || i.estilo === est.id;
  const pedir = async () => { setBusy("pedir"); if (!await onPedir(limpar(e))) setBusy(null); };
  // Aberto em Limpa só por falta de material: o estilo guardado no cliente continua o mesmo.
  const doCliente = trocou && jeito && e.estilo === "limpa" ? { ...e, estilo: jeito.estilo } : e;
  const guardar = async () => {
    if (!cliente) return;
    setBusy("jeito");
    try { await patchDoc<Cliente>("clientes", cliente.id, { edicao: { ...jeitoDaEscolha(doCliente), em: new Date().toISOString() } }); setGuardando(false); toast(`Pronto. Os próximos vídeos de ${cliente.nome} já abrem assim.`); }
    catch (er) { toast(errMsg(er)); } finally { setBusy(null); }
  };
  const igual = !!jeito && mesmoJeito(doCliente, jeito);
  const oJeito = cliente && (
    <div className="mv-jeito" role="group" aria-label="Jeito do cliente">
      <div className="row" style={{ gap: 8 }}>
        <span className="grow small"><b>{jeito ? `O jeito de ${cliente.nome}` : `${cliente.nome} ainda não tem um jeito guardado`}</b><br />
          <span className="muted">{trocou && e.estilo === "limpa" ? `O estilo deste cliente é ${trocou}, mas este post ainda não tem o material que ele usa. Abri em Limpa.` : igual ? "Já está tudo marcado como este cliente costuma usar. Mude só o que quiser neste vídeo." : jeito ? "Você mudou algo só para este vídeo." : "Escolha como quer os vídeos deste cliente e guarde. Os próximos já abrem assim."}</span></span>
        {jeito && !igual && <button type="button" className="btn sm" onClick={() => setE((x) => comJeito({ modelo: x.modelo, ...Object.fromEntries(["cenas", "detalhe", "livre", "elementos", "duracao", "referencia", "aprovado", "musica", "musica_arquivo"].filter((k) => x[k] !== undefined).map((k) => [k, x[k]])) }, jeito))}>Voltar ao jeito do cliente</button>}
        {!guardando && <button type="button" className="btn sm" onClick={() => setGuardando(true)}>{jeito ? "Mudar o jeito do cliente" : "Guardar um jeito"}</button>}
      </div>
      {guardando && <>
        <Field label="O que manter sempre" hint="O Editor lê isto em todo vídeo deste cliente."><textarea className="ta" rows={2} maxLength={600} value={e.manter ?? ""} onChange={(ev) => por("manter", ev.target.value)} placeholder="Ex.: tom calmo e pausas; nome e cargo quando a pessoa se apresenta" /></Field>
        <Field label="O que não usar"><textarea className="ta" rows={2} maxLength={600} value={e.evitar ?? ""} onChange={(ev) => por("evitar", ev.target.value)} placeholder="Ex.: letra grande em maiúsculas; desenho no lugar do produto real" /></Field>
        <span className="small muted">Também guarda o que está marcado abaixo: estilo, legenda, gancho, ritmo, cores e som. Marque antes de guardar.</span>
        <div className="row"><button type="button" className="btn sm primary" disabled={!!busy} onClick={guardar}>{busy === "jeito" ? "Guardando…" : `Guardar para ${cliente.nome}`}</button><button type="button" className="btn sm" onClick={() => { setGuardando(false); setE((x) => ({ ...x, manter: jeito?.manter, evitar: jeito?.evitar })); }}>Agora não</button></div></>}
    </div>);
  const daMarca = GRUPOS.flatMap((g) => g.itens).find((i) => i.id === "visual")!;
  const corForte = valor(e, daMarca) === "marca" && (
    <div className="col" style={{ gap: 6 }}><span className="small" style={{ fontWeight: 600 }}>Cor da palavra forte</span>
      <div className="row" style={{ gap: 6 }} role="group" aria-label="Cor da palavra forte">
        <button type="button" className={`chip ${e.cor ? "" : "on"}`} aria-pressed={!e.cor} onClick={() => por("cor", undefined)}>A da marca</button>
        <button type="button" className={`chip ${e.cor === "#ffffff" ? "on" : ""}`} aria-pressed={e.cor === "#ffffff"} onClick={() => por("cor", "#ffffff")}>Branco</button>
        <label className={`chip ${e.cor && e.cor !== "#ffffff" ? "on" : ""}`} style={{ cursor: "pointer" }}>Outra cor<input type="color" aria-label="Escolher a cor da palavra forte" value={e.cor && COR.test(e.cor) ? e.cor : "#f2b23a"} onChange={(ev) => por("cor", ev.target.value)} style={{ width: 26, height: 20, border: 0, padding: 0, background: "none" }} /></label></div></div>);
  const exemplos = useExemplos();
  const resumo = GRUPOS.flatMap((g) => g.itens).filter((i) => e[i.id] !== undefined && vale(i) && !(i.varios && est.so)).map((i) => `${i.varios ? "Na tela" : i.nome}: ${nomes(e, i).join(", ").toLowerCase() || "nada"}`);

  return (
    <Modal size="mid" title="Como você quer este vídeo?" sub={post.titulo} onClose={onClose}
      footer={<><span className="small grow" role="status" style={falta ? { color: "var(--danger)" } : undefined}>{falta ?? [est.nome, `Legenda: ${nomes(e, LEGENDA)[0].toLowerCase()}`, `Gancho: ${nomes(e, GANCHO)[0].toLowerCase()}`, m.nome, ...resumo].join(" · ")}</span>
        <button type="button" className="btn" onClick={onClose}>Cancelar</button><button type="button" className="btn primary" disabled={!!busy || !!falta} onClick={pedir}><Clapperboard size={15} />{busy === "pedir" ? "Enviando…" : "Editar vídeo"}</button></>}>
      {oJeito}
      <Passo n={1} nome="Estilo" /><div ref={topo} className="mv-grade mv-estilos" role="group" aria-label="Estilo">{ESTILOS.map((x) => (
        <button key={x.id} type="button" className="mv-b" aria-pressed={est.id === x.id} onClick={() => por("estilo", x.id)}>
          <Demo id={x.id} video={exemplos.get(chave(x.nome))} /><b>{x.nome}<Novo pronta={x.pronta} /></b><span className="small muted">{x.desc}</span>{sugerido.estilo === x.id && <span className="pill violet">Sugestão do Redator</span>}</button>))}</div>
      {est.cenas && cenasDoPost}
      {(est.imagens || ["dividida", "camadas", "explicacao"].includes(est.id)) && imagensDoPost}
      {([[2, LEGENDA], [3, GANCHO]] as const).map(([n, i]) => <Fragment key={i.id}><Passo n={n} nome={n === 2 ? "Legenda" : "Gancho"} />
        {n === 3 && m.id === "pergunta" ? <span className="small muted">Neste tipo de vídeo, a abertura é o cartão com a pergunta.</span>
          : <div className="mv-grade" role="group" aria-label={i.nome}>{i.opcoes.map((o) => <button key={o.id} type="button" className="mv-b" aria-pressed={valor(e, i) === o.id} onClick={() => marcar(i, o.id)}>
            <Letra tipo={n === 2 ? "legenda" : "gancho"} id={o.id} /><b>{o.nome}<Novo pronta={o.pronta} /></b><span className="small muted">{o.desc}</span></button>)}</div>}</Fragment>)}
      <Passo n={4} nome="Tipo de vídeo" /><div className="mv-grade" role="group" aria-label="Tipo de vídeo">{MODELOS.map((x) => (
        <button key={x.id} type="button" className="mv-b" aria-pressed={e.modelo === x.id} onClick={() => setE(comJeito(trocarModelo(e, x.id), jeito))}>
          <Mini id={x.id} /><b>{x.nome}<Novo pronta={x.pronta} /></b><span className="small muted">{x.desc}</span>{sugerido.modelo === x.id && <span className="pill violet">Sugestão do Redator</span>}</button>))}</div>
      {m.imagens && !est.imagens && imagensDoPost}
      {m.aprovado ? <Field label="Qual vídeo serve de modelo?" hint={aprovados.length ? undefined : "Ainda não há outro vídeo editado aqui para este cliente."}>
          <select className="sel" value={e.aprovado ?? ""} onChange={(ev) => por("aprovado", ev.target.value)}><option value="">Escolha</option>
            {aprovados.map((d) => <option key={d.id} value={d.id}>{((d.entrada.post as { titulo?: string } | undefined)?.titulo ?? d.titulo)} ({fmtDay(d.criado_em.slice(0, 10))})</option>)}</select></Field>
        : m.referencia ? <div className="field">Vídeo de referência<Arq campo="referencia" rotulo="Enviar o vídeo" aceita="video/*" /><span className="hint">Precisa ser o arquivo do vídeo. Só o link não basta.</span></div>
        : m.pergunta && <Field label={m.pergunta}><input className="in" value={e.detalhe ?? ""} maxLength={600} onChange={(ev) => por("detalhe", ev.target.value)} /></Field>}
      <Passo n={5} nome="Mais opções" />
      <Field label="Algo mais, do seu jeito"><textarea className="ta" rows={2} maxLength={2000} value={e.livre ?? ""} onChange={(ev) => por("livre", ev.target.value)} placeholder="Ex.: quando eu falar do consultório, mostra a foto da recepção" /></Field>
      <div className="col" style={{ gap: 8 }}>{GRUPOS.map((g) => (
        <details key={g.nome} className="mv-d"><summary><b>{g.nome}</b><span className="small muted">{g.itens.filter(vale).map((i) => nomes(e, i).join(", ") || "nada").join(" · ")}</span></summary>
          {g.itens.filter(vale).map((i) => i.varios && est.so ? <div key={i.id} className="small muted">No estilo {est.nome} aparece só você, com a sua fala escrita. Marque a chamada no final, se quiser.{chips(i)}</div> : <div key={i.id} className="col" style={{ gap: 6 }}><span className="small" style={{ fontWeight: 600 }}>{i.nome}</span>
            {chips(i)}
            {i.id === "visual" && corForte}
            {i.id === "musica" && e.musica === "arquivo" && <><Arq campo="musica_arquivo" rotulo="Enviar a música" aceita="audio/*,.mp3,.m4a,.wav" /><span className="small muted">Use só música que o cliente pode usar em anúncio e nas redes.</span></>}</div>)}
        </details>))}</div>
    </Modal>
  );
}
