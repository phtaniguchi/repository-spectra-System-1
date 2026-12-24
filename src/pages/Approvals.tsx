import { mdHtml } from "@/lib/estrategia";
import { useState, type ReactNode } from "react";
import Anexos from "@/components/Anexos";
import { Link, useSearchParams } from "react-router-dom";
import { AlertTriangle, ArrowRight, BarChart3, Brain, CalendarDays, CalendarRange, Check, ChevronDown, ChevronUp, Clapperboard, Compass, Images, Inbox, Layers, MessageCircle, NotebookPen, Palette, PenLine, Radar, RotateCcw, Send, ShieldCheck, Sparkles, Star, X, type LucideIcon } from "lucide-react";
import { blobUrl, sb } from "@/lib/supabase";
import { recarregar } from "@/lib/db";
import { useAuth } from "@/lib/auth";
import { useAgentes, useAprovacoes, useClientes, useFila } from "@/lib/hooks";
import { ROTULO_CLIENTE, useRespostas, type RespostaCliente } from "@/lib/cliente";
import { etapasAbertas, nomeAgente, type Cartao } from "@/lib/fila";
import { ACOES, applyApproval, runAgent, type AgentOutput } from "@/lib/agents";
import { ajusteParaEspecialista } from "@/lib/especialistas";
import { addDays, fmtDateTime, fmtDay, MESES_CURTOS, plural, thisMonth, today, TZ } from "@/lib/format";
import { ETAPAS_POST, type Aprovacao, type Concorrente, type Doc, type Memoria, type Post } from "@/lib/types";
import AprovarPost, { CATS } from "@/components/AprovarPost";
import { EscolherConcorrentes, EscolherPromessa } from "@/components/Concorrentes";
import { EscolherLogo } from "@/components/LogoVer";
import { capaDoPost, ICONE_ETAPA } from "@/components/PostVisual";
import { PreviaPublicacao } from "@/components/PublicarPost";
import { Avatar, Empty, Field, Seg, errMsg, useToast } from "@/components/ui";

/** Ícone e cor de cada tipo de entrega. A cor vem de `data-tom` no app.css. */
const TIPO: Record<string, [LucideIcon, string]> = {
  revisar_publicacao: [Send, "ar"], sugerir_concorrentes: [Radar, "pesquisa"], estudar_concorrentes: [Radar, "pesquisa"], gerar_analise: [Compass, "pesquisa"],
  gerar_briefing: [NotebookPen, "briefing"], buscar_datas: [CalendarRange, "datas"], gerar_calendario: [CalendarDays, "datas"], planejar_semana: [CalendarDays, "datas"],
  gerar_sistema_visual: [Palette, "marca"], criar_kit_visual: [Palette, "marca"], criar_logo: [Star, "marca"], criar_arte: [Palette, "marca"], criar_capa: [Palette, "marca"], preparar_pedido: [Clapperboard, "marca"],
  escrever_post: [PenLine, "posts"], reescrever_com_feedback: [PenLine, "posts"], responder_cliente: [MessageCircle, "posts"],
  relatorio_semanal: [BarChart3, "datas"], analisar_resultados: [BarChart3, "datas"], extrair_memoria: [Brain, "briefing"], registrar_observacao: [Brain, "briefing"],
};

