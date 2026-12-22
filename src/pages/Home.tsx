import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { Bot } from "lucide-react";
import { useAuth } from "@/lib/auth";
import { getDoc, useDocs, patchDoc } from "@/lib/db";
import { useAgentes, useClientes, useExecucoes, useFila, useOportunidades, useTarefas, useXp } from "@/lib/hooks";
import { fmtBRL, fmtDateTime, fmtDay, fmtLongToday, fmtUSD, thisMonth, today } from "@/lib/format";
import { CONQUISTAS, energyColor, levelOf } from "@/lib/game";
import { energyOf, isLate, isOpen, isToday } from "@/lib/metrics";
import { ESTAGIOS, postStatus, type Analise, type Briefing } from "@/lib/types";
import { ACOES } from "@/lib/agents";
import { pode } from "@/lib/acesso";
import DirectorBar from "@/components/DirectorBar";
import { Avatar, Bar, Empty, Ring, Seg, Xp, useToast, errMsg } from "@/components/ui";

export default function Home() {
  const { me, team } = useAuth();
  const toast = useToast();
  const [escopo, setEscopo] = useState<"all" | "mine">("all");
  const [canal, setCanal] = useState<"Todos" | "Feed" | "Stories">("Todos");
  const [jogo, setJogo] = useState({ ranking: true, metaDecisoes: 60 });
  useEffect(() => { getDoc<{ ranking: boolean; metaDecisoes: number }>("config", "jogo").then((d) => d && setJogo((j) => ({ ...j, ...d }))); }, []);
  const { ativos: clientes } = useClientes();
  const { items: opps } = useOportunidades();
  const { items: tarefas } = useTarefas();
  const { posts, cartoes, outras, total: naFila } = useFila();
  const alertas = [...cartoes.flatMap((c) => c.entregas.map((e) => e.a)), ...outras].filter((a) => a.prioridade === "alta").length;
  const { items: briefings } = useDocs<Briefing>("briefings");
  const { items: analises } = useDocs<Analise>("analises");
  const { rows: execs } = useExecucoes(200);
  const { rows: agentes } = useAgentes();
  const { rows: xp } = useXp();

  const minhas = tarefas.filter((t) => escopo === "all" || t.pessoas?.includes(me?.id ?? ""));
  const abertas = minhas.filter(isOpen);
  const atrasadas = abertas.filter(isLate);
  const hoje = abertas.filter(isToday);
  const oppsAbertas = opps.filter((o) => !["ganho", "perdido"].includes(o.estagio));
  const contatos = oppsAbertas.filter((o) => o.proximoPasso && o.proximoPasso <= today());
  const mes = posts.filter((p) => (p.mes ?? p.data?.slice(0, 7)) === thisMonth());
  const mesCanal = mes.filter((p) => canal === "Todos" || p.canal === canal);
  const revisar = mes.filter((p) => ["Em aprovação", "Ajuste"].includes(postStatus(p)));
  const publicados = mesCanal.filter((p) => p.publicacao === "Publicado").length;
  const custoMes = execs.filter((e) => e.criado_em.slice(0, 7) === thisMonth()).reduce((s, e) => s + Number(e.custo_usd), 0);

  const myXp = xp.filter((x) => x.user_id === me?.id);
  const total = myXp.reduce((s, x) => s + x.pontos, 0);
  const lv = levelOf(total);
  const semana = Date.now() - 7 * 864e5;
  const liga = team.filter((p) => p.papel !== "pendente").map((p) => ({ p, pts: xp.filter((x) => x.user_id === p.id && new Date(x.criado_em).getTime() > semana).reduce((s, x) => s + x.pontos, 0) }))
    .sort((a, b) => b.pts - a.pts);
  const posicao = liga.findIndex((l) => l.p.id === me?.id) + 1;
  const decisoesMes = xp.filter((x) => x.criado_em.slice(0, 7) === thisMonth() && ["aprovar", "aprovar_rapido"].includes(x.tipo)).length;

  const prios = [...abertas].sort((a, b) => (a.data ?? "9999").localeCompare(b.data ?? "9999")).slice(0, 6);
  const energia = useMemo(() => clientes.map((c) => ({
    c, ...energyOf(c, tarefas.filter((t) => t.clienteId === c.id), posts.filter((p) => p.clienteId === c.id), briefings.find((b) => b.clienteId === c.id), analises.filter((a) => a.clienteId === c.id)),
  })), [clientes, tarefas, posts, briefings, analises]);

  const missoes = [
    { t: naFila ? (naFila === 1 ? "Decidir o item da fila" : `Decidir os ${naFila} itens da fila`) : "Fila de aprovação zerada", xp: naFila ? `+${naFila * 5} XP` : "Feito", to: "/aprovacoes", pct: naFila ? 0 : 100, d: "Agentes esperando sua decisão" },
    { t: "Ensinar um agente", xp: "+10 XP", to: "/aprovacoes", pct: 0, d: "Peça um ajuste explicando o porquê: vira regra no cérebro da marca" },
    atrasadas.length
      ? { t: (atrasadas.length === 1 ? "Resgatar 1 tarefa atrasada" : `Resgatar ${atrasadas.length} tarefas atrasadas`), xp: "Energia +", to: "/tarefas", pct: 0, d: atrasadas.slice(0, 3).map((t) => t.titulo).join(", ") }
      : { t: oppsAbertas.length ? "Avançar uma oportunidade" : "Abrir uma conexão no CRM", xp: "+15 a +50 XP", to: "/crm", pct: 0, d: `${oppsAbertas.length} oportunidade(s) em aberto` },
  ];

  const concluir = async (id: string) => {
    try { await patchDoc("tarefas", id, { status: "Concluída", concluidaEm: new Date().toISOString() }); toast("Entrega concluída."); }
    catch (e) { toast(errMsg(e)); }
  };

  return (
    <main className="main">
      <section className="card dark" style={{ flexDirection: "row", flexWrap: "wrap", gap: 28, padding: 28, borderRadius: 24 }}>
        <div className="col" style={{ flex: "2 1 420px", gap: 12 }}>
          <p className="eb">SPECTRA / CENTRO DE COMANDO · {fmtLongToday().toUpperCase()} · BRASÍLIA</p>
          <h1 style={{ fontSize: 44, lineHeight: 1.05 }}>Grandes ideias.<br /><span style={{ color: "#c3aef7" }}>Próximos movimentos.</span></h1>
          <p style={{ margin: 0, color: "#d9d4e8" }}>Os agentes trabalham; você decide, ensina e mede o resultado.</p>
          <div className="row"><Link className="btn amber" to="/aprovacoes">Vamos fazer acontecer</Link><Link className="btn ghost" style={{ color: "#fff", borderColor: "#4a4460" }} to="/jogo">Como ganho XP?</Link></div>
        </div>
        <div className="col heroi-nivel" style={{ flex: "1 1 300px", background: "var(--ink-2)", borderRadius: 18, padding: 18 }}>
          <div className="row" style={{ justifyContent: "space-between" }}><b style={{ fontFamily: "var(--f-display)", fontSize: 20 }}>Nível {lv.n} · {lv.nome}</b><span className="small" style={{ color: "var(--on-dark-2)" }}>{total.toLocaleString("pt-BR")}{lv.next ? ` / ${lv.next.min.toLocaleString("pt-BR")}` : ""} XP</span></div>
          <Bar pct={lv.pct} color="linear-gradient(90deg,#8e6bea,#f2b23a)" style={{ height: 12 }} />
          <div className="grid g3" style={{ gap: 8 }}>
            {[[String(new Set(myXp.map((x) => new Date(x.criado_em).toDateString())).size), "dias com XP"], [String(CONQUISTAS.length), "conquistas no jogo"], [posicao ? `${posicao}º` : "–", "na semana"]].map(([v, l]) => (
              <div key={l} style={{ background: "var(--ink-3)", borderRadius: 12, padding: 10 }}><div style={{ fontSize: 22, fontWeight: 700 }}>{v}</div><div className="small" style={{ color: "var(--on-dark-2)" }}>{l}</div></div>
            ))}
          </div>
          <span className="small" style={{ color: "var(--on-dark-2)" }}>Meta da equipe: {jogo.metaDecisoes} decisões no mês · <b style={{ color: "#fff" }}>{decisoesMes}/{jogo.metaDecisoes}</b></span>
        </div>
        {pode(me, "agentes", true) && <DirectorBar />}
      </section>

      <section className="card">
        <div className="row"><div className="grow"><p className="eb">MISSÕES DE HOJE</p><h2 className="h2">Seu dia, com direção.</h2></div>
          <Xp>Combo das 3: +50 XP</Xp>
          <label className="row small muted">Tarefas<select className="sel" style={{ width: 170 }} value={escopo} onChange={(e) => setEscopo(e.target.value as "all" | "mine")}><option value="all">Toda a equipe</option><option value="mine">Minhas tarefas</option></select></label>
        </div>
        <div className="grid g3">
          {missoes.map((m) => (
            <Link key={m.t} to={m.to} style={{ border: "1px solid var(--line)", borderRadius: 16, padding: 16, display: "flex", flexDirection: "column", gap: 10, textDecoration: "none", color: "var(--text)", background: m.pct === 100 ? "#f1f8f4" : "#fff" }}>
              <div className="row nowrap" style={{ justifyContent: "space-between" }}><b>{m.t}</b><Xp>{m.xp}</Xp></div>
              <Bar pct={m.pct} color={m.pct === 100 ? "var(--ok)" : undefined} />
              <span className="small muted">{m.d}</span>
            </Link>
          ))}
        </div>
      </section>

      <section className="grid g5" aria-label="Indicadores">
        {[
          { to: "/aprovacoes", v: naFila, n: "na fila de aprovação", d: `${alertas} com alerta de compliance`, warn: naFila > 0 },
          { to: "/tarefas", v: abertas.length, n: "tarefas a fazer", d: `${atrasadas.length} atrasadas · ${hoje.length} para hoje`, warn: atrasadas.length > 0 },
          { to: "/crm", v: contatos.length, n: "contatos para ativar", d: "Retornos para hoje ou atrasados" },
          { to: "/conteudo", v: revisar.length, n: "conteúdos para revisar", d: "Em aprovação ou ajuste neste mês" },
          { to: "/clientes", v: clientes.filter((c) => c.status === "Ativo").length, n: "clientes ativos", d: `${clientes.filter((c) => c.tipo !== "Pontual").length} com recorrência` },
        ].map((k) => (
          <Link key={k.n} to={k.to} className="card" style={{ textDecoration: "none", color: "var(--text)", gap: 4 }}>
            <span style={{ fontSize: 32, fontWeight: 700, fontFamily: "var(--f-display)" }}>{k.v}</span><b>{k.n}</b>
            <span className="small" style={{ color: k.warn ? "var(--danger)" : "var(--muted)" }}>{k.d}</span>
          </Link>
        ))}
      </section>

      <div className="row" style={{ alignItems: "flex-start", gap: 20 }}>
        <div className="col" style={{ flex: "2 1 520px", gap: 20 }}>
          <section className="card">
            <div className="row"><div className="grow"><p className="eb">AGENTES TRABALHANDO</p><h2 className="h2">O que a equipe de IA fez</h2></div><span className="small muted">Custo do mês: <b>{fmtUSD(custoMes)}</b></span><Link to="/execucoes" className="small" style={{ fontWeight: 600 }}>Abrir</Link></div>
            {execs.slice(0, 5).map((e) => {
              const ag = agentes.find((a) => a.id === e.agente_id);
              return (
                <div key={e.id} className="list-row">
                  <Avatar name={ag?.nome} color={ag?.cor} size={30} />
                  <div className="grow"><b>{ag?.nome ?? e.agente_id}</b> · {ACOES[e.acao] ?? e.acao}<div className="small muted">{clientes.find((c) => c.id === e.cliente_id)?.nome ?? "Geral"} · {fmtDateTime(e.criado_em)}</div></div>
                  <span className={`pill ${e.status === "erro" ? "bad" : e.status === "aguardando_aprovacao" ? "warn" : "ok"}`}>{e.status === "aguardando_aprovacao" ? "Na fila" : e.status === "concluida" ? "Concluída" : e.status === "erro" ? "Erro" : "Executando"}</span>
                </div>
              );
            })}
            {!execs.length && <Empty title="Nenhum agente trabalhou ainda." action={<Link className="btn primary" to="/agentes"><Bot size={16} />Conhecer a equipe de IA</Link>}>Peça o primeiro trabalho na Central de agentes ou ative uma automação.</Empty>}
          </section>

          <section className="card">
            <div className="row"><div className="grow"><p className="eb">FOCO NAS ENTREGAS</p><h2 className="h2">Prioridades da rotina</h2></div><Link to="/tarefas" className="small" style={{ fontWeight: 600 }}>Abrir tarefas</Link></div>
            {prios.map((t) => (
              <div key={t.id} className="list-row">
                <button aria-label={`Concluir ${t.titulo}`} onClick={() => concluir(t.id)} style={{ width: 28, height: 28, borderRadius: "50%", border: "2px solid #cfc8dc", background: "#fff", cursor: "pointer", flex: "none" }} />
                <Link to="/tarefas" className="grow" style={{ textDecoration: "none", color: "var(--text)" }}><b>{t.titulo}</b><div className="small muted">{clientes.find((c) => c.id === t.clienteId)?.nome ?? ""} · {t.status}</div></Link>
                <span className={isLate(t) ? "pill bad" : "small muted"}>{fmtDay(t.data)}</span>
              </div>
            ))}
            {!prios.length && <Empty title="Nada pendente." />}
            <p className="small muted" style={{ margin: 0 }}>Pendências anteriores + competência atual · {minhas.filter((t) => t.status === "Concluída" && t.concluidaEm?.slice(0, 7) === thisMonth()).length} entregas concluídas no mês</p>
          </section>

          <div className="grid g2">
            <section className="card">
              <div className="row"><div className="grow"><p className="eb">PULSO COMERCIAL</p><h2 className="h2">O caminho das oportunidades</h2></div><Link to="/crm" className="small" style={{ fontWeight: 600 }}>Abrir</Link></div>
              <div><span style={{ fontSize: 30, fontWeight: 700, fontFamily: "var(--f-display)" }}>{fmtBRL(oppsAbertas.reduce((s, o) => s + (Number(o.valor) || 0), 0))}</span><div className="small muted">valor negociado em aberto</div></div>
              {ESTAGIOS.map((s) => { const n = oppsAbertas.filter((o) => o.estagio === s.k).length; return (
                <div key={s.k} className="row nowrap small"><span style={{ width: 120 }}>{s.n}</span><Bar pct={oppsAbertas.length ? (n / oppsAbertas.length) * 100 : 0} style={{ flex: 1 }} /><b style={{ width: 18, textAlign: "right" }}>{n}</b></div>); })}
            </section>
            <section className="card">
              <div className="row"><div className="grow"><p className="eb">SEU PRÓXIMO CONTATO</p><h2 className="h2">Conversas que movem</h2></div><Link to="/crm" className="small" style={{ fontWeight: 600 }}>Abrir</Link></div>
              {contatos.slice(0, 4).map((o) => <div key={o.id} className="list-row"><div className="grow"><b>{o.nome}</b><div className="small muted">{o.proximoPassoTexto || "Próximo passo"}</div></div><span className="pill bad">{fmtDay(o.proximoPasso)}</span></div>)}
              {!contatos.length && <Empty title="Nenhum retorno vencido ou para hoje." action={<Link className="btn primary" to="/crm">Definir próximo contato</Link>}>Defina o próximo contato no CRM.</Empty>}
              <p className="small muted" style={{ margin: 0 }}>Oportunidades ativas e abertas · {oppsAbertas.filter((o) => o.proximoPasso && o.proximoPasso > today()).length} retornos futuros</p>
            </section>
          </div>

          <section className="card">
            <div className="row"><div className="grow"><p className="eb">CONTEÚDO DO MÊS</p><h2 className="h2">Criação em movimento</h2></div>
              <Seg label="Filtrar canal" value={canal} onChange={setCanal} options={[{ k: "Todos", n: "Todos" }, { k: "Feed", n: "Feed" }, { k: "Stories", n: "Stories" }]} />
              <Link to="/conteudo" className="small" style={{ fontWeight: 600 }}>Abrir</Link></div>
            <div className="row" style={{ gap: 24 }}>
              <Ring pct={mesCanal.length ? (publicados / mesCanal.length) * 100 : 0} size={120} color="var(--ok)" label={<><span>{mesCanal.length}</span><span className="small muted" style={{ fontFamily: "var(--f-body)", fontWeight: 400 }}>conteúdos</span></>} />
              <div className="grid g5 grow" style={{ gap: 8 }}>
                {(["Rascunho", "Em aprovação", "Ajuste", "Aprovado"] as const).map((s) => <div key={s} style={{ background: "var(--soft-2)", borderRadius: 12, padding: 10 }}><div style={{ fontSize: 20, fontWeight: 700 }}>{mesCanal.filter((p) => postStatus(p) === s).length}</div><div className="small muted">{s}</div></div>)}
                <div style={{ background: "var(--soft-2)", borderRadius: 12, padding: 10 }}><div style={{ fontSize: 20, fontWeight: 700 }}>{publicados}</div><div className="small muted">Publicados manualmente</div></div>
              </div>
            </div>
            <p className="small muted" style={{ margin: 0 }}>Anel: proporção de conteúdos registrados como publicados. Dados das redes ainda não conectados.</p>
          </section>

          <section className="card">
            <div className="row"><div className="grow"><p className="eb">PRÓXIMOS CONTEÚDOS DO MÊS</p><h2 className="h2">No radar da criação</h2></div></div>
            {mes.filter((p) => (p.data ?? "") >= today()).slice(0, 5).map((p) => (
              <Link key={p.id} to={`/clientes/${p.clienteId}/conteudo`} className="list-row" style={{ textDecoration: "none", color: "var(--text)" }}>
                <div className="grow"><b>{p.titulo || "Sem título"}</b><div className="small muted">{clientes.find((c) => c.id === p.clienteId)?.nome} · {p.formato} · {p.canal}</div></div><span className="small muted">{fmtDay(p.data)} · {p.hora}</span>
              </Link>
            ))}
            {!mes.some((p) => (p.data ?? "") >= today()) && <Empty title="Nenhum conteúdo futuro neste mês." action={<Link className="btn dark" to="/clientes">Planejar calendário</Link>}>Abra um cliente para planejar as próximas publicações ou peça ao Estrategista.</Empty>}
          </section>
        </div>

        <aside className="col" style={{ flex: "1 1 300px", gap: 20 }}>
          <section className="card">
            <p className="eb">ENERGIA DOS UNIVERSOS</p><h2 className="h2">Saúde dos clientes</h2>
            {energia.map(({ c, energia: v }) => (
              <Link key={c.id} to={`/clientes/${c.id}`} className="row nowrap" style={{ textDecoration: "none", color: "var(--text)" }}>
                <Avatar name={c.nome} color={c.cor} photo={c.fotoId} size={28} /><span className="grow">{c.nome}</span>
                <Bar pct={v} color={energyColor(v)} style={{ width: 70 }} /><b className="small" style={{ width: 28, textAlign: "right" }}>{v}</b>
              </Link>
            ))}
            {!energia.length && <Empty title="Nenhum cliente ainda." />}
            <p className="small muted" style={{ margin: 0 }}>Energia = 40% onboarding + 30% calendário aprovado + 30% entregas no prazo.</p>
          </section>
          {jogo.ranking && <section className="card">
            <p className="eb">RANKING DA SEMANA</p><h2 className="h2">Liga Spectra</h2>
            {liga.slice(0, 5).map((l, i) => (
              <div key={l.p.id} className="row nowrap" style={{ background: l.p.id === me?.id ? "var(--violet-soft)" : undefined, borderRadius: 12, padding: 6 }}>
                <b style={{ width: 20 }}>{i + 1}</b><Avatar name={l.p.nome || l.p.email} size={30} /><span className="grow">{l.p.id === me?.id ? "Você" : l.p.nome || l.p.email}</span><Xp>{l.pts} XP</Xp>
              </div>
            ))}
            <span className="small muted">XP por supervisão, ensino e resultado dos clientes.</span>
          </section>}
        </aside>
      </div>
    </main>
  );
}
