import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { AlarmClock, ArrowLeft, Bell, CalendarClock, CalendarOff, CalendarPlus, CheckCheck, ChevronDown, ChevronLeft, ChevronRight, Download, FolderPlus, Inbox, ListChecks, Paperclip, Plus, Repeat, Search, Sun, UserPlus, Users } from "lucide-react";
import { patchDoc, saveDoc, useDocs } from "@/lib/db";
import { useAuth } from "@/lib/auth";
import { useClientes, useTarefas } from "@/lib/hooks";
import { MESES, MESES_CURTOS, addDays, addMonths, fmtDateTime, fmtMonth, parseDay, plural, thisMonth, today } from "@/lib/format";
import { baixarIcs, icsFrom, naCompetencia, setStatus, type TarefaMensal } from "@/lib/tasks";
import { STATUS_TAREFA, type Cliente, type Doc, type GrupoTarefa } from "@/lib/types";
import { GroupModal, PeopleModal, RemindersModal, TaskModal, usePeople } from "@/components/TaskModals";
import AgentButton from "@/components/AgentButton";
import { Avatar, Bar, Confirm, Empty, Seg, errMsg, useToast } from "@/components/ui";

interface Notif { tipo: string; texto: string; em: string; agente?: string; clienteId?: string; lidaPor?: string[] }

/** Quando a tarefa vence, em palavras. A cor de cada tom vem de `data-prazo` no app.css. */
function prazoDe(t: TarefaMensal, hoje: string): { tom: string; texto: string } | null {
  if (t.status === "Concluída") return { tom: "ok", texto: "Entregue" };
  if (!t.data) return null;
  const n = Math.round((parseDay(t.data).getTime() - parseDay(hoje).getTime()) / 864e5);
  if (n < 0) return { tom: "atrasadas", texto: `Atrasada há ${plural(-n, "dia", "dias")}` };
  if (n === 0) return { tom: "hoje", texto: "Para hoje" };
  return n <= 7 ? { tom: "7", texto: n === 1 ? "Amanhã" : `Em ${n} dias` } : null;
}