function Item({ a, onDone }: { a: Aprovacao; onDone: () => void }) {
  const { me } = useAuth();
  const toast = useToast();
  const { rows: agentes } = useAgentes();
  const { ativos: clientes } = useClientes();
  const [open, setOpen] = useState(a.prioridade === "alta" || ["revisar_publicacao", "sugerir_concorrentes", "criar_logo"].includes(a.tipo) || !!(a.conteudo as AgentOutput).promessas?.length);
  const [mode, setMode] = useState<null | "ajuste" | "rejeitar">(null);
  const [fb, setFb] = useState("");
  const [vira, setVira] = useState(true);
  const [cat, setCat] = useState<Memoria["categoria"]>("regra");
  const [busy, setBusy] = useState(false);
  const ag = agentes.find((x) => x.id === a.agente_id);
  const cli = clientes.find((c) => c.id === a.cliente_id);
  const out = a.conteudo as AgentOutput;
  const pend = a.status === "pendente";
  // O que se escolhe aqui mesmo: até três concorrentes, uma das três promessas da análise ou uma das logos.
  const [concorrentes, setConcorrentes] = useState<Concorrente[]>([]);
  const [promessa, setPromessa] = useState("");
  const [logo, setLogo] = useState("");
  const falta = a.tipo === "sugerir_concorrentes" && !concorrentes.length ? "Marque os concorrentes para aprovar." : a.tipo === "criar_logo" && !logo ? "Escolha uma das logos para aprovar." : a.tipo === "gerar_analise" && out.promessas?.length && !promessa ? "Escolha uma das promessas para aprovar." : "";
  const publica = a.tipo === "revisar_publicacao";
  const [Icone, tom] = TIPO[a.tipo] ?? [Sparkles, "posts"];

  const decide = async (status: Aprovacao["status"]) => {
    if (status !== "aprovado" && !fb.trim()) { toast("Explique o motivo: é assim que o agente aprende."); return; }
    setBusy(true);
    try {
      let feito = "";
      if (status === "aprovado") feito = await applyApproval(a, false, { concorrentes, promessa: promessa || undefined, logo: logo || undefined });
      const { error } = await sb.from("aprovacoes").update({ status, feedback: fb || null, decidido_por: me?.id, decidido_em: new Date().toISOString() }).eq("id", a.id);
      if (error) throw error;
      if (a.execucao_id) await sb.from("agente_execucoes").update({ status: status === "aprovado" ? "concluida" : "cancelada" }).eq("id", a.execucao_id);
      if (status !== "aprovado" && vira && a.cliente_id) {
        await sb.from("marca_memoria").insert({ cliente_id: a.cliente_id, categoria: cat, texto: fb.trim(), fonte: "feedback" });
      }
      let doMac = false;
      if (status === "ajuste") {
        doMac = await ajusteParaEspecialista(a, fb);
        if (!doMac) runAgent(a.agente_id, a.tipo, a.cliente_id, { pedido_original: out, ajuste_pedido: fb }, "ajuste_na_fila").catch((e) => toast(errMsg(e)));
      }
      toast(status === "aprovado" ? `Aprovado. ${feito}` : status === "ajuste" ? (doMac ? "O Diretor já repassou o ajuste." : "Ajuste enviado; o agente está refazendo.") : "Rejeitado e registrado.");
      onDone();
    } catch (e) { toast(errMsg(e)); } finally { setBusy(false); recarregar("posts", "aprovacoes", "demandas"); }
  };

  return (
    <article className={`card ap-item ${a.prioridade === "alta" && pend ? "alerta" : ""}`} data-tom={tom}>
      <header className="ap-topo">
        <span className="et-ic" aria-hidden="true"><Icone size={21} />{a.status === "aprovado" && <i><Check size={11} strokeWidth={3.5} /></i>}</span>
        <div className="ap-tit">
          <p className="eb">{ACOES[a.tipo] ?? a.tipo}</p>
          <h3>{a.titulo}</h3>
          <div className="ap-meta">{cli ? <Link to={`/clientes/${cli.id}`}><Avatar name={cli.nome} color={cli.cor} photo={cli.fotoId} size={20} />{cli.nome}</Link> : <span>Geral</span>}<span>por {ag?.nome ?? nomeAgente(a.agente_id)}</span><span>{fmtDateTime(a.criado_em)}</span></div>
        </div>
        {a.prioridade === "alta" && pend && <span className="pill bad"><AlertTriangle size={12} />Alerta do revisor</span>}
        {!pend && <span className={`pill ${a.status === "aprovado" ? "ok" : a.status === "ajuste" ? "warn" : "bad"}`}>{a.status === "aprovado" ? "Aprovado" : a.status === "ajuste" ? "Ajuste pedido" : "Rejeitado"}</span>}
        <button className="btn sm ap-abrir" aria-expanded={open} onClick={() => setOpen(!open)}>{open ? <ChevronUp size={14} /> : <ChevronDown size={14} />}{open ? "Recolher" : "Ver o que o agente fez"}</button>
      </header>
      {a.resumo && <p className="ap-resumo">{a.resumo}</p>}
      {a.checagens?.length ? (
        <div className="ap-checagens"><ShieldCheck size={15} aria-hidden="true" /><span>Revisor</span>
          {a.checagens.map((c, i) => <span key={i} title={c.nota} className={`pill ${c.ok ? "ok" : "bad"}`}>{c.ok ? <Check size={11} aria-label="passou" /> : <X size={11} aria-label="não passou" />}{c.regra}</span>)}
          {a.checagens.filter((c) => !c.ok && c.nota).map((c, i) => <p key={i}><b>{c.regra}:</b> {c.nota}</p>)}
        </div>
      ) : null}

      {open && (
        <div className="ap-corpo">
          {out.resultado && (a.tipo === "gerar_analise" ? <><div className="doc ap-texto" dangerouslySetInnerHTML={{ __html: mdHtml(out.resultado) }} />
            <span className="small muted">Ao aprovar, a pesquisa completa de concorrentes, mercado e nicho entra no mesmo arquivo, no Onboarding.</span></> : <div className="md ap-texto">{out.resultado}</div>)}
          {out.oferta && <div className="quadro cor ap-quadro"><b>Oferta</b><span className="small">{out.oferta.descricao}</span>{out.oferta.trava && <span className="small"><b>O que trava a compra:</b> {out.oferta.trava}</span>}</div>}
          {out.promessas?.length ? <EscolherPromessa id={a.id} lista={out.promessas} valor={promessa} onChange={setPromessa} pendente={pend} /> : null}
          {out.concorrentes?.length ? <EscolherConcorrentes lista={out.concorrentes} valor={concorrentes} onChange={setConcorrentes} pendente={pend} /> : null}
          {out.anexos?.length ? <Anexos itens={out.anexos} /> : null}
          {a.tipo === "criar_logo" && <EscolherLogo id={a.id} lista={out.artes ?? []} valor={logo} onChange={setLogo} pendente={pend} />}
          {out.artes?.length && a.tipo !== "criar_logo" ? <div className="row" style={{ gap: 10, alignItems: "flex-start" }}>{out.artes.map((x) => (
            <a key={x.id} href={blobUrl(x.id)} target="_blank" rel="noreferrer" title="Abrir em tamanho real" style={{ display: "flex", flexDirection: "column", gap: 4, textDecoration: "none" }}>
              <img src={blobUrl(x.id)} alt={x.nome} loading="lazy" style={{ width: 180, aspectRatio: x.formato === "9:16" ? "9/16" : x.formato === "1:1" ? "1/1" : "4/5", objectFit: "cover", borderRadius: 10, border: "1px solid var(--line)", background: "#fff" }} />
              <span className="small muted">{x.nome}</span>
            </a>))}</div> : null}
          {out.materiais ? <div className="quadro ap-quadro">
            <b>Campos da análise</b>
            {(["instagram", "perfil", "campanhas", "resultados", "complementos"] as const).filter((cpo) => out.materiais?.[cpo]).map((cpo) => (
              <div key={cpo} className="small"><b>{({ instagram: "Instagram", perfil: "Situação do perfil", campanhas: "Campanhas", resultados: "Resultados", complementos: "Complementos" })[cpo]}:</b> {out.materiais?.[cpo]}</div>))}
            <span className="small muted">Ao aprovar, entram nos campos vazios da etapa de análise no Onboarding; o que a equipe já escreveu fica.</span>
          </div> : null}
          {out.kit ? <div className="quadro ap-quadro">
            <b>Kit visual proposto</b>
            {out.kit.cores?.length ? <><div className="paleta" aria-hidden="true">{out.kit.cores.map((x) => <i key={x.hex} style={{ background: x.hex, flex: x.proporcao || 10 }} />)}</div>
              <div className="ap-cores">{out.kit.cores.map((x) => <span key={x.hex}><i style={{ background: x.hex }} /><span><b>{x.nome || x.hex}</b><small>{x.hex}{x.proporcao != null ? ` · ${x.proporcao}%` : ""}</small></span></span>)}</div></> : null}
            {out.kit.fontes?.length ? <div className="small"><b>Fontes:</b> {out.kit.fontes.map((f) => `${f.familia}${f.web && f.web !== f.familia ? ` (no Google: ${f.web})` : ""}${f.uso ? ` — ${f.uso}` : ""}`).join(" · ")}</div> : null}
            {(["essencia", "personalidade", "posicionamento", "tom", "conceitoLogo", "elementos", "fotografia", "observacoes"] as const).filter((cpo) => out.kit?.[cpo]).map((cpo) => (
              <div key={cpo} className="small"><b>{({ essencia: "Essência", personalidade: "Personalidade", posicionamento: "Posicionamento", tom: "Tom de voz", conceitoLogo: "Logo", elementos: "Elementos", fotografia: "Fotografia", observacoes: "A validar" })[cpo]}:</b> {String(out.kit?.[cpo])}</div>))}
            {out.kit.usosIncorretos?.length ? <div className="small"><b>Usos incorretos:</b> {out.kit.usosIncorretos.join("; ")}</div> : null}
            {out.logo_id && <div className="small row"><b>Logo identificado:</b><img src={blobUrl(out.logo_id)} alt="Logo identificado" style={{ height: 36, background: "#fff" }} /></div>}
            {out.uso_das_referencias?.length ? <div className="small"><b>Como usou as referências (só direção):</b><ul style={{ margin: "4px 0 0" }}>{out.uso_das_referencias.map((r, i) => <li key={i}>{r.referencia}: {r.o_que_aproveitei} → {r.como_ficou_proprio}</li>)}</ul></div> : null}
            <span className="small muted">Ao aprovar, estes campos entram no kit do cliente (Visual, no Onboarding); o resto do kit fica como está.</span>
          </div> : null}
          {out.publicacao && <PreviaPublicacao p={out.publicacao} pendente={pend} />}
          {out.posts?.length ? <div className="col">{out.posts.map((p, i) => (
            <div key={i} className="quadro ap-quadro">
              <div className="row small muted">{fmtDay(p.data)} · {p.hora} · {p.canal} · {p.formato}</div><b>{p.titulo}</b>
              {p.roteiro && <div className="md small" style={{ marginTop: 6 }}><b>Roteiro:</b> {p.roteiro}</div>}
              {p.legenda && <div className="md small" style={{ marginTop: 6 }}><b>Legenda:</b> {p.legenda}</div>}
            </div>))}</div> : null}
          {out.memorias?.length ? <div className="small"><b>Regras que o agente quer aprender:</b><ul>{out.memorias.map((m, i) => <li key={i}>[{m.categoria}] {m.texto}</li>)}</ul></div> : null}
          {a.feedback && <div className="small"><b>Feedback:</b> {a.feedback}</div>}
        </div>
      )}

      {pend && !mode && (
        <footer className="ap-pe">
          <button className="btn ok" disabled={busy || !!falta} onClick={() => decide("aprovado")}><Check size={16} />{publica ? "Aprovar e publicar" : a.tipo === "sugerir_concorrentes" ? "Confirmar e estudar" : a.tipo === "criar_logo" ? "Aprovar esta logo" : "Aprovar"}</button>
          {!publica && <button className="btn" disabled={busy} onClick={() => setMode("ajuste")}><RotateCcw size={16} />Pedir ajuste e refazer</button>}
          <button className="btn danger" disabled={busy} onClick={() => setMode("rejeitar")}><X size={16} />{publica ? "Não publicar" : "Rejeitar"}</button>
          {falta && <span className="ap-falta">{falta}</span>}
        </footer>
      )}
      {pend && mode && (
        <div className="ap-pe ap-motivo">
          <Field label={mode === "ajuste" ? "O que precisa mudar e por quê?" : "Por que rejeitar?"} hint="Explicar o porquê ensina o agente para as próximas vezes.">
            <textarea className="ta" value={fb} onChange={(e) => setFb(e.target.value)} placeholder="Ex.: não prometer resultado em números; o público é dono de empresa, não gerente." />
          </Field>
          {a.cliente_id && <label className="row small"><input type="checkbox" checked={vira} onChange={(e) => setVira(e.target.checked)} />Transformar em regra do cérebro da marca
            <select className="sel" style={{ width: 160, minHeight: 34 }} value={cat} onChange={(e) => setCat(e.target.value as Memoria["categoria"])} aria-label="Categoria da regra">{CATS.map((c) => <option key={c}>{c}</option>)}</select></label>}
          <div className="row"><button className="btn" onClick={() => setMode(null)}>Cancelar</button><button className="btn primary" disabled={busy} onClick={() => decide(mode === "ajuste" ? "ajuste" : "rejeitado")}>{mode === "ajuste" ? "Enviar ajuste" : "Rejeitar"}</button></div>
        </div>
      )}
    </article>
  );
}

