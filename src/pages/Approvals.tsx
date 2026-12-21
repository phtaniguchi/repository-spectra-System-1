import { useState } from "react";
import { Link } from "react-router-dom";
import { AlertTriangle, Check, ChevronDown, ChevronUp, RotateCcw, ShieldCheck, X } from "lucide-react";
import { blobUrl, sb } from "@/lib/supabase";
import { useAuth } from "@/lib/auth";
import { useAgentes, useAprovacoes, useClientes, useXp } from "@/lib/hooks";
import { ACOES, applyApproval, runAgent, type AgentOutput } from "@/lib/agents";
import { giveXp, RECOMPENSAS } from "@/lib/game";
import { ajusteParaEspecialista } from "@/lib/especialistas";
import { fmtDateTime, fmtDay } from "@/lib/format";
import type { Aprovacao, Memoria } from "@/lib/types";
import { PreviaPublicacao } from "@/components/PublicarPost";
import { Avatar, Empty, Field, Seg, Xp, errMsg, useToast } from "@/components/ui";

const CATS: Memoria["categoria"][] = ["regra", "tom", "recusa", "compliance", "publico", "oferta", "posicionamento", "aprendizado"];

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
    } catch (e) { toast(errMsg(e)); } finally { setBusy(false); }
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

export default function Approvals() {
  const [tab, setTab] = useState<"pendente" | "decididos">("pendente");
  const [agente, setAgente] = useState("");
  const [cliente, setCliente] = useState("");
  const { rows, loading } = useAprovacoes();
  const { rows: agentes } = useAgentes();
  const { ativos: clientes } = useClientes();
  const { rows: xp } = useXp();
  const { me } = useAuth();
  const toast = useToast();
  const list = rows.filter((a) => (tab === "pendente" ? a.status === "pendente" : a.status !== "pendente"))
    .filter((a) => !agente || a.agente_id === agente).filter((a) => !cliente || a.cliente_id === cliente)
    .sort((a, b) => (a.prioridade === "alta" ? -1 : 0) - (b.prioridade === "alta" ? -1 : 0));
  const pend = rows.filter((a) => a.status === "pendente").length;

  const onDone = async () => {
    const restantes = rows.filter((a) => a.status === "pendente").length - 1;
    const hoje = new Date().toDateString();
    const jaGanhou = xp.some((x) => x.user_id === me?.id && x.tipo === "caixa_zero" && new Date(x.criado_em).toDateString() === hoje);
    if (restantes <= 0 && !jaGanhou) { await giveXp("caixa_zero"); toast("Fila zerada!", 10); }
  };

  return (
    <main className="main">
      <section className="page-head">
        <div className="grow"><p className="eb">O HUMANO NO CIRCUITO</p><h1 className="h1">Fila de aprovação.</h1><p className="muted" style={{ margin: 0 }}>Tudo o que os agentes fizeram e precisa da sua decisão. Cada ajuste explicado vira regra no cérebro da marca.</p></div>
        <div className="card" style={{ padding: "12px 16px", flexDirection: "row", alignItems: "center", gap: 14 }}><div><div className="eb">PENDENTES</div><div style={{ fontSize: 26, fontWeight: 700 }}>{pend}</div></div><Xp>Fila zerada +10 XP</Xp></div>
      </section>
      <section className="row">
        <Seg label="Situação" value={tab} onChange={setTab} options={[{ k: "pendente", n: `Pendentes ${pend}` }, { k: "decididos", n: "Decididos" }]} />
        <select className="sel" style={{ width: 200 }} aria-label="Filtrar agente" value={agente} onChange={(e) => setAgente(e.target.value)}><option value="">Todos os agentes</option>{agentes.map((a) => <option key={a.id} value={a.id}>{a.nome}</option>)}</select>
        <select className="sel" style={{ width: 220 }} aria-label="Filtrar cliente" value={cliente} onChange={(e) => setCliente(e.target.value)}><option value="">Todos os clientes</option>{clientes.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}</select>
      </section>
      {loading ? <div className="loading">Carregando…</div> : list.length ? list.map((a) => <Item key={a.id} a={a} onDone={onDone} />) :
        <Empty title={tab === "pendente" ? "Nada esperando você." : "Nenhuma decisão ainda."} action={<Link className="btn primary" to="/agentes">Pedir trabalho a um agente</Link>}>
          {tab === "pendente" ? "Quando um agente terminar algo que precisa de aprovação, aparece aqui." : "As decisões tomadas ficam registradas aqui."}
        </Empty>}
    </main>
  );
}