/** O dia da entrega. Nas pontuais, tocar nele abre o calendário para trocar a data. */
function Dia({ t, tom, onData }: { t: Doc<TarefaMensal>; tom?: string; onData: (d: string) => void }) {
  const dentro = t.data ? <><b>{Number(t.data.slice(8))}</b><small>{MESES_CURTOS[Number(t.data.slice(5, 7)) - 1].replace(".", "")}</small></> : <><CalendarPlus size={18} aria-hidden="true" /><small>Data</small></>;
  if (t.recorrencia) return <span className="tk-dia" data-prazo={tom}>{dentro}</span>;
  return <label className="tk-dia troca" data-prazo={tom} data-vazio={!t.data} title="Trocar a data">{dentro}
    <input type="date" aria-label={`Data de ${t.titulo}`} value={t.data ?? ""} onClick={(e) => { try { e.currentTarget.showPicker(); } catch { /* o navegador abre do jeito dele */ } }} onChange={(e) => onData(e.target.value)} /></label>;
}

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
  const semData = doMes.filter((t) => t.status !== "Concluída" && !t.data);
  const feitas = doMes.filter((t) => t.status === "Concluída").length;
  const [ano, nMes] = mes.split("-").map(Number);
  const filtrando = !!(q || fs || fp || fd);
  const list = useMemo(() => doMes
    .filter((t) => !q || `${t.titulo} ${t.entrega?.resumo ?? ""} ${t.pessoas.map((p) => pessoas.find((x) => x.id === p)?.nome).join(" ")}`.toLowerCase().includes(q.toLowerCase()))
    .filter((t) => !fs || t.status === fs).filter((t) => !fp || t.pessoas.includes(fp))
    .filter((t) => !fd || (fd === "atrasadas" ? atrasadas.includes(t) : fd === "hoje" ? paraHoje.includes(t) : fd === "7" ? prox7.includes(t) : semData.includes(t)))
    .sort((a, b) => (a.data ?? "9").localeCompare(b.data ?? "9")), [doMes, q, fs, fp, fd, pessoas]); // eslint-disable-line react-hooks/exhaustive-deps
  const gruposVis = grupos.filter((g) => !clientId || !g.clienteId || g.clienteId === clientId).sort((a, b) => (a.frequencia === "pontual" ? -1 : 1) - (b.frequencia === "pontual" ? -1 : 1));
  const minhasNotifs = notifs.filter((n) => !clientId || n.clienteId === clientId).sort((a, b) => b.em.localeCompare(a.em)).slice(0, 300);
  const naoLidas = minhasNotifs.filter((n) => !n.lidaPor?.includes(me?.id ?? ""));

  const avisos = caixa === "nao" ? naoLidas : minhasNotifs;
  const limpar = () => { setQ(""); setFs(""); setFp(""); setFd(""); };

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

      <div className="ct">
      <section className="card ct-topo">
        <div className="ct-linha">
          <div className="ct-mes">
            <button aria-label="Mês anterior" onClick={() => setMes(addMonths(mes, -1))}><ChevronLeft size={20} /></button>
            <select aria-label="Mês das tarefas" value={nMes} onChange={(e) => setMes(`${ano}-${e.target.value.padStart(2, "0")}`)}>{MESES.map((n, i) => <option key={n} value={i + 1}>{n[0].toUpperCase() + n.slice(1)}</option>)}</select>
            <select aria-label="Ano das tarefas" value={ano} onChange={(e) => setMes(`${e.target.value}-${String(nMes).padStart(2, "0")}`)}>{Array.from({ length: 19 }, (_, i) => 2024 + i).map((x) => <option key={x}>{x}</option>)}</select>
            <button aria-label="Próximo mês" onClick={() => setMes(addMonths(mes, 1))}><ChevronRight size={20} /></button>
          </div>
          <button className="btn ct-hoje" onClick={() => setMes(thisMonth())}>Hoje</button>
          <div className="ct-acoes"><button className="btn primary" onClick={() => setModal({})}><Plus size={17} />Nova tarefa</button></div>
        </div>
        <div className="ct-sits tk-prazos" role="group" aria-label="Filtrar por prazo">
          {([["atrasadas", atrasadas.length, "Atrasadas", AlarmClock], ["hoje", paraHoje.length, "Para hoje", Sun], ["7", prox7.length, "Próximos 7 dias", CalendarClock], ["sem", semData.length, "Sem data", CalendarOff]] as const).map(([k, n, t, I]) => (
            <button key={k} data-prazo={k} data-zero={!n} aria-pressed={fd === k} onClick={() => setFd(fd === k ? "" : k)}><i><I size={17} aria-hidden="true" /></i><b>{n}</b><span>{t}</span></button>))}
        </div>
        <div className="ct-progresso"><span>Entregas do mês</span><Bar pct={doMes.length ? (feitas / doMes.length) * 100 : 0} color="var(--ok)" /><b>{feitas} de {doMes.length}</b></div>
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

      <section className="card ct-barra tk-barra">
        <div className="ct-linha"><h3>{clientId ? "Entregas & rotina" : "Entregas de todos os clientes"}</h3>
          <div className="tk-ferramentas"><button className="btn" onClick={() => setMPessoas(true)}><Users size={16} />Pessoas</button><button className="btn" onClick={() => setMLemb(true)}><Bell size={16} />Lembretes</button>
            <button className="btn" onClick={() => baixarIcs(icsFrom(base, grupos), `lembretes-${cliente ? cliente.nome : "spectra"}.ics`)}><Download size={16} />Exportar lembretes</button></div></div>
        <div className="ct-filtros">
          <label className="ct-busca"><Search size={16} aria-hidden="true" /><input className="in" aria-label="Buscar tarefas" placeholder="Buscar tarefa, resumo ou pessoa…" value={q} onChange={(e) => setQ(e.target.value)} /></label>
          <select className={`sel ${fs ? "on" : ""}`} aria-label="Filtrar status" value={fs} onChange={(e) => setFs(e.target.value)}><option value="">Todos os status</option>{STATUS_TAREFA.map((s) => <option key={s}>{s}</option>)}</select>
          <select className={`sel ${fp ? "on" : ""}`} aria-label="Filtrar pessoa" value={fp} onChange={(e) => setFp(e.target.value)}><option value="">Todas as pessoas</option>{pessoas.map((p) => <option key={p.id} value={p.id}>{p.nome}</option>)}</select>
          {filtrando && <button className="btn" onClick={limpar}>Limpar</button>}
        </div>
      </section>

      {sel.length > 0 && <div className="bulkbar tk-lote"><span className="grow">{plural(sel.length, "entrega selecionada", "entregas selecionadas")}</span><button className="btn amber" onClick={concluirSel}>Marcar como concluídas</button><button className="btn ghost" onClick={() => setSel([])}>Limpar seleção</button></div>}

      {loading ? <div className="loading">Carregando…</div> : filtrando && !list.length ? <Empty title="Nenhuma tarefa com esses filtros." action={<button className="btn" onClick={limpar}>Ver todas</button>}>Tente outra palavra, pessoa ou prazo.</Empty> : gruposVis.map((g) => {
        const doGrupo = list.filter((t) => t.grupoId === g.id || (!grupos.some((x) => x.id === t.grupoId) && g.frequencia === "pontual" && g.id === gruposVis[0]?.id));
        if (filtrando && !doGrupo.length) return null;
        const fechado = fechados.includes(g.id), mensal = g.frequencia === "mensal", Ic = mensal ? Repeat : ListChecks;
        const ok = doGrupo.filter((t) => t.status === "Concluída").length;
        return (
          <section key={g.id} className="card tk-grupo" aria-label={g.nome} style={{ "--g": g.cor } as React.CSSProperties}>
            <header>
              {!!doGrupo.length && <label className="tk-check"><input type="checkbox" aria-label={`Selecionar tarefas de ${g.nome}`} checked={doGrupo.every((t) => sel.includes(t.id))} onChange={(e) => setSel(e.target.checked ? [...new Set([...sel, ...doGrupo.map((t) => t.id)])] : sel.filter((x) => !doGrupo.some((t) => t.id === x)))} /></label>}
              <button className="tk-abrir" aria-expanded={!fechado} onClick={() => setFechados(fechado ? fechados.filter((x) => x !== g.id) : [...fechados, g.id])}>
                <i><Ic size={20} aria-hidden="true" /></i><span><b>{g.nome}<ChevronDown size={17} aria-hidden="true" /></b><small>{mensal ? "Uma entrega por mês" : "Tarefas pontuais"}</small></span></button>
              {!!doGrupo.length && <div className="tk-andamento"><Bar pct={(ok / doGrupo.length) * 100} color="var(--ok)" /><span>{ok} de {plural(doGrupo.length, "entregue", "entregues")}</span></div>}
              <button className="btn suave" onClick={() => setModal({ grupoId: g.id })}><Plus size={16} />Adicionar tarefa</button>
            </header>
            {!fechado && !!doGrupo.length && <ul>{doGrupo.map((t) => {
              const prazo = prazoDe(t, hoje), anexos = t.entrega?.arquivos.length ?? 0;
              return (
                <li key={t.id} data-feita={t.status === "Concluída"} data-sel={sel.includes(t.id)}>
                  <label className="tk-check"><input type="checkbox" aria-label={`Selecionar ${t.titulo}`} checked={sel.includes(t.id)} onChange={(e) => setSel(e.target.checked ? [...sel, t.id] : sel.filter((x) => x !== t.id))} /></label>
                  <Dia t={t} tom={prazo?.tom} onData={(data) => inline(t, { data })} />
                  <div className="tk-tit"><button onClick={() => setModal({ t })}>{t.titulo}</button>
                    <div>{prazo && <span data-prazo={prazo.tom}>{prazo.texto}</span>}{t.hora && <span>{t.hora}</span>}{t.recorrencia && <span><Repeat size={12} aria-hidden="true" />Todo mês</span>}{!prazo && !t.data && <span>Sem data</span>}
                      {!naAba && <select aria-label={`Cliente de ${t.titulo}`} value={t.clienteId} onChange={(e) => inline(t, { clienteId: e.target.value })}>{clientes.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}</select>}</div></div>
                  <div className="tk-pessoas">{t.pessoas.length ? t.pessoas.map((p) => { const nome = pessoas.find((x) => x.id === p)?.nome; return <span key={p} title={nome} role="img" aria-label={nome ?? "Pessoa removida"}><Avatar name={nome} size={30} /></span>; })
                    : <button aria-label={`Escolher responsável de ${t.titulo}`} title="Escolher responsável" onClick={() => setModal({ t })}><UserPlus size={15} aria-hidden="true" /></button>}</div>
                  <span className="tk-status" data-st={t.status}><select aria-label={`Status de ${t.titulo}`} value={t.status} onChange={(e) => setStatus(t, e.target.value as TarefaMensal["status"], mes)}>{STATUS_TAREFA.map((s) => <option key={s}>{s}</option>)}</select><ChevronDown size={15} aria-hidden="true" /></span>
                  <button className={`btn sm tk-anexo ${anexos ? "suave" : ""}`} onClick={() => setModal({ t })}><Paperclip size={14} aria-hidden="true" />{anexos ? plural(anexos, "arquivo", "arquivos") : "Anexar"}</button>
                </li>);
            })}</ul>}
            {!fechado && !doGrupo.length && <button className="ct-add" onClick={() => setModal({ grupoId: g.id })}><span>{mensal ? "O que se repete todo mês entra aqui." : "Nada por aqui neste mês."}</span><b><Plus size={15} aria-hidden="true" />Criar tarefa</b></button>}
          </section>);
      })}
      <button className="ct-add" onClick={() => setMGrupo(true)}><b><FolderPlus size={16} aria-hidden="true" />Novo grupo</b></button>
      <span className="small muted">Recorrentes têm status e materiais independentes a cada mês · Horários em Brasília · {fmtMonth(mes)}</span>

      <section className="card tk-caixa" id="caixa">
        <header><i><Inbox size={20} aria-hidden="true" /></i><div><h3>Caixa de entrada</h3><p>Lembretes e o que os agentes fizeram sozinhos.</p></div>
          <Seg label="Filtro da caixa" value={caixa} onChange={setCaixa} options={[{ k: "tudo", n: "Tudo" }, { k: "nao", n: `Não lidos ${naoLidas.length}` }]} />
          {!!naoLidas.length && <button className="btn" onClick={() => marcarLidas(naoLidas)}><CheckCheck size={16} />Marcar todas como lidas</button>}</header>
        {!!avisos.length && <ul>{avisos.slice(0, 50).map((n) => {
          const lida = !!n.lidaPor?.includes(me?.id ?? "");
          return <li key={n.id}><button data-lida={lida} onClick={() => !lida && marcarLidas([n])}><i aria-hidden="true" /><span><b>{n.texto}</b><small>{naAba ? "" : `${clientes.find((c) => c.id === n.clienteId)?.nome ?? "Geral"} · `}{n.agente ?? "Spectra"} · {fmtDateTime(n.em)}</small></span>{!lida && <em>Marcar como lida</em>}</button></li>;
        })}</ul>}
        {!avisos.length && <Empty title={minhasNotifs.length ? "Tudo lido." : "Caixa vazia."}>{minhasNotifs.length ? "Nenhum aviso novo por aqui." : "Avisos dos agentes e lembretes aparecem aqui."}</Empty>}
        <p className="tk-dica"><Bell size={15} aria-hidden="true" /><span>A caixa atualiza enquanto você usa a plataforma e guarda as últimas 300 atualizações. Para alertas fora dela, leve as tarefas para o seu calendário.</span><button onClick={() => setMLemb(true)}>Como receber</button></p>
      </section>
      </div>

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
