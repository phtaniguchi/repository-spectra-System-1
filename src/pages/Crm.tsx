import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Download, Filter, History, Plus, RefreshCw, Search, Trophy, X } from "lucide-react";
import { saveDoc, patchDoc, useDocs } from "@/lib/db";
import { useOportunidades } from "@/lib/hooks";
import { useAuth } from "@/lib/auth";
import { runPlaybooks } from "@/lib/agents";
import { sb } from "@/lib/supabase";
import { fmtBRL, fmtDateTime, fmtDay, isoDay, today } from "@/lib/format";
import { ESTAGIOS, ORIGENS, SERVICOS, type Cliente, type Doc, type Oportunidade } from "@/lib/types";
import OpportunityModal, { logAtividade } from "@/components/OpportunityModal";
import { Drawer, Empty, Field, Modal, Seg, errMsg, useToast } from "@/components/ui";

type Aba = "aberto" | "ganho" | "perdido" | "todas";

export default function Crm() {
  const { me } = useAuth();
  const toast = useToast();
  const nav = useNavigate();
  const { items: opps, valores } = useOportunidades();
  /** Só quem vê o Financeiro vê valores e contratos. */
  const brl = (v?: number) => (valores ? fmtBRL(v) : "");
  const { items: atividades } = useDocs<{ oppId: string | null; tipo?: string; nome: string; texto: string; em: string; por?: string }>("atividades");
  const [view, setView] = useState<"kanban" | "lista" | "passos">("kanban");
  const [aba, setAba] = useState<Aba>("aberto");
  const [q, setQ] = useState("");
  const [ordem, setOrdem] = useState("recent");
  const [filtros, setFiltros] = useState(false);
  const [f, setF] = useState({ servico: "", tipo: "", origem: "", resp: "", status: "" });
  const [hoje, setHoje] = useState(false);
  const [modal, setModal] = useState<{ opp?: Doc<Oportunidade>; estagio?: Oportunidade["estagio"] } | null>(null);
  const [ganhar, setGanhar] = useState<Doc<Oportunidade> | null>(null);
  const [perder, setPerder] = useState<Doc<Oportunidade> | null>(null);
  const [motivo, setMotivo] = useState("");
  const [hist, setHist] = useState(false);
  const [drag, setDrag] = useState<string | null>(null);
  const [over, setOver] = useState<string | null>(null);

  const nFiltros = Object.values(f).filter(Boolean).length + (hoje ? 1 : 0);
  const responsaveis = [...new Set(opps.map((o) => o.responsavel).filter(Boolean))] as string[];
  const filtradas = useMemo(() => {
    let l = opps;
    if (q) l = l.filter((o) => `${o.nome} ${o.handle} ${o.segmento} ${o.notas}`.toLowerCase().includes(q.toLowerCase()));
    if (f.servico) l = l.filter((o) => o.servicos?.includes(f.servico));
    if (f.tipo) l = l.filter((o) => o.contratos?.some((c) => c.tipo === f.tipo));
    if (f.origem) l = l.filter((o) => o.origem === f.origem);
    if (f.resp) l = l.filter((o) => o.responsavel === f.resp);
    if (f.status) l = l.filter((o) => o.status === f.status);
    if (hoje) l = l.filter((o) => o.proximoPasso && o.proximoPasso <= today());
    const s = [...l];
    if (ordem === "value") s.sort((a, b) => (Number(b.valor) || 0) - (Number(a.valor) || 0));
    else if (ordem === "next") s.sort((a, b) => (a.proximoPasso ?? "9").localeCompare(b.proximoPasso ?? "9"));
    else if (ordem === "name") s.sort((a, b) => a.nome.localeCompare(b.nome));
    else s.sort((a, b) => (b.criadoEm ?? "").localeCompare(a.criadoEm ?? ""));
    return s;
  }, [opps, q, f, hoje, ordem]);
  // No Kanban tudo aparece junto: as etapas em cima, ganhas e perdidas embaixo. As abas valem para Lista e Próximos passos.
  const emAberto = (o: Oportunidade) => !["ganho", "perdido"].includes(o.estagio);
  const lista = view === "kanban" || aba === "todas" ? filtradas : filtradas.filter((o) => aba === "aberto" ? emAberto(o) : o.estagio === aba);

  const abertas = opps.filter(emAberto);
  const ganhas = opps.filter((o) => o.estagio === "ganho");
  const perdidas = opps.filter((o) => o.estagio === "perdido");
  const encerradaEm = useMemo(() => {
    const m = new Map<string, string>();
    for (const a of atividades) if (a.oppId && (a.tipo === "ganho" || a.tipo === "perdido") && a.em > (m.get(`${a.oppId}:${a.tipo}`) ?? "")) m.set(`${a.oppId}:${a.tipo}`, a.em);
    return (o: Doc<Oportunidade>) => m.get(`${o.id}:${o.estagio}`) ?? "";
  }, [atividades]);
  const passosHoje = abertas.filter((o) => o.proximoPasso && o.proximoPasso <= today());

  const mover = async (o: Doc<Oportunidade>, estagio: Oportunidade["estagio"]) => {
    if (estagio === o.estagio) return;
    if (estagio === "ganho") { setGanhar(o); return; }
    if (estagio === "perdido") { setPerder(o); return; }
    try {
      await patchDoc<Oportunidade>("oportunidades", o.id, { estagio, atualizadoEm: new Date().toISOString() });
      await logAtividade(o.id, o.nome, "edicao", `moveu para ${ESTAGIOS.find((s) => s.k === estagio)?.n}`, me?.id);
      toast(`Movida para ${ESTAGIOS.find((s) => s.k === estagio)?.n}.`);
    } catch (e) { toast(errMsg(e)); }
  };

  const confirmarGanho = async (o: Doc<Oportunidade>) => {
    try {
      const cliente: Cliente = { nome: o.nome, segmento: o.segmento, handle: o.handle, cidade: o.cidade, status: "Ativo",
        tipo: o.contratos?.some((c) => c.tipo === "recorrente") ? (o.contratos.some((c) => c.tipo === "pontual") ? "Misto" : "Recorrente") : "Pontual",
        servicos: o.servicos, whatsapp: o.whatsapp, email: o.email, redes: o.redes, cor: "#9372d4" };
      const cid = await saveDoc<Cliente>("clientes", cliente);
      await patchDoc<Oportunidade>("oportunidades", o.id, { estagio: "ganho", atualizadoEm: new Date().toISOString() });
      // Os contratos ativos viram cobranças no Financeiro. Quem faz é o banco, porque esta pessoa pode não ver valores.
      const fin = await sb.rpc("fin_contratos_do_crm", { p_opp: o.id, p_cliente: cid }); if (fin.error) toast("Cliente criado, mas os contratos não entraram no Financeiro. Avise o Pedro.");
      await logAtividade(o.id, o.nome, "ganho", "marcou como ganha e criou o espaço do cliente", me?.id, cid);
      toast("Parceria conquistada! Espaço do cliente criado.");
      setGanhar(null);
      runPlaybooks("oportunidade_ganha", cid, { motivo: "Cliente novo vindo do CRM", servicos: o.servicos, notas: o.notas, contratos: o.contratos?.map(({ valor: _v, ...c }) => c) })
        .then((r) => r.passos && toast(`Automação de onboarding: ${r.passos} pedido(s) enviados aos especialistas do Mac.`)).catch((e) => toast(errMsg(e)));
      nav(`/clientes/${cid}`);
    } catch (e) { toast(errMsg(e)); }
  };

  const confirmarPerda = async () => {
    if (!perder) return;
    try {
      await patchDoc<Oportunidade>("oportunidades", perder.id, { estagio: "perdido", motivoPerda: motivo, atualizadoEm: new Date().toISOString() });
      await logAtividade(perder.id, perder.nome, "perdido", `marcou como perdida${motivo ? `: ${motivo}` : ""}`, me?.id);
      toast("Registrada como perdida. O aprendizado fica no histórico.");
      setPerder(null); setMotivo("");
    } catch (e) { toast(errMsg(e)); }
  };

  const exportar = () => {
    const cols = (["nome", "estagio", "valor", "origem", "responsavel", "proximoPasso", "email", "whatsapp", "segmento"] as const).filter((c) => valores || c !== "valor");
    const csv = [cols.join(";"), ...lista.map((o) => cols.map((c) => `"${String(o[c] ?? "").replace(/"/g, '""')}"`).join(";"))].join("\n");
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob(["﻿" + csv], { type: "text/csv" }));
    a.download = `crm-spectra-${today()}.csv`; a.click();
  };

  // Funções, não componentes: assim o card arrastado não é recriado no meio do arraste.
  const card = (o: Doc<Oportunidade>) => (
    <div key={o.id} className="kcard" draggable onDragStart={() => setDrag(o.id)} onDragEnd={() => { setDrag(null); setOver(null); }}>
      <button onClick={() => setModal({ opp: o })} style={{ border: 0, background: "none", padding: 0, textAlign: "left", cursor: "pointer" }}><b>{o.nome}</b><div className="small muted">{[o.handle, o.origem].filter(Boolean).join(" · ")}</div></button>
      {!!o.servicos?.length && <div className="row" style={{ gap: 4 }}>{o.servicos.slice(0, 2).map((s) => <span key={s} className="pill violet">{s}</span>)}</div>}
      <div className="row small" style={{ justifyContent: "space-between" }}><b>{brl(o.valor)}</b>{o.proximoPasso && <span style={{ color: o.proximoPasso <= today() ? "var(--danger)" : "var(--muted)" }}>{o.proximoPasso <= today() ? "Retorno " : ""}{fmtDay(o.proximoPasso)}</span>}</div>
      <div className="row nowrap" style={{ gap: 4 }}>
        <select className="sel" style={{ minHeight: 32, fontSize: 12 }} aria-label={`Mover ${o.nome} para`} value="" onChange={(e) => mover(o, e.target.value as Oportunidade["estagio"])}>
          <option value="" disabled>Mover para…</option>{ESTAGIOS.filter((s) => s.k !== o.estagio).map((s) => <option key={s.k} value={s.k}>{s.n}</option>)}<option value="ganho">Ganha</option><option value="perdido">Perdida</option>
        </select>
      </div>
    </div>
  );

  // Ganha não é arrastada nem volta às etapas por aqui: ganhar de novo criaria outro espaço de cliente. Perdida pode ser reaberta.
  const encerrada = (o: Doc<Oportunidade>) => {
    const perdida = o.estagio === "perdido", em = encerradaEm(o);
    return (
      <div key={o.id} className="kcard fim" draggable={perdida} onDragStart={() => setDrag(o.id)} onDragEnd={() => { setDrag(null); setOver(null); }}>
        <button onClick={() => setModal({ opp: o })} style={{ border: 0, background: "none", padding: 0, textAlign: "left", cursor: "pointer" }}><b>{o.nome}</b>
          <div className="small muted">{[brl(o.valor), em && `${perdida ? "perdida" : "ganha"} em ${fmtDay(isoDay(new Date(em)))}`].filter(Boolean).join(" · ")}</div></button>
        {perdida && o.motivoPerda && <div className="small muted">Motivo: {o.motivoPerda}</div>}
        {perdida && <select className="sel" style={{ minHeight: 32, fontSize: 12 }} aria-label={`Reabrir ${o.nome} em`} value="" onChange={(e) => mover(o, e.target.value as Oportunidade["estagio"])}>
          <option value="" disabled>Reabrir em…</option>{ESTAGIOS.map((s) => <option key={s.k} value={s.k}>{s.n}</option>)}</select>}
      </div>
    );
  };

  return (
    <main className="main">
      <section className="page-head">
        <div className="grow"><p className="eb">CONEXÕES QUE MOVEM A SPECTRA</p><h1 className="h1">CRM & oportunidades.</h1><p className="muted" style={{ margin: 0 }}>Da primeira conversa à próxima grande parceria.</p></div>
        <div className="row">
          <button className="btn" onClick={() => setHist(true)}><History size={16} />Histórico</button>
          <button className="btn primary" onClick={() => setModal({})}><Plus size={16} />Nova oportunidade</button>
        </div>
      </section>

      <section className="grid g4" aria-label="Resumo do CRM">
        <div className="card" style={{ gap: 4 }}><span className="eb">Oportunidades abertas</span><span style={{ fontSize: 30, fontWeight: 700 }}>{abertas.length}</span><span className="small muted">em movimento ao longo do funil</span></div>
        {valores && <div className="card" style={{ gap: 4 }}><span className="eb">Potencial em negociação</span><span style={{ fontSize: 30, fontWeight: 700 }}>{fmtBRL(abertas.reduce((s, o) => s + (Number(o.valor) || 0), 0))}</span><span className="small muted">soma dos valores negociados em aberto</span></div>}
        <div className="card" style={{ gap: 4, background: "#fff8e8", borderColor: "#f3dda6" }}><span className="eb" style={{ color: "var(--amber-ink)" }}><Trophy size={12} /> Parcerias conquistadas</span><span style={{ fontSize: 30, fontWeight: 700 }}>{ganhas.length}</span><span className="small" style={{ color: "var(--amber-ink)" }}>oportunidades que viraram clientes</span></div>
        <button className="card dark" style={{ gap: 4, textAlign: "left", cursor: "pointer" }} aria-pressed={hoje} onClick={() => { setHoje(!hoje); setView("lista"); }}><span className="eb">Próximos passos de hoje</span><span style={{ fontSize: 30, fontWeight: 700, color: "var(--amber-light)" }}>{passosHoje.length}</span><span className="small" style={{ color: "var(--on-dark-2)" }}>contatos de hoje e pendências · siga no seu ritmo</span></button>
      </section>

      <section className="card">
        <div className="row"><h2 className="h2 grow">Seu funil, em movimento <span className="muted">{view === "kanban" ? lista.filter(emAberto).length : lista.length}</span></h2>
          <button className="btn" onClick={() => window.dispatchEvent(new Event("atualizar"))}><RefreshCw size={16} />Atualizar CRM</button>
          <button className="btn" onClick={exportar}><Download size={16} />Exportar</button>
          <Seg label="Visualização" value={view} onChange={setView} options={[{ k: "kanban", n: "Kanban" }, { k: "lista", n: "Lista" }, { k: "passos", n: "Próximos passos" }]} />
        </div>
        <div className="row">
          <label className="row nowrap" style={{ flex: "1 1 220px", border: "1px solid var(--line)", borderRadius: 12, padding: "0 12px", height: 44 }}><Search size={16} color="var(--muted)" /><input aria-label="Buscar oportunidades" placeholder="Buscar oportunidade…" value={q} onChange={(e) => setQ(e.target.value)} style={{ border: 0, outline: 0, flex: 1 }} /></label>
          <button className="btn" aria-expanded={filtros} onClick={() => setFiltros(!filtros)}><Filter size={16} />Filtros{nFiltros ? <span className="pill violet">{nFiltros}</span> : null}</button>
          {view !== "kanban" && <div className="row" role="tablist" style={{ gap: 4 }}>
            {([["aberto", "Em aberto", abertas.length], ["ganho", "Ganhas", ganhas.length], ["perdido", "Perdidas", perdidas.length], ["todas", "Todas", opps.length]] as const).map(([k, n, c]) => (
              <button key={k} role="tab" aria-selected={aba === k} className={`btn ${aba === k ? "dark" : ""}`} onClick={() => setAba(k)}>{n} {c}</button>))}
          </div>}
          <label className="row small muted">Ordenar por<select className="sel" style={{ width: 170 }} value={ordem} onChange={(e) => setOrdem(e.target.value)}><option value="recent">Mais recentes</option>{valores && <option value="value">Maior valor</option>}<option value="next">Próximo contato</option><option value="name">Nome (A–Z)</option></select></label>
        </div>
        {filtros && (
          <div className="grid g3" style={{ background: "var(--soft)", borderRadius: 14, padding: 12 }}>
            <Field label="Serviço"><select className="sel" value={f.servico} onChange={(e) => setF({ ...f, servico: e.target.value })}><option value="">Todos os serviços</option>{SERVICOS.map((s) => <option key={s}>{s}</option>)}</select></Field>
            {valores && <Field label="Tipo de contrato"><select className="sel" value={f.tipo} onChange={(e) => setF({ ...f, tipo: e.target.value })}><option value="">Recorrente e pontual</option><option value="recorrente">Recorrente</option><option value="pontual">Pontual</option></select></Field>}
            <Field label="Origem"><select className="sel" value={f.origem} onChange={(e) => setF({ ...f, origem: e.target.value })}><option value="">Todas as origens</option>{ORIGENS.map((s) => <option key={s}>{s}</option>)}</select></Field>
            <Field label="Responsável"><select className="sel" value={f.resp} onChange={(e) => setF({ ...f, resp: e.target.value })}><option value="">Todos os responsáveis</option>{responsaveis.map((s) => <option key={s}>{s}</option>)}</select></Field>
            <Field label="Status do cadastro"><select className="sel" value={f.status} onChange={(e) => setF({ ...f, status: e.target.value })}><option value="">Todos</option><option>Ativo</option><option>Inativo</option></select></Field>
            <div className="row" style={{ alignItems: "flex-end" }}><button className="btn" onClick={() => { setF({ servico: "", tipo: "", origem: "", resp: "", status: "" }); setHoje(false); }}>Limpar filtros</button></div>
          </div>
        )}

        {view === "kanban" && (<>
          <div className="kanban">
            {ESTAGIOS.map((s) => {
              const col = lista.filter((o) => o.estagio === s.k);
              return (
                <div key={s.k} className={`kcol ${over === s.k ? "drop" : ""}`} onDragOver={(e) => { e.preventDefault(); setOver(s.k); }} onDragLeave={() => setOver(null)}
                  onDrop={() => { const o = opps.find((x) => x.id === drag); if (o) mover(o, s.k); setOver(null); }}>
                  <div className="row nowrap"><b className="grow">{s.n}</b><span className="small muted">{col.length}</span><button className="btn sm icon" aria-label={`Nova oportunidade em ${s.n}`} onClick={() => setModal({ estagio: s.k })}><Plus size={14} /></button></div>
                  <div className="small muted">{brl(col.reduce((t, o) => t + (Number(o.valor) || 0), 0))}</div>
                  {col.map(card)}
                  <button onClick={() => setModal({ estagio: s.k })} style={{ border: "1.5px dashed #cfc8dc", borderRadius: 14, background: "transparent", padding: 12, textAlign: "left", cursor: "pointer" }}>
                    <b className="small">Espaço para uma nova conexão</b><div className="small muted">{s.dica}</div><div className="small" style={{ color: "var(--violet-ink)", fontWeight: 600 }}>+ Adicionar oportunidade</div>
                  </button>
                </div>
              );
            })}
          </div>
          <div className="fim-sep"><span>Fora do funil</span></div>
          <div className="fim-grid">
            {([["ganho", "Ganhas", "Nenhuma empresa ganha por aqui ainda."], ["perdido", "Perdidas", "Nenhuma empresa perdida por aqui."]] as const).map(([k, n, vazio]) => {
              const col = lista.filter((o) => o.estagio === k);
              if (ordem === "recent") col.sort((a, b) => encerradaEm(b).localeCompare(encerradaEm(a)));
              return (
                <section key={k} aria-label={n} className={`kfim ${k} ${over === k ? "drop" : ""}`} onDragOver={(e) => { e.preventDefault(); setOver(k); }} onDragLeave={() => setOver(null)}
                  onDrop={() => { const o = opps.find((x) => x.id === drag); if (o) mover(o, k); setOver(null); }}>
                  <div className="row nowrap"><span className="dot" /><b className="grow">{n} <span className="small muted" style={{ fontWeight: 400 }}>{col.length}</span></b><span className="small muted">{brl(col.reduce((t, o) => t + (Number(o.valor) || 0), 0))}</span></div>
                  {col.length ? <div className="fim-cards">{col.slice(0, 6).map(encerrada)}</div> : <span className="small muted">{vazio}</span>}
                  {col.length > 6 && <button className="btn sm" style={{ alignSelf: "flex-start" }} onClick={() => { setAba(k); setView("lista"); }}>Ver todas as {col.length}</button>}
                </section>
              );
            })}
          </div>
        </>)}

        {view === "lista" && (
          <>
            <div className="row small"><b>{lista.length} oportunidades encontradas</b>{hoje && <span className="muted">· Pendências até hoje</span>}{nFiltros > 0 && <button className="btn sm" onClick={() => { setF({ servico: "", tipo: "", origem: "", resp: "", status: "" }); setHoje(false); }}><X size={12} />Limpar seleção</button>}</div>
            <div className="tbl-wrap"><table className="tbl"><thead><tr><th scope="col" style={{ width: "24%" }}>Oportunidade</th><th scope="col" style={{ width: "14%" }}>Etapa</th>{valores && <th scope="col" style={{ width: "13%" }}>Valor negociado</th>}<th scope="col" style={{ width: "19%" }}>Serviços</th><th scope="col" style={{ width: "17%" }}>Próximo passo</th><th scope="col" style={{ width: "13%" }}>Responsável</th></tr></thead>
              <tbody>{lista.map((o) => (
                <tr key={o.id} onClick={() => setModal({ opp: o })} style={{ cursor: "pointer" }}>
                  <th scope="row" style={{ textAlign: "left" }}>{o.nome}</th><td>{ESTAGIOS.find((s) => s.k === o.estagio)?.n ?? (o.estagio === "ganho" ? "Ganha" : "Perdida")}</td>{valores && <td>{fmtBRL(o.valor)}</td>}<td className="small">{o.servicos?.join(", ")}</td><td className="small">{o.proximoPasso ? `${fmtDay(o.proximoPasso)} · ${o.proximoPassoTexto ?? ""}` : "—"}</td><td className="small">{o.responsavel ?? "—"}</td>
                </tr>))}</tbody></table></div>
            {!lista.length && <Empty title="Nenhuma oportunidade nesta seleção" action={<button className="btn" onClick={() => setModal({})}>Nova oportunidade</button>}>Tente outro termo ou ajuste os filtros.</Empty>}
            <p className="small muted" style={{ margin: 0 }}>Clique em uma oportunidade para abrir o cadastro.</p>
          </>
        )}

        {view === "passos" && (
          lista.filter((o) => o.proximoPasso).length ? (
            <div className="col">{lista.filter((o) => o.proximoPasso).sort((a, b) => a.proximoPasso!.localeCompare(b.proximoPasso!)).map((o) => (
              <button key={o.id} className="list-row" onClick={() => setModal({ opp: o })} style={{ border: 0, borderTop: "1px solid var(--line-2)", background: "none", textAlign: "left", cursor: "pointer" }}>
                <span className={`pill ${o.proximoPasso! <= today() ? "bad" : ""}`}>{fmtDay(o.proximoPasso)}</span><div className="grow"><b>{o.nome}</b><div className="small muted">{o.proximoPassoTexto}</div></div>
              </button>))}</div>
          ) : <Empty title="Nenhum próximo passo agendado" action={<button className="btn" onClick={() => setView("kanban")}>Ver oportunidades</button>}>Defina uma ação e uma data no cadastro da oportunidade.</Empty>
        )}
        <div className="row small muted" style={{ justifyContent: "space-between" }}><span>Arraste os cards entre as etapas, ou até Ganhas e Perdidas, ou use "Mover para".</span><span>{lista.length} de {opps.length} oportunidades</span></div>
      </section>

      {modal && <OpportunityModal opp={modal.opp} estagioInicial={modal.estagio} onClose={() => setModal(null)} onWin={(o) => { setModal(null); setGanhar(o); }} onLose={(o) => { setModal(null); setPerder(o); }} />}
      {ganhar && (
        <Modal eyebrow="UMA CONQUISTA DE CADA VEZ" title={`Ganhar ${ganhar.nome}?`} onClose={() => setGanhar(null)} footer={<><span className="grow" /><button className="btn" onClick={() => setGanhar(null)}>Cancelar</button><button className="btn amber" onClick={() => confirmarGanho(ganhar)}><Trophy size={16} />Marcar como ganha</button></>}>
          <p style={{ margin: 0 }}>O espaço do cliente é criado com serviços, contatos e contratos. O Estrategista já prepara as perguntas do briefing.</p>
        </Modal>
      )}
      {perder && (
        <Modal title={`Marcar ${perder.nome} como perdida`} onClose={() => { setPerder(null); setMotivo(""); }} footer={<><span className="grow" /><button className="btn" onClick={() => { setPerder(null); setMotivo(""); }}>Cancelar</button><button className="btn dark" onClick={confirmarPerda}>Registrar perda</button></>}>
          <Field label="O que aprendemos?" hint="O motivo ajuda a equipe a conduzir melhor as próximas conversas."><textarea className="ta" value={motivo} onChange={(e) => setMotivo(e.target.value)} /></Field>
        </Modal>
      )}
      {hist && (
        <Drawer eyebrow="A CONVERSA EVOLUI" title="Histórico do CRM." onClose={() => setHist(false)}>
          <span className="small muted">As últimas 300 movimentações, da mais recente à mais antiga.</span>
          {[...atividades].sort((a, b) => b.em.localeCompare(a.em)).slice(0, 300).map((a) => <div key={a.id} className="list-row"><div className="grow"><b>{a.nome}</b> <span className="muted">{a.texto}</span><div className="small muted">{fmtDateTime(a.em)}</div></div></div>)}
          {!atividades.length && <Empty title="Uma história para começar">Criações, alterações e exclusões aparecerão aqui.</Empty>}
        </Drawer>
      )}
    </main>
  );
}
