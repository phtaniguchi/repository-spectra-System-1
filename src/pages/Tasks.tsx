import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { ArrowLeft, Bell, CheckCheck, Download, Plus } from "lucide-react";
import { patchDoc, saveDoc, useDocs } from "@/lib/db";
import { useAuth } from "@/lib/auth";
import { useClientes, useTarefas } from "@/lib/hooks";
import { addDays, addMonths, fmtDateTime, fmtDay, fmtMonth, thisMonth, today } from "@/lib/format";
import { baixarIcs, icsFrom, naCompetencia, setStatus, type TarefaMensal } from "@/lib/tasks";
import { STATUS_TAREFA, type Cliente, type Doc, type GrupoTarefa } from "@/lib/types";
import { GroupModal, PeopleModal, RemindersModal, TaskModal, usePeople } from "@/components/TaskModals";
import AgentButton from "@/components/AgentButton";
import { Avatar, Bar, Confirm, Empty, Seg, errMsg, useToast } from "@/components/ui";

interface Notif { tipo: string; texto: string; em: string; agente?: string; clienteId?: string; lidaPor?: string[] }

/** Página "Tarefas & rotina". Com `clienteId`, vira o conteúdo da aba Tarefas dentro do cliente. */
export default function Tasks({ clienteId }: { clienteId?: string }) {
  const params = useParams();
  const clientId = clienteId ?? params.clientId;
  const naAba = !!clienteId;
  const { me } = useAuth();
  const toast = useToast();
  const { ativos: clientes } = useClientes();
  const { items: todas, loading } = useTarefas();
  const { items: grupos, loading: lg } = useDocs<GrupoTarefa>("grupos_tarefa");
  const { items: notifs } = useDocs<Notif>("notificacoes");
  const pessoas = usePeople();
  const [mes, setMes] = useState(thisMonth());
  const [q, setQ] = useState(""); const [fs, setFs] = useState(""); const [fp, setFp] = useState(""); const [fd, setFd] = useState("");
  const [qArea, setQArea] = useState("");
  const [sel, setSel] = useState<string[]>([]);
  const [modal, setModal] = useState<null | { t?: Doc<TarefaMensal>; grupoId?: string }>(null);
  const [mPessoas, setMPessoas] = useState(false); const [mLemb, setMLemb] = useState(false); const [mGrupo, setMGrupo] = useState(false);
  const [fechados, setFechados] = useState<string[]>([]);
  const [caixa, setCaixa] = useState<"tudo" | "nao">("tudo");
  const [arqArea, setArqArea] = useState<Doc<Cliente> | null>(null);
  const criou = useRef(false);

  useEffect(() => {
    if (lg || grupos.length || criou.current) return;
    criou.current = true;
    saveDoc<GrupoTarefa>("grupos_tarefa", { nome: "Escopo principal", frequencia: "pontual", cor: "#6a45c9" }, "escopo-principal");
    saveDoc<GrupoTarefa>("grupos_tarefa", { nome: "Tarefas recorrentes", frequencia: "mensal", cor: "#c98a12" }, "tarefas-recorrentes");
  }, [lg, grupos.length]);

  const cliente = clientes.find((c) => c.id === clientId);
  const base = todas.filter((t) => !clientId || t.clienteId === clientId) as Doc<TarefaMensal>[];
  const doMes = base.map((t) => naCompetencia(t, mes)).filter(Boolean) as Doc<TarefaMensal>[];
  const hoje = today();
  const atrasadas = doMes.filter((t) => t.status !== "Concluída" && t.data && t.data < hoje);
  const paraHoje = doMes.filter((t) => t.status !== "Concluída" && t.data === hoje);
  const prox7 = doMes.filter((t) => t.status !== "Concluída" && t.data && t.data > hoje && t.data <= addDays(hoje, 7));
  const list = useMemo(() => doMes
    .filter((t) => !q || `${t.titulo} ${t.entrega?.resumo ?? ""} ${t.pessoas.map((p) => pessoas.find((x) => x.id === p)?.nome).join(" ")}`.toLowerCase().includes(q.toLowerCase()))
    .filter((t) => !fs || t.status === fs).filter((t) => !fp || t.pessoas.includes(fp))
    .filter((t) => !fd || (fd === "atrasadas" ? atrasadas.includes(t) : fd === "hoje" ? paraHoje.includes(t) : fd === "7" ? prox7.includes(t) : !t.data))
    .sort((a, b) => (a.data ?? "9").localeCompare(b.data ?? "9")), [doMes, q, fs, fp, fd, pessoas]); // eslint-disable-line react-hooks/exhaustive-deps
  const gruposVis = grupos.filter((g) => !clientId || !g.clienteId || g.clienteId === clientId).sort((a, b) => (a.frequencia === "pontual" ? -1 : 1) - (b.frequencia === "pontual" ? -1 : 1));
  const minhasNotifs = notifs.filter((n) => !clientId || n.clienteId === clientId).sort((a, b) => b.em.localeCompare(a.em)).slice(0, 300);
  const naoLidas = minhasNotifs.filter((n) => !n.lidaPor?.includes(me?.id ?? ""));

  const marcarLidas = async (ns: Doc<Notif>[]) => { for (const n of ns) await patchDoc<Notif>("notificacoes", n.id, { lidaPor: [...(n.lidaPor ?? []), me?.id ?? ""] }); };
  const concluirSel = async () => {
    try { for (const id of sel) { const t = doMes.find((x) => x.id === id); if (t) await setStatus(t, "Concluída", mes); } toast(`${sel.length} entrega(s) concluída(s).`); setSel([]); } catch (e) { toast(errMsg(e)); }
  };
  const inline = async (t: Doc<TarefaMensal>, patch: Partial<TarefaMensal>) => { try { await patchDoc<TarefaMensal>("tarefas", t.id, patch); } catch (e) { toast(errMsg(e)); } };

  const corpo = (
    <>
      {naAba ? null : cliente ? (
        <>
          <Link to="/tarefas" className="row small" style={{ fontWeight: 600, textDecoration: "none" }}><ArrowLeft size={14} />Todas as áreas de trabalho</Link>
          <section className="card row" style={{ flexDirection: "row" }}>
            <Avatar name={cliente.nome} color={cliente.cor} photo={cliente.fotoId} size={48} square />
            <div className="grow"><p className="eb">ÁREA DE TRABALHO DO CLIENTE</p><h1 className="h2" style={{ fontSize: 28 }}>{cliente.nome}.</h1><span className="small muted">{[cliente.segmento, cliente.servicos?.join(", ")].filter(Boolean).join(" · ")}</span></div>
            <Link className="btn" to={`/clientes/${cliente.id}`}>Perfil do cliente</Link>
            <button className="btn danger" onClick={() => setArqArea(cliente)}>Arquivar área</button>
          </section>
        </>
      ) : (
        <section className="page-head">
          <div className="grow"><p className="eb">UM BOM PROCESSO FAZ A CRIAÇÃO FLUIR</p><h1 className="h1">Tarefas & rotina.</h1><p className="muted" style={{ margin: 0 }}>Cada cliente no centro. Cada entrega no seu tempo. O Gerente de projetos aponta o que está parado.</p></div>
          <AgentButton className="btn" agente="gerente" acao="planejar_semana" clienteId={null} entrada={() => ({ tarefas_abertas: doMes.filter((t) => t.status !== "Concluída").map((t) => ({ titulo: t.titulo, cliente: clientes.find((c) => c.id === t.clienteId)?.nome, data: t.data, status: t.status })) })}>Planejar a semana</AgentButton>
        </section>
      )}

      <section className="grid g4">
        {([["atrasadas", atrasadas.length, "Atrasadas", "Resgate: a energia do cliente volta", "bad"], ["hoje", paraHoje.length, "Para hoje", "Entregas do dia", ""], ["7", prox7.length, "Próximos 7 dias", "No radar", ""]] as const).map(([k, n, t, d, tone]) => (
          <button key={k} className="card" aria-pressed={fd === k} onClick={() => setFd(fd === k ? "" : k)} style={{ textAlign: "left", cursor: "pointer", gap: 4, borderColor: fd === k ? "var(--violet)" : tone ? "#f1c9c4" : undefined, background: tone && n ? "#fdf3f1" : undefined }}>
            <span style={{ fontSize: 30, fontWeight: 700, color: tone && n ? "var(--danger)" : undefined }}>{n}</span><b>{t}</b><span className="small muted">{d}</span></button>))}
        <div className="card dark" style={{ gap: 4 }}><span className="eb">ENTREGAS DO MÊS</span><span style={{ fontSize: 30, fontWeight: 700, color: "var(--amber-light)" }}>{doMes.filter((t) => t.status === "Concluída").length}/{doMes.length}</span><Bar pct={doMes.length ? (doMes.filter((t) => t.status === "Concluída").length / doMes.length) * 100 : 0} color="var(--amber)" /></div>
      </section>

      {!clientId && (
        <section className="card">
          <div className="row"><div className="grow"><p className="eb">CADA MARCA TEM SEU PRÓPRIO ESPAÇO</p><h2 className="h2">Áreas de trabalho <span className="muted">{clientes.filter((c) => !c.areaArquivada).length}</span></h2><span className="small muted">Escolha um cliente para montar o escopo e a rotina de entregas.</span></div>
            <input className="in" style={{ width: 280 }} aria-label="Buscar área de trabalho" placeholder="Buscar cliente ou serviço…" value={qArea} onChange={(e) => setQArea(e.target.value)} /></div>
          <div className="grid g4">
            {clientes.filter((c) => !c.areaArquivada).filter((c) => !qArea || `${c.nome} ${c.servicos?.join(" ")}`.toLowerCase().includes(qArea.toLowerCase())).map((c) => {
              const ct = (todas as Doc<TarefaMensal>[]).filter((t) => t.clienteId === c.id).map((t) => naCompetencia(t, mes)).filter(Boolean) as Doc<TarefaMensal>[];
              const ok = ct.filter((t) => t.status === "Concluída").length;
              return (
                <Link key={c.id} to={`/tarefas/${c.id}`} className="col" style={{ border: "1px solid var(--line)", borderRadius: 16, padding: 14, textDecoration: "none", color: "var(--text)" }}>
                  <div className="row nowrap"><Avatar name={c.nome} color={c.cor} photo={c.fotoId} size={36} square /><div className="grow"><b style={{ fontSize: 14 }}>{c.nome}</b><div className="small muted">{c.segmento} · {c.tipo}</div></div></div>
                  <Bar pct={ct.length ? (ok / ct.length) * 100 : 0} color="var(--ok)" />
                  <div className="row small muted" style={{ justifyContent: "space-between" }}><span>{ok} de {ct.length} entregas concluídas</span><span style={{ color: "var(--violet-ink)", fontWeight: 600 }}>Ver grupos & tarefas</span></div>
                </Link>);
            })}
          </div>
        </section>
      )}

      <section className="card">
        <div className="row">
          <div className="grow"><p className="eb">{clientId ? "SEU ESCOPO, DO SEU JEITO" : "O QUE MOVE SEUS PROJETOS"}</p><h2 className="h2">{clientId ? "Entregas & rotina" : "Entregas em tabela"}</h2></div>
          <button className="btn" onClick={() => setMPessoas(true)}>Pessoas</button><button className="btn" onClick={() => setMLemb(true)}>Lembretes</button><button className="btn" onClick={() => setMGrupo(true)}>Novo grupo</button>
          <button className="btn primary" onClick={() => setModal({})}><Plus size={16} />Nova tarefa</button>
        </div>
        <div className="row">
          <button className="btn icon" aria-label="Mês anterior" onClick={() => setMes(addMonths(mes, -1))}>‹</button>
          <input className="in" type="month" aria-label="Competência das tarefas" style={{ width: 170 }} value={mes} onChange={(e) => e.target.value && setMes(e.target.value)} />
          <button className="btn icon" aria-label="Próximo mês" onClick={() => setMes(addMonths(mes, 1))}>›</button>
          <button className="btn" onClick={() => setMes(thisMonth())}>Mês atual</button>
          <button className="btn" onClick={() => baixarIcs(icsFrom(base, grupos), `lembretes-${cliente ? cliente.nome : "spectra"}.ics`)}><Download size={16} />Exportar lembretes</button>
        </div>
        <div className="row">
          <input className="in" style={{ flex: "1 1 240px", width: "auto" }} aria-label="Buscar tarefas" placeholder="Buscar tarefa, resumo ou pessoa…" value={q} onChange={(e) => setQ(e.target.value)} />
          <select className="sel" style={{ width: 170 }} aria-label="Filtrar status" value={fs} onChange={(e) => setFs(e.target.value)}><option value="">Todos os status</option>{STATUS_TAREFA.map((s) => <option key={s}>{s}</option>)}</select>
          <select className="sel" style={{ width: 180 }} aria-label="Filtrar pessoa" value={fp} onChange={(e) => setFp(e.target.value)}><option value="">Todas as pessoas</option>{pessoas.map((p) => <option key={p.id} value={p.id}>{p.nome}</option>)}</select>
          <select className="sel" style={{ width: 170 }} aria-label="Filtrar data" value={fd} onChange={(e) => setFd(e.target.value)}><option value="">Todos os prazos</option><option value="atrasadas">Atrasadas</option><option value="hoje">Para hoje</option><option value="7">Próximos 7 dias</option><option value="sem">Sem data</option></select>
          {(q || fs || fp || fd) && <button className="btn" onClick={() => { setQ(""); setFs(""); setFp(""); setFd(""); }}>Limpar</button>}
        </div>
        {sel.length > 0 && <div className="bulkbar"><span className="grow">{sel.length} entrega(s) selecionada(s)</span><button className="btn amber" onClick={concluirSel}>Marcar como concluídas</button><button className="btn ghost" style={{ color: "#fff", borderColor: "#4a4460" }} onClick={() => setSel([])}>Limpar seleção</button></div>}

        {loading ? <div className="loading">Carregando…</div> : gruposVis.map((g) => {
          const doGrupo = list.filter((t) => t.grupoId === g.id || (!grupos.some((x) => x.id === t.grupoId) && g.frequencia === "pontual" && g.id === gruposVis[0]?.id));
          const fechado = fechados.includes(g.id);
          const ok = doGrupo.filter((t) => t.status === "Concluída").length;
          return (
            <div key={g.id} style={{ border: "1px solid var(--line)", borderRadius: 16, overflow: "hidden" }}>
              <div className="row" style={{ padding: "10px 14px", background: "var(--soft)" }}>
                <input type="checkbox" aria-label={`Selecionar tarefas de ${g.nome}`} checked={!!doGrupo.length && doGrupo.every((t) => sel.includes(t.id))} onChange={(e) => setSel(e.target.checked ? [...new Set([...sel, ...doGrupo.map((t) => t.id)])] : sel.filter((x) => !doGrupo.some((t) => t.id === x)))} />
                <button aria-expanded={!fechado} onClick={() => setFechados(fechado ? fechados.filter((x) => x !== g.id) : [...fechados, g.id])} className="row nowrap" style={{ border: 0, background: "none", cursor: "pointer", fontWeight: 700, letterSpacing: ".1em", fontSize: 13 }}><span className="dot" style={{ background: g.cor, borderRadius: 3 }} />{g.nome.toUpperCase()} <span className="muted">{doGrupo.length}</span></button>
                <span className="small muted">{g.frequencia === "mensal" ? "Uma entrega por mês" : "Tarefas pontuais"}</span>
                <Bar pct={doGrupo.length ? (ok / doGrupo.length) * 100 : 0} style={{ flex: "1 1 80px" }} />
                <button className="btn sm" onClick={() => setModal({ grupoId: g.id })}><Plus size={14} />Adicionar tarefa</button>
              </div>
              {!fechado && (doGrupo.length ? (
                <div style={{ overflowX: "auto" }}><table className="tbl" style={{ minWidth: 880 }}>
                  <thead><tr><th scope="col" style={{ width: "4%" }}><br /></th><th scope="col" style={{ width: "30%" }}>Título</th><th scope="col" style={{ width: "15%" }}>Status</th><th scope="col" style={{ width: "15%" }}>Pessoas</th><th scope="col" style={{ width: "13%" }}>Data</th>{!naAba && <th scope="col" style={{ width: "14%" }}>Cliente</th>}<th scope="col" style={{ width: "9%" }}>Entrega</th></tr></thead>
                  <tbody>{doGrupo.map((t) => {
                    const late = t.status !== "Concluída" && t.data && t.data < hoje;
                    return (
                      <tr key={t.id}>
                        <td><input type="checkbox" aria-label={`Selecionar ${t.titulo}`} checked={sel.includes(t.id)} onChange={(e) => setSel(e.target.checked ? [...sel, t.id] : sel.filter((x) => x !== t.id))} /></td>
                        <th scope="row" style={{ textAlign: "left" }}><button onClick={() => setModal({ t })} style={{ border: 0, background: "none", padding: 0, cursor: "pointer", textAlign: "left", fontWeight: 600 }}>{t.titulo}</button>
                          {late && t.data!.slice(0, 7) < mes && <div className="small" style={{ color: "var(--danger)" }}>Pendência de {fmtMonth(t.data!.slice(0, 7))}</div>}</th>
                        <td><select className="sel" style={{ minHeight: 34, background: t.status === "Concluída" ? "var(--ok-soft)" : undefined }} aria-label={`Status de ${t.titulo}`} value={t.status} onChange={(e) => setStatus(t, e.target.value as TarefaMensal["status"], mes)}>{STATUS_TAREFA.map((s) => <option key={s}>{s}</option>)}</select></td>
                        <td><div className="row nowrap" style={{ gap: 0 }}>{t.pessoas.map((p) => <span key={p} title={pessoas.find((x) => x.id === p)?.nome} style={{ marginLeft: -6, border: "2px solid #fff", borderRadius: "50%", display: "inline-flex" }}><Avatar name={pessoas.find((x) => x.id === p)?.nome} size={26} /></span>)}</div></td>
                        <td>{t.recorrencia ? <span className="small">{fmtDay(t.data)}</span> : <input className="in" type="date" aria-label={`Data de ${t.titulo}`} style={{ minHeight: 34, color: late ? "var(--danger)" : undefined }} value={t.data ?? ""} onChange={(e) => inline(t, { data: e.target.value })} />}</td>
                        {!naAba && <td><select className="sel" style={{ minHeight: 34 }} aria-label={`Cliente de ${t.titulo}`} value={t.clienteId} onChange={(e) => inline(t, { clienteId: e.target.value })}>{clientes.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}</select></td>}
                        <td><button className="btn sm" onClick={() => setModal({ t })}>{t.entrega?.arquivos.length ? `${t.entrega.arquivos.length} arquivo(s)` : "Anexar"}</button></td>
                      </tr>);
                  })}</tbody></table></div>
              ) : <div className="row" style={{ padding: 18 }}><span className="grow muted">Sua base está pronta. Adicione a primeira tarefa.</span><button className="btn dark" onClick={() => setModal({ grupoId: g.id })}>Criar tarefa</button></div>)}
            </div>);
        })}
        <div className="row"><button className="btn" onClick={() => setModal({})}><Plus size={16} />Nova tarefa</button><button className="btn" onClick={() => setMGrupo(true)}><Plus size={16} />Adicionar grupo</button>
          <span className="grow small muted" style={{ textAlign: "right" }}>Recorrentes têm status e materiais independentes a cada mês · Horários em Brasília · {fmtMonth(mes)}</span></div>
      </section>

      <section className="card" id="caixa">
        <div className="row"><div className="grow"><p className="eb">CAIXA DE ENTRADA</p><h2 className="h2">Lembretes e atualizações dos projetos</h2></div>
          <Seg label="Filtro da caixa" value={caixa} onChange={setCaixa} options={[{ k: "tudo", n: "Tudo" }, { k: "nao", n: `Não lidos ${naoLidas.length}` }]} />
          <button className="btn" onClick={() => marcarLidas(naoLidas)} disabled={!naoLidas.length}><CheckCheck size={16} />Marcar todas como lidas</button></div>
        <div className="row small" style={{ background: "var(--violet-soft)", color: "var(--violet-dark)", borderRadius: 12, padding: "10px 14px" }}><Bell size={16} /><span className="grow">Agentes avisam aqui o que fizeram sozinhos. A caixa atualiza enquanto você usa a plataforma; para alertas fora dela, importe as tarefas no seu calendário.</span><button className="btn sm" onClick={() => setMLemb(true)}>Como receber</button></div>
        {(caixa === "nao" ? naoLidas : minhasNotifs).slice(0, 50).map((n) => {
          const lida = n.lidaPor?.includes(me?.id ?? "");
          return (
            <button key={n.id} className="list-row" onClick={() => !lida && marcarLidas([n])} style={{ border: 0, borderTop: "1px solid var(--line-2)", background: "none", textAlign: "left", cursor: "pointer" }}>
              <div className="grow"><b>{n.texto}</b><div className="small muted">{clientes.find((c) => c.id === n.clienteId)?.nome ?? "Geral"} · {n.agente ?? "Spectra"} · {fmtDateTime(n.em)}</div></div>
              {!lida && <span className="dot" style={{ background: "var(--violet)" }} aria-label="Não lida" />}
            </button>);
        })}
        {!minhasNotifs.length && <Empty title="Caixa vazia.">Avisos dos agentes e lembretes aparecem aqui.</Empty>}
        <span className="small muted">Últimas 300 atualizações. Leituras individuais para cada conta.</span>
      </section>

      {modal && <TaskModal tarefa={modal.t} grupos={gruposVis.length ? gruposVis : grupos} mes={mes} clienteFixo={clientId} onClose={() => setModal(null)} key={modal.t?.id ?? modal.grupoId ?? "novo"} />}
      {mPessoas && <PeopleModal onClose={() => setMPessoas(false)} />}
      {mLemb && <RemindersModal tarefas={base} grupos={grupos} onClose={() => setMLemb(false)} />}
      {mGrupo && <GroupModal clienteFixo={clientId} onClose={() => setMGrupo(false)} />}
      {arqArea && <Confirm text={`Arquivar a área de trabalho de ${arqArea.nome}?`} yes="Arquivar área" onNo={() => setArqArea(null)}
        onYes={async () => { await patchDoc<Cliente>("clientes", arqArea.id, { areaArquivada: true }); setArqArea(null); toast("Área arquivada."); }} />}
    </>
  );
  return naAba ? corpo : <main className="main">{corpo}</main>;
}
