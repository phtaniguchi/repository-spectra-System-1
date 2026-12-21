import { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { AlertTriangle, Check, ChevronDown, ChevronUp, RotateCcw, ShieldCheck, X } from "lucide-react";
import { blobUrl, sb } from "@/lib/supabase";
import { recarregar } from "@/lib/db";
import { useAuth } from "@/lib/auth";
import { useAgentes, useAprovacoes, useClientes, useFila, useXp } from "@/lib/hooks";
import { ROTULO_CLIENTE, situacaoCliente, useRespostas, type RespostaCliente } from "@/lib/cliente";
import { etapasAbertas, nomeAgente, type Cartao } from "@/lib/fila";
import { ACOES, applyApproval, runAgent, type AgentOutput } from "@/lib/agents";
import { giveXp, RECOMPENSAS } from "@/lib/game";
import { ajusteParaEspecialista } from "@/lib/especialistas";
import { addDays, fmtDateTime, fmtDay, plural, thisMonth, today, TZ } from "@/lib/format";
import { ETAPAS_POST, type Aprovacao, type Doc, type Memoria, type Post } from "@/lib/types";
import LinkPortal from "@/components/LinkPortal";
import AprovarPost, { CATS } from "@/components/AprovarPost";
import { capaDoPost, PilulaData } from "@/components/PostVisual";
import { PreviaPublicacao } from "@/components/PublicarPost";
import { Avatar, Empty, Field, Seg, Xp, errMsg, useToast } from "@/components/ui";

function Item({ a, onDone }: { a: Aprovacao; onDone: () => void }) {
  const { me } = useAuth();
  const toast = useToast();
  const { rows: agentes } = useAgentes();
  const { ativos: clientes } = useClientes();
  const [open, setOpen] = useState(a.prioridade === "alta" || a.tipo === "revisar_publicacao");
  const [mode, setMode] = useState<null | "ajuste" | "rejeitar">(null);
  const [fb, setFb] = useState("");
  const [vira, setVira] = useState(true);
  const [cat, setCat] = useState<Memoria["categoria"]>("regra");
  const [erro, setErro] = useState(false);
  const [busy, setBusy] = useState(false);
  const ag = agentes.find((x) => x.id === a.agente_id);
  const cli = clientes.find((c) => c.id === a.cliente_id);
  const out = a.conteudo as AgentOutput;
  const rapido = Date.now() - new Date(a.criado_em).getTime() < 4 * 3600e3;
  const pend = a.status === "pendente";
  const publica = a.tipo === "revisar_publicacao";

  const decide = async (status: Aprovacao["status"]) => {
    if (status !== "aprovado" && !fb.trim()) { toast("Explique o motivo: é assim que o agente aprende."); return; }
    setBusy(true);
    try {
      let feito = "";
      if (status === "aprovado") feito = await applyApproval(a);
      const { error } = await sb.from("aprovacoes").update({ status, feedback: fb || null, decidido_por: me?.id, decidido_em: new Date().toISOString() }).eq("id", a.id);
      if (error) throw error;
      if (a.execucao_id) await sb.from("agente_execucoes").update({ status: status === "aprovado" ? "concluida" : "cancelada" }).eq("id", a.execucao_id);
      await giveXp(rapido ? "aprovar_rapido" : "aprovar", a.id, a.cliente_id);
      let pts = RECOMPENSAS[rapido ? "aprovar_rapido" : "aprovar"].pts;
      if (status !== "aprovado" && vira && a.cliente_id) {
        await sb.from("marca_memoria").insert({ cliente_id: a.cliente_id, categoria: cat, texto: fb.trim(), fonte: "feedback" });
        await giveXp("feedback_ensina", a.id, a.cliente_id); pts += RECOMPENSAS.feedback_ensina.pts;
      }
      if (status !== "aprovado" && erro) { await giveXp("erro_pego", a.id, a.cliente_id); pts += RECOMPENSAS.erro_pego.pts; }
      let doMac = false;
      if (status === "ajuste") {
        doMac = await ajusteParaEspecialista(a, fb);
        if (!doMac) runAgent(a.agente_id, a.tipo, a.cliente_id, { pedido_original: out, ajuste_pedido: fb }, "ajuste_na_fila").catch((e) => toast(errMsg(e)));
      }
      toast(status === "aprovado" ? `Aprovado. ${feito}` : status === "ajuste" ? (doMac ? "Ajuste enviado ao especialista do Mac." : "Ajuste enviado; o agente está refazendo.") : "Rejeitado e registrado.", pts);
      onDone();
    } catch (e) { toast(errMsg(e)); } finally { setBusy(false); recarregar("posts", "aprovacoes", "demandas"); }
  };

  return (
    <article className="card" style={{ borderColor: a.prioridade === "alta" && pend ? "#f1c9c4" : undefined }}>
      <div className="row nowrap" style={{ alignItems: "flex-start" }}>
        <Avatar name={ag?.nome} color={ag?.cor} size={40} square />
        <div className="grow">
          <div className="row small muted" style={{ gap: 6 }}><b style={{ color: "var(--text)" }}>{ag?.nome ?? a.agente_id}</b>· {ACOES[a.tipo] ?? a.tipo} · {cli ? <Link to={`/clientes/${cli.id}`}>{cli.nome}</Link> : "Geral"} · {fmtDateTime(a.criado_em)}</div>
          <h3 style={{ fontSize: 18, margin: "4px 0" }}>{a.titulo}</h3>
          {a.resumo && <p className="muted" style={{ margin: 0 }}>{a.resumo}</p>}
        </div>
        {a.prioridade === "alta" && pend && <span className="pill bad"><AlertTriangle size={12} />Alerta do revisor</span>}
        {!pend && <span className={`pill ${a.status === "aprovado" ? "ok" : a.status === "ajuste" ? "warn" : "bad"}`}>{a.status === "aprovado" ? "Aprovado" : a.status === "ajuste" ? "Ajuste pedido" : "Rejeitado"}</span>}
      </div>

      {a.checagens?.length ? (
        <div className="row" style={{ gap: 6 }}>
          <ShieldCheck size={16} color="var(--muted)" aria-hidden="true" />
          {a.checagens.map((c, i) => <span key={i} title={c.nota} className={`pill ${c.ok ? "ok" : "bad"}`}>{c.ok ? <Check size={11} /> : <X size={11} />}{c.regra}</span>)}
        </div>
      ) : null}

      <button className="btn sm ghost" style={{ alignSelf: "flex-start" }} aria-expanded={open} onClick={() => setOpen(!open)}>{open ? <ChevronUp size={14} /> : <ChevronDown size={14} />}{open ? "Recolher" : "Ver o que o agente fez"}</button>
      {open && (
        <div className="col" style={{ background: "var(--soft)", borderRadius: 14, padding: 14 }}>
          {out.resultado && <div className="md">{out.resultado}</div>}
          {out.artes?.length ? <div className="row" style={{ gap: 10, alignItems: "flex-start" }}>{out.artes.map((x) => (
            <a key={x.id} href={blobUrl(x.id)} target="_blank" rel="noreferrer" title="Abrir em tamanho real" style={{ display: "flex", flexDirection: "column", gap: 4, textDecoration: "none" }}>
              <img src={blobUrl(x.id)} alt={x.nome} loading="lazy" style={{ width: 180, aspectRatio: x.formato === "9:16" ? "9/16" : x.formato === "1:1" ? "1/1" : "4/5", objectFit: "cover", borderRadius: 10, border: "1px solid var(--line)", background: "#fff" }} />
              <span className="small muted">{x.nome}</span>
            </a>))}</div> : null}
          {out.materiais ? <div className="col" style={{ background: "#fff", border: "1px solid var(--line)", borderRadius: 12, padding: 12, gap: 6 }}>
            <b>Campos da análise</b>
            {(["instagram", "perfil", "campanhas", "resultados", "complementos"] as const).filter((cpo) => out.materiais?.[cpo]).map((cpo) => (
              <div key={cpo} className="small"><b>{({ instagram: "Instagram", perfil: "Situação do perfil", campanhas: "Campanhas", resultados: "Resultados", complementos: "Complementos" })[cpo]}:</b> {out.materiais?.[cpo]}</div>))}
            <span className="small muted">Ao aprovar, entram nos campos vazios da etapa de análise no Onboarding; o que a equipe já escreveu fica.</span>
          </div> : null}
          {out.kit ? <div className="col" style={{ background: "#fff", border: "1px solid var(--line)", borderRadius: 12, padding: 12, gap: 8 }}>
            <b>Kit visual proposto</b>
            {out.kit.cores?.length ? <div className="row" style={{ gap: 8 }}>{out.kit.cores.map((x) => (
              <div key={x.hex} className="col" style={{ gap: 2, alignItems: "center" }}><span style={{ width: 44, height: 44, borderRadius: 8, background: x.hex, border: "1px solid var(--line)" }} />
                <span className="small">{x.hex}</span><span className="small muted">{x.nome}{x.proporcao != null ? ` · ${x.proporcao}%` : ""}</span></div>))}</div> : null}
            {out.kit.fontes?.length ? <div className="small"><b>Fontes:</b> {out.kit.fontes.map((f) => `${f.familia}${f.web && f.web !== f.familia ? ` (no Google: ${f.web})` : ""}${f.uso ? ` — ${f.uso}` : ""}`).join(" · ")}</div> : null}
            {(["essencia", "personalidade", "posicionamento", "tom", "conceitoLogo", "elementos", "fotografia", "observacoes"] as const).filter((cpo) => out.kit?.[cpo]).map((cpo) => (
              <div key={cpo} className="small"><b>{({ essencia: "Essência", personalidade: "Personalidade", posicionamento: "Posicionamento", tom: "Tom de voz", conceitoLogo: "Logo", elementos: "Elementos", fotografia: "Fotografia", observacoes: "A validar" })[cpo]}:</b> {String(out.kit?.[cpo])}</div>))}
            {out.kit.usosIncorretos?.length ? <div className="small"><b>Usos incorretos:</b> {out.kit.usosIncorretos.join("; ")}</div> : null}
            {out.logo_id && <div className="small row"><b>Logo identificado:</b><img src={blobUrl(out.logo_id)} alt="Logo identificado" style={{ height: 36, background: "#fff" }} /></div>}
            {out.uso_das_referencias?.length ? <div className="small"><b>Como usou as referências (só direção):</b><ul style={{ margin: "4px 0 0" }}>{out.uso_das_referencias.map((r, i) => <li key={i}>{r.referencia}: {r.o_que_aproveitei} → {r.como_ficou_proprio}</li>)}</ul></div> : null}
            <span className="small muted">Ao aprovar, estes campos entram no kit do cliente (aba Visual); o resto do kit fica como está.</span>
          </div> : null}
          {out.publicacao && <PreviaPublicacao p={out.publicacao} pendente={pend} />}
          {out.posts?.length ? <div className="col">{out.posts.map((p, i) => (
            <div key={i} style={{ background: "#fff", border: "1px solid var(--line)", borderRadius: 12, padding: 12 }}>
              <div className="row small muted">{fmtDay(p.data)} · {p.hora} · {p.canal} · {p.formato}</div><b>{p.titulo}</b>
              {p.roteiro && <div className="md small" style={{ marginTop: 6 }}><b>Roteiro:</b> {p.roteiro}</div>}
              {p.legenda && <div className="md small" style={{ marginTop: 6 }}><b>Legenda:</b> {p.legenda}</div>}
            </div>))}</div> : null}
          {out.memorias?.length ? <div className="small"><b>Regras que o agente quer aprender:</b><ul>{out.memorias.map((m, i) => <li key={i}>[{m.categoria}] {m.texto}</li>)}</ul></div> : null}
          {a.feedback && <div className="small"><b>Feedback:</b> {a.feedback}</div>}
        </div>
      )}

      {pend && !mode && (
        <div className="row">
          <button className="btn ok" disabled={busy} onClick={() => decide("aprovado")}><Check size={16} />{publica ? "Aprovar e publicar" : "Aprovar"} <Xp>+{rapido ? 10 : 5}</Xp></button>
          {!publica && <button className="btn" disabled={busy} onClick={() => setMode("ajuste")}><RotateCcw size={16} />Pedir ajuste e refazer</button>}
          <button className="btn danger" disabled={busy} onClick={() => setMode("rejeitar")}><X size={16} />{publica ? "Não publicar" : "Rejeitar"}</button>
          {rapido && <span className="small muted">Decidir em até 4h vale bônus.</span>}
        </div>
      )}
      {pend && mode && (
        <div className="col" style={{ border: "1px solid var(--line)", borderRadius: 14, padding: 14 }}>
          <Field label={mode === "ajuste" ? "O que precisa mudar e por quê?" : "Por que rejeitar?"} hint="Explicar o porquê ensina o agente para as próximas vezes.">
            <textarea className="ta" value={fb} onChange={(e) => setFb(e.target.value)} placeholder="Ex.: não prometer resultado em números; o público é dono de empresa, não gerente." />
          </Field>
          {a.cliente_id && <label className="row small"><input type="checkbox" checked={vira} onChange={(e) => setVira(e.target.checked)} />Transformar em regra do cérebro da marca
            <select className="sel" style={{ width: 160, minHeight: 34 }} value={cat} onChange={(e) => setCat(e.target.value as Memoria["categoria"])} aria-label="Categoria da regra">{CATS.map((c) => <option key={c}>{c}</option>)}</select><Xp>+10</Xp></label>}
          <label className="row small"><input type="checkbox" checked={erro} onChange={(e) => setErro(e.target.checked)} />Era um erro de fato ou de compliance que chegaria ao cliente <Xp>+15</Xp></label>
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
  return (
    <button className={`cartao-post ${alerta ? "alerta" : ""}`} onClick={onOpen}>
      <span className="cartao-capa" style={capa ? { backgroundImage: `url(${blobUrl(capa)})` } : undefined}>
        <span className="pill">{c.post.formato} · {c.post.canal}</span>{alerta && <span className="pill bad"><AlertTriangle size={12} />Alerta do revisor</span>}</span>
      <span className="col" style={{ padding: 14, gap: 10, flex: 1 }}>
        <span className="row nowrap small"><Avatar name={cli?.nome} color={cli?.cor} photo={cli?.fotoId} size={26} /><b className="grow">{cli?.nome ?? "Cliente"}</b></span>
        <b style={{ fontSize: 16, lineHeight: 1.3, overflowWrap: "anywhere" }}>{c.post.titulo || "Sem título"}</b>
        <span className="row" style={{ gap: 6 }}><PilulaData p={c.post} />{!c.postId && <span className="pill violet">Post novo</span>}{r?.status === "ajuste" && <span className="pill bad">{ROTULO_CLIENTE.ajuste[0]}</span>}</span>
        <span className="row" style={{ gap: 5 }}>{ETAPAS_POST.map((e) => { const st = c.post.etapas[e.k].status; const on = abertas.includes(e.k);
          return <span key={e.k} className={`pill ${on ? "warn" : st === "Aprovado" ? "ok" : ""}`} style={on || st === "Aprovado" ? undefined : { opacity: .55 }}>{!on && st === "Aprovado" && <Check size={11} aria-label="aprovado" />}{e.n}</span>; })}</span>
        <span className="row nowrap small muted" style={{ marginTop: "auto" }}><span className="grow">Por {quem}</span><b style={{ color: "var(--violet-ink)" }}>Revisar {plural(abertas.length, "etapa", "etapas")}</b></span>
      </span>
    </button>
  );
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
  const { rows: xp } = useXp();
  const { respostas } = useRespostas();
  const { me } = useAuth();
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
  // Já aprovados pela equipe, parados no cliente. Posts de mais de 30 dias atrás ficam de fora.
  const noCliente = agente ? [] : posts.filter((p) => situacaoCliente(p, respostas.get(p.id)) === "esperando" && !cartoes.some((c) => c.postId === p.id) && (!cliente || p.clienteId === cliente) && naData(p.data) && (!p.data || p.data >= addDays(today(), -30)))
    .sort((a, b) => `${a.data}${a.hora}`.localeCompare(`${b.data}${b.hora}`));
  const filtrando = !!(cliente || agente || comData);
  const mostrados = lista.length + publicacoes.length + resto.length;
  const hoje = today(), fimMes = `${thisMonth()}-${String(new Date(Number(hoje.slice(0, 4)), Number(hoje.slice(5, 7)), 0).getDate()).padStart(2, "0")}`;
  const atalhos = [{ n: "Qualquer data", de: "", ate: "" }, { n: "Hoje", de: hoje, ate: hoje }, { n: "Próximos 7 dias", de: hoje, ate: addDays(hoje, 6) }, { n: "Este mês", de: `${thisMonth()}-01`, ate: fimMes }];

  const pos = lista.findIndex((c) => c.chave === aberto);
  // Link vindo do post: abre mesmo que os filtros escondam o cartão.
  const cartao = lista[pos] ?? cartoes.find((c) => c.chave === aberto) ?? null;
  const ir = (passo: number) => { const alvo = lista[passo ? (pos + passo + lista.length) % lista.length : lista.findIndex((c) => c.chave !== aberto)]; mudar({ post: alvo?.chave ?? "" }); };

  const onDone = async () => {
    const dia = new Date().toDateString();
    const jaGanhou = xp.some((x) => x.user_id === me?.id && x.tipo === "caixa_zero" && new Date(x.criado_em).toDateString() === dia);
    if (pend <= 1 && !jaGanhou) { await giveXp("caixa_zero"); toast("Fila zerada!", 10); }
  };

  return (
    <main className="main">
      <section className="page-head">
        <div className="grow"><p className="eb">O HUMANO NO CIRCUITO</p><h1 className="h1">Aprovações.</h1><p className="muted" style={{ margin: 0 }}>Cada etapa que um agente termina chega aqui. Aprove, peça ajuste e siga para a próxima.</p></div>
        <div className="card" style={{ padding: "12px 16px", flexDirection: "row", alignItems: "center", gap: 14 }}><div><div className="eb">ESPERANDO VOCÊ</div><div style={{ fontSize: 26, fontWeight: 700 }}>{pend}</div></div><Xp>Fila zerada +10 XP</Xp></div>
      </section>
      <section className="card" style={{ padding: 14 }}>
        <div className="row">
          <Seg label="Situação" value={tab} onChange={setTab} options={[{ k: "pendente", n: `Para decidir ${pend}` }, { k: "decididos", n: "Decididos" }]} />
          <select className="sel" style={{ width: 230 }} aria-label="Filtrar cliente" value={cliente} onChange={(e) => mudar({ cliente: e.target.value })}><option value="">Todos os clientes</option>{clientes.map((c) => { const n = cartoes.filter((x) => x.clienteId === c.id).length + outras.filter((x) => x.cliente_id === c.id).length; return <option key={c.id} value={c.id}>{c.nome}{n ? ` (${n})` : ""}</option>; })}</select>
          <select className="sel" style={{ width: 190 }} aria-label="Filtrar agente" value={agente} onChange={(e) => mudar({ agente: e.target.value })}><option value="">Todos os agentes</option>{agentes.map((a) => <option key={a.id} value={a.id}>{a.nome}</option>)}</select>
          {filtrando && <button className="btn sm ghost" onClick={() => mudar({ cliente: "", agente: "", de: "", ate: "" })}><X size={14} />Limpar filtros</button>}
        </div>
        <div className="row"><b className="small">Data do post</b>
          {atalhos.map((x) => <button key={x.n} className={`chip ${de === x.de && ate === x.ate ? "on" : ""}`} aria-pressed={de === x.de && ate === x.ate} onClick={() => mudar({ de: x.de, ate: x.ate })}>{x.n}</button>)}
          <label className="row nowrap small">de<input className="in" type="date" style={{ width: 150, minHeight: 36 }} aria-label="Data do post, de" value={de} onChange={(e) => mudar({ de: e.target.value })} /></label>
          <label className="row nowrap small">até<input className="in" type="date" style={{ width: 150, minHeight: 36 }} aria-label="Data do post, até" value={ate} onChange={(e) => mudar({ ate: e.target.value })} /></label>
        </div>
      </section>

      {loading ? <div className="loading">Carregando…</div> : tab === "decididos" ? (decididos.length ? decididos.map((a) => <Item key={a.id} a={a} onDone={onDone} />) : <Empty title="Nenhuma decisão encontrada.">As decisões sobre as entregas dos agentes ficam registradas aqui.</Empty>) : <>
        {!!publicacoes.length && <section className="col" style={{ gap: 14 }}><h2 className="h2">Prontos para ir ao ar</h2>{publicacoes.map((a) => <Item key={a.id} a={a} onDone={onDone} />)}</section>}
        {!!lista.length && <section className="col" style={{ gap: 14 }}><h2 className="h2">Posts <span className="muted">{lista.length}</span></h2><div className="cartoes-post">{lista.map((c) => <CartaoPost key={c.chave} c={c} r={c.postId ? respostas.get(c.postId) : undefined} onOpen={() => mudar({ post: c.chave })} />)}</div></section>}
        {!!resto.length && <section className="col" style={{ gap: 14 }}><h2 className="h2">Outras entregas <span className="muted">{resto.length}</span></h2>{resto.map((a) => <Item key={a.id} a={a} onDone={onDone} />)}</section>}
        {!!noCliente.length && <section className="card"><div><h2 className="h2">Esperando o cliente <span className="muted">{noCliente.length}</span></h2><span className="small muted">Vocês já aprovaram. O post só pode ser publicado depois que o cliente aprovar no portal.</span></div>
          {noCliente.map((p) => <div key={p.id} className="list-row" style={{ flexWrap: "wrap" }}><Link className="grow" style={{ fontWeight: 600 }} to={`/clientes/${p.clienteId}/conteudo?post=${p.id}`}>{p.titulo || "Sem título"}</Link>
            <span className="small muted">{clientes.find((c) => c.id === p.clienteId)?.nome}</span>{respostas.get(p.id)?.status === "vencida" && <span className="pill">Mudou depois do ok</span>}<PilulaData p={p} /><LinkPortal clienteId={p.clienteId} /></div>)}</section>}
        {!mostrados && (filtrando && pend ? <Empty title="Nada com esses filtros." action={<button className="btn" onClick={() => mudar({ cliente: "", agente: "", de: "", ate: "" })}>Limpar filtros</button>}>{plural(pend, "item espera", "itens esperam")} decisão fora deles.</Empty>
          : <Empty title="Nada esperando você." action={<Link className="btn primary" to="/agentes">Pedir trabalho a um agente</Link>}>Quando um agente terminar uma etapa, ela aparece aqui.</Empty>)}
      </>}
      {aberto && !loading && <AprovarPost key={aberto} cartao={cartao} demandas={demandas} resposta={cartao?.postId ? respostas.get(cartao.postId) : undefined} posicao={pos + 1} total={lista.length} onIr={ir} onClose={() => mudar({ post: "" })} onDecidiu={onDone} />}
    </main>
  );
}