/** Um post esperando decisão. A janela com a arte grande e as etapas abre no clique. */
function CartaoPost({ c, r, onOpen }: { c: Cartao; r?: RespostaCliente; onOpen: () => void }) {
  const { ativos: clientes } = useClientes();
  const { rows: agentes } = useAgentes();
  const cli = clientes.find((x) => x.id === c.clienteId);
  const capa = capaDoPost(c.post), abertas = etapasAbertas(c);
  const alerta = c.entregas.some((e) => e.a.prioridade === "alta");
  const quem = [...new Set(abertas.map((k) => agentes.find((x) => x.id === c.etapas[k]?.agente_id)?.nome ?? nomeAgente(c.etapas[k]?.agente_id)))].join(" e ");
  const [ano, mes, dia] = (c.post.data ?? "").split("-");
  const passou = !!c.post.data && c.post.data < today();
  return (
    <button className={`cartao-post ${alerta ? "alerta" : ""}`} onClick={onOpen}>
      <span className="cartao-capa" style={capa ? { backgroundImage: `url(${blobUrl(capa)})` } : undefined}>
        {!capa && <span className="cartao-sem"><ICONE_ETAPA.midia size={24} aria-hidden="true" />{c.post.etapas.midia.itens.length ? "Vídeo sem capa" : "Arte ainda não chegou"}</span>}
        <span className="cartao-dia" data-passou={passou}>{dia ? <><small>{MESES_CURTOS[Number(mes) - 1]}{ano !== today().slice(0, 4) ? ` ${ano.slice(2)}` : ""}</small><b>{dia}</b>{c.post.hora && <small>{c.post.hora}</small>}</> : <small>Sem data</small>}</span>
        <span className="pill">{c.post.formato} · {c.post.canal}</span></span>
      <span className="cartao-info">
        <span className="cartao-cli"><Avatar name={cli?.nome} color={cli?.cor} photo={cli?.fotoId} size={22} /><span>{cli?.nome ?? "Cliente"}</span><span className="cartao-formato">{c.post.formato} · {c.post.canal}</span></span>
        <b className="cartao-tit">{c.post.titulo || "Sem título"}</b>
        {(alerta || passou || !c.postId || r?.status === "ajuste") && <span className="row" style={{ gap: 5 }}>{alerta && <span className="pill bad"><AlertTriangle size={12} />Alerta do revisor</span>}{passou && <span className="pill bad">A data já passou</span>}{!c.postId && <span className="pill violet">Post novo</span>}{r?.status === "ajuste" && <span className="pill bad">{ROTULO_CLIENTE.ajuste[0]}</span>}</span>}
        <span className="trilho">{ETAPAS_POST.map((e) => { const I = ICONE_ETAPA[e.k], ok = c.post.etapas[e.k].status === "Aprovado"; const s = abertas.includes(e.k) ? "agora" : ok ? "ok" : "falta";
          return <span key={e.k} data-s={s} title={`${e.n}: ${s === "agora" ? "esperando você" : ok ? "aprovado" : "ainda não chegou"}`}><i>{s === "ok" ? <Check size={14} strokeWidth={3} aria-hidden="true" /> : <I size={14} aria-hidden="true" />}</i>{e.n}<span className="sr">{s === "agora" ? ", esperando você" : ok ? ", aprovado" : ", ainda não chegou"}</span></span>; })}</span>
        <span className="cartao-pe"><span>Por {quem}</span><b>Revisar {plural(abertas.length, "etapa", "etapas")}<ArrowRight size={15} aria-hidden="true" /></b></span>
      </span>
    </button>
  );
}

/** Título de cada grupo da fila, com a mesma cor usada no resumo do topo. */
function Grupo({ id, icone: Icone, tom, titulo, n, sub, children }: { id: string; icone: LucideIcon; tom: string; titulo: string; n: number; sub: string; children: ReactNode }) {
  return <section id={id} className="ap-grupo" data-tom={tom}><header><span aria-hidden="true"><Icone size={20} /></span><div><h2>{titulo} <i>{n}</i></h2><p>{sub}</p></div></header>{children}</section>;
}

/** Datas de post a que uma entrega se refere (vazio = a entrega não é de um post). */
function datasDe(a: Aprovacao, posts: Doc<Post>[]): string[] {
  const out = a.conteudo as AgentOutput;
  const doPost = out.post_id ? posts.find((p) => p.id === out.post_id)?.data : undefined;
  if (doPost) return [doPost];
  if (out.publicacao?.quando) return [new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(new Date(out.publicacao.quando))];
  return (out.posts ?? []).map((p) => p.data).filter((d): d is string => !!d);
}

export default function Approvals() {
  const [sp, setSp] = useSearchParams();
  const [tab, setTab] = useState<"pendente" | "decididos">("pendente");
  const { cartoes, outras, total: pend, posts, demandas, loading } = useFila();
  const { rows: todas } = useAprovacoes();
  const { rows: agentes } = useAgentes();
  const { ativos: clientes } = useClientes();
  const { respostas } = useRespostas();
  const toast = useToast();
  const [cliente, agente, de, ate, aberto] = ["cliente", "agente", "de", "ate", "post"].map((k) => sp.get(k) ?? "");
  const mudar = (v: Record<string, string>) => setSp((x) => { for (const [k, y] of Object.entries(v)) if (y) x.set(k, y); else x.delete(k); return x; }, { replace: true });

  const comData = !!(de || ate);
  const naData = (d?: string) => !comData || (!!d && (!de || d >= de) && (!ate || d <= ate));
  const doFiltro = (a: Aprovacao) => (!agente || a.agente_id === agente) && (!cliente || a.cliente_id === cliente) && (!comData || datasDe(a, posts).some(naData));
  const lista = cartoes.filter((c) => (!cliente || c.clienteId === cliente) && naData(c.post.data) && (!agente || etapasAbertas(c).some((k) => c.etapas[k]?.agente_id === agente)));
  const publicacoes = outras.filter((a) => a.tipo === "revisar_publicacao" && doFiltro(a));
  const resto = outras.filter((a) => a.tipo !== "revisar_publicacao" && doFiltro(a)).sort((a, b) => (a.prioridade === "alta" ? 0 : 1) - (b.prioridade === "alta" ? 0 : 1));
  const decididos = todas.filter((a) => a.status !== "pendente" && doFiltro(a));
  const filtrando = !!(cliente || agente || comData);
  const mostrados = lista.length + publicacoes.length + resto.length;
  const hoje = today(), fimMes = `${thisMonth()}-${String(new Date(Number(hoje.slice(0, 4)), Number(hoje.slice(5, 7)), 0).getDate()).padStart(2, "0")}`;
  const atalhos = [{ n: "Qualquer data", de: "", ate: "" }, { n: "Hoje", de: hoje, ate: hoje }, { n: "Próximos 7 dias", de: hoje, ate: addDays(hoje, 6) }, { n: "Este mês", de: `${thisMonth()}-01`, ate: fimMes }];

  const pos = lista.findIndex((c) => c.chave === aberto);
  // Link vindo do post: abre mesmo que os filtros escondam o cartão.
  const cartao = lista[pos] ?? cartoes.find((c) => c.chave === aberto) ?? null;
  const ir = (passo: number) => { const alvo = lista[passo ? (pos + passo + lista.length) % lista.length : lista.findIndex((c) => c.chave !== aberto)]; mudar({ post: alvo?.chave ?? "" }); };

  const grupos: { id: string; icone: LucideIcon; tom: string; titulo: string; n: number; sub: string }[] = [
    { id: "no-ar", icone: Send, tom: "ar", titulo: "Prontos para ir ao ar", n: publicacoes.length, sub: "Já passaram pelo Revisor. Falta só o seu ok final." },
    { id: "posts", icone: Images, tom: "posts", titulo: "Posts", n: lista.length, sub: "Abra um post para decidir etapa por etapa." },
    { id: "entregas", icone: Layers, tom: "pesquisa", titulo: "Outras entregas", n: resto.length, sub: "Pesquisa, estratégia, marca e relatórios." },
  ];
  const onDone = () => { if (pend <= 1) toast("Fila zerada!"); };

  return (
    <main className="main">
      <section className="card dark ap-hero">
        <span className="cerebro-selo" aria-hidden="true"><Inbox size={30} /></span>
        <div className="ap-hero-tit"><p className="eb">O humano no circuito</p><h1 className="h1">Aprovações.</h1><p>Cada etapa que um agente termina chega aqui. Aprove, peça ajuste e siga para a próxima.</p></div>
        <div className="cerebro-total"><b>{loading ? "–" : pend}</b>esperando você</div>
        {tab === "pendente" && !loading && !!mostrados && <nav className="ap-mapa" aria-label="Ir para um grupo da fila">{grupos.map(({ id, icone: I, tom, titulo, n }) => (
          <button key={id} data-tom={tom} disabled={!n} onClick={() => document.getElementById(id)?.scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" })}><span aria-hidden="true"><I size={18} /></span><b>{n}</b>{titulo}</button>))}</nav>}
      </section>
      <section className="card ap-filtros" aria-label="Filtros">
        <div className="row">
          <Seg label="Situação" value={tab} onChange={setTab} options={[{ k: "pendente", n: `Para decidir ${pend}` }, { k: "decididos", n: "Decididos" }]} />
          <select className={`sel ${cliente ? "on" : ""}`} aria-label="Filtrar cliente" value={cliente} onChange={(e) => mudar({ cliente: e.target.value })}><option value="">Todos os clientes</option>{clientes.map((c) => { const n = cartoes.filter((x) => x.clienteId === c.id).length + outras.filter((x) => x.cliente_id === c.id).length; return <option key={c.id} value={c.id}>{c.nome}{n ? ` (${n})` : ""}</option>; })}</select>
          <select className={`sel ${agente ? "on" : ""}`} aria-label="Filtrar agente" value={agente} onChange={(e) => mudar({ agente: e.target.value })}><option value="">Todos os agentes</option>{agentes.map((a) => <option key={a.id} value={a.id}>{a.nome}</option>)}</select>
          {filtrando && <button className="btn sm ghost" onClick={() => mudar({ cliente: "", agente: "", de: "", ate: "" })}><X size={14} />Limpar filtros</button>}
        </div>
        <div className="row ap-datas"><span className="ap-rotulo"><CalendarDays size={16} aria-hidden="true" />Data do post</span>
          {atalhos.map((x) => <button key={x.n} className={`chip ${de === x.de && ate === x.ate ? "on" : ""}`} aria-pressed={de === x.de && ate === x.ate} onClick={() => mudar({ de: x.de, ate: x.ate })}>{x.n}</button>)}
          <span className={`ap-periodo ${comData ? "on" : ""}`}><label>de<input type="date" aria-label="Data do post, de" value={de} onChange={(e) => mudar({ de: e.target.value })} /></label><label>até<input type="date" aria-label="Data do post, até" value={ate} onChange={(e) => mudar({ ate: e.target.value })} /></label></span>
        </div>
      </section>

      {loading ? <div className="loading">Carregando…</div> : tab === "decididos" ? (decididos.length ? <div className="col" style={{ gap: 12 }}>{decididos.map((a) => <Item key={a.id} a={a} onDone={onDone} />)}</div> : <Empty title="Nenhuma decisão encontrada.">As decisões sobre as entregas dos agentes ficam registradas aqui.</Empty>) : <>
        {!!publicacoes.length && <Grupo {...grupos[0]}>{publicacoes.map((a) => <Item key={a.id} a={a} onDone={onDone} />)}</Grupo>}
        {!!lista.length && <Grupo {...grupos[1]}><div className="cartoes-post">{lista.map((c) => <CartaoPost key={c.chave} c={c} r={c.postId ? respostas.get(c.postId) : undefined} onOpen={() => mudar({ post: c.chave })} />)}</div></Grupo>}
        {!!resto.length && <Grupo {...grupos[2]}>{resto.map((a) => <Item key={a.id} a={a} onDone={onDone} />)}</Grupo>}
        {!mostrados && (filtrando && pend ? <Empty title="Nada com esses filtros." action={<button className="btn" onClick={() => mudar({ cliente: "", agente: "", de: "", ate: "" })}>Limpar filtros</button>}>{plural(pend, "item espera", "itens esperam")} decisão fora deles.</Empty>
          : <Empty title="Nada esperando você." action={<Link className="btn primary" to="/agentes">Pedir trabalho a um agente</Link>}>Quando um agente terminar uma etapa, ela aparece aqui.</Empty>)}
      </>}
      {aberto && !loading && <AprovarPost key={aberto} cartao={cartao} demandas={demandas} resposta={cartao?.postId ? respostas.get(cartao.postId) : undefined} posicao={pos + 1} total={lista.length} onIr={ir} onClose={() => mudar({ post: "" })} onDecidiu={onDone} />}
    </main>
  );
}
