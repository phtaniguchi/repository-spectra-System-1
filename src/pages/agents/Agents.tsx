import { useState } from "react";
import { Link } from "react-router-dom";
import { Pause, Play, Settings2, Zap } from "lucide-react";
import { sb } from "@/lib/supabase";
import { useAuth } from "@/lib/auth";
import { useAgentes, useAprovacoes, useClientes, useExecucoes } from "@/lib/hooks";
import { ACOES } from "@/lib/agents";
import { fmtUSD, thisMonth } from "@/lib/format";
import { AUTONOMIA, type Agente, type Autonomia } from "@/lib/types";
import AgentButton from "@/components/AgentButton";
import { Avatar, Bar, Confirm, Field, Modal, errMsg, useToast } from "@/components/ui";

export function useScore() {
  const { rows: execs } = useExecucoes(2000);
  const { rows: aprov } = useAprovacoes();
  return (id: string) => {
    const ex = execs.filter((e) => e.agente_id === id);
    const mes = ex.filter((e) => e.criado_em.slice(0, 7) === thisMonth());
    const ap = aprov.filter((a) => a.agente_id === id && a.status !== "pendente");
    const de1a = ap.filter((a) => a.status === "aprovado").length;
    const dur = ex.filter((e) => e.duracao_ms).map((e) => e.duracao_ms!);
    return {
      execucoes: ex.length, custoMes: mes.reduce((s, e) => s + Number(e.custo_usd), 0), erros: ex.filter((e) => e.status === "erro").length,
      taxa1a: ap.length ? Math.round((de1a / ap.length) * 100) : null, ajustes: ap.filter((a) => a.status === "ajuste").length,
      tempo: dur.length ? Math.round(dur.reduce((s, x) => s + x, 0) / dur.length / 1000) : null, pendentes: aprov.filter((a) => a.agente_id === id && a.status === "pendente").length,
    };
  };
}

function Config({ a, onClose }: { a: Agente; onClose: () => void }) {
  const toast = useToast();
  const [d, setD] = useState<Agente>({ ...a });
  const salvar = async () => {
    const { error } = await sb.from("agentes").update({ autonomia: d.autonomia, limite_custo_mensal: d.limite_custo_mensal, prompt_sistema: d.prompt_sistema, descricao: d.descricao, modelo: d.modelo }).eq("id", a.id);
    if (error) toast(errMsg(error)); else { toast("Agente atualizado."); onClose(); }
  };
  return (
    <Modal size="mid" eyebrow="CENTRAL DE AGENTES" title={`Configurar ${a.nome}`} onClose={onClose} footer={<><span className="grow" /><button className="btn" onClick={onClose}>Cancelar</button><button className="btn primary" onClick={salvar}>Salvar</button></>}>
      <b>Autonomia por ação</b>
      <span className="small muted">Decide o que o agente faz sozinho e o que para na fila de aprovação. Tudo que mexe em dinheiro ou fala com o cliente deveria pedir aprovação.</span>
      {Object.keys(d.autonomia).map((acao) => (
        <div key={acao} className="row nowrap"><span className="grow">{ACOES[acao] ?? acao}</span>
          <select className="sel" style={{ width: 220 }} aria-label={`Autonomia em ${ACOES[acao] ?? acao}`} value={d.autonomia[acao]} onChange={(e) => setD({ ...d, autonomia: { ...d.autonomia, [acao]: e.target.value as Autonomia } })}>
            {AUTONOMIA.map((x) => <option key={x.k} value={x.k}>{x.n} — {x.d}</option>)}</select></div>))}
      <div className="grid g2">
        <Field label="Limite de gasto no mês (US$)" hint="Ao atingir, o agente para até o mês virar."><input className="in" type="number" min={0} value={d.limite_custo_mensal} onChange={(e) => setD({ ...d, limite_custo_mensal: Number(e.target.value) })} /></Field>
        <Field label="Modelo" hint="Pode ser trocado por segredo IA_MODELO no Supabase."><input className="in" value={d.modelo} onChange={(e) => setD({ ...d, modelo: e.target.value })} /></Field>
      </div>
      <Field label="O que este agente faz"><input className="in" value={d.descricao} onChange={(e) => setD({ ...d, descricao: e.target.value })} /></Field>
      <Field label="Instruções permanentes (prompt do sistema)" hint="Regras de cliente vão no Cérebro da marca, não aqui."><textarea className="ta" style={{ minHeight: 160 }} value={d.prompt_sistema} onChange={(e) => setD({ ...d, prompt_sistema: e.target.value })} /></Field>
    </Modal>
  );
}

export default function Agents() {
  const { isAdmin } = useAuth();
  const toast = useToast();
  const { rows: agentes, loading } = useAgentes();
  const { ativos: clientes } = useClientes();
  const score = useScore();
  const [cfg, setCfg] = useState<Agente | null>(null);
  const [pedir, setPedir] = useState<Agente | null>(null);
  const [acao, setAcao] = useState(""); const [cli, setCli] = useState(""); const [inst, setInst] = useState("");
  const [parar, setParar] = useState(false);
  const ativos = agentes.filter((a) => a.ativo).length;
  const toggle = async (a: Agente) => { const { error } = await sb.from("agentes").update({ ativo: !a.ativo }).eq("id", a.id); if (error) toast(errMsg(error)); };
  const pararTodos = async () => { const { error } = await sb.from("agentes").update({ ativo: false }).neq("id", ""); if (error) toast(errMsg(error)); else toast("Todos os agentes pausados."); setParar(false); };

  return (
    <main className="main">
      <section className="page-head">
        <div className="grow"><p className="eb">A EQUIPE DE IA DA SPECTRA</p><h1 className="h1">Central de agentes.</h1><p className="muted" style={{ margin: 0 }}>Cada agente tem função, ferramentas, autonomia e limite de gasto. Os placares mostram quem está acertando de primeira.</p></div>
        <div className="card row nowrap" style={{ padding: "12px 16px" }}><div><div className="eb">ATIVOS</div><b style={{ fontSize: 24 }}>{ativos}/{agentes.length}</b></div><div><div className="eb">CUSTO DO MÊS</div><b style={{ fontSize: 24 }}>{fmtUSD(agentes.reduce((s, a) => s + score(a.id).custoMes, 0))}</b></div></div>
        {isAdmin && <button className="btn" style={{ color: "var(--danger)" }} onClick={() => setParar(true)}><Pause size={16} />Pausar todos</button>}
      </section>
      {loading ? <div className="loading">Carregando…</div> : (
        <section className="grid g3">
          {agentes.map((a) => {
            const s = score(a.id);
            return (
              <article key={a.id} className="card" style={{ opacity: a.ativo ? 1 : 0.65 }}>
                <div className="row nowrap"><Avatar name={a.nome} color={a.cor} size={44} square /><div className="grow"><b style={{ fontSize: 17 }}>{a.nome}</b><div className="small muted">{a.funcao}</div></div>
                  <span className={`pill ${a.ativo ? "ok" : ""}`}>{a.ativo ? "Ativo" : "Pausado"}</span></div>
                <p className="small" style={{ margin: 0 }}>{a.descricao}</p>
                <div className="grid g3" style={{ gap: 6, textAlign: "center" }}>
                  <div style={{ background: "var(--soft-2)", borderRadius: 10, padding: 8 }}><b>{s.taxa1a === null ? "—" : `${s.taxa1a}%`}</b><div style={{ fontSize: 10 }} className="muted">aprovado de 1ª</div></div>
                  <div style={{ background: "var(--soft-2)", borderRadius: 10, padding: 8 }}><b>{s.execucoes}</b><div style={{ fontSize: 10 }} className="muted">execuções</div></div>
                  <div style={{ background: "var(--soft-2)", borderRadius: 10, padding: 8 }}><b>{s.tempo === null ? "—" : `${s.tempo}s`}</b><div style={{ fontSize: 10 }} className="muted">tempo médio</div></div>
                </div>
                <div className="small"><div className="row nowrap" style={{ justifyContent: "space-between" }}><span>Gasto do mês</span><b>{fmtUSD(s.custoMes)} / {fmtUSD(a.limite_custo_mensal)}</b></div>
                  <Bar pct={(s.custoMes / Math.max(1, a.limite_custo_mensal)) * 100} color={s.custoMes > a.limite_custo_mensal * 0.8 ? "var(--danger)" : undefined} /></div>
                <div className="row" style={{ gap: 4 }}>{Object.entries(a.autonomia).map(([k, v]) => <span key={k} className={`pill ${v === "aprovar" ? "warn" : v === "sozinho" ? "ok" : v === "sugere" ? "" : "violet"}`} title={ACOES[k] ?? k}>{(ACOES[k] ?? k).split(" ")[0]} · {AUTONOMIA.find((x) => x.k === v)?.n}</span>)}</div>
                <div className="row small muted">{s.ajustes} ajuste(s) pedidos · {s.erros} erro(s) · {s.pendentes ? <Link to="/aprovacoes">{s.pendentes} na fila</Link> : "fila limpa"}</div>
                <div className="row">
                  <button className="btn primary" disabled={!a.ativo} onClick={() => { setPedir(a); setAcao(Object.keys(a.autonomia)[0] ?? ""); }}><Zap size={16} />Pedir trabalho</button>
                  {isAdmin && <button className="btn" onClick={() => setCfg(a)}><Settings2 size={16} />Configurar</button>}
                  {isAdmin && <button className="btn icon" aria-label={a.ativo ? `Pausar ${a.nome}` : `Ativar ${a.nome}`} onClick={() => toggle(a)}>{a.ativo ? <Pause size={16} /> : <Play size={16} />}</button>}
                </div>
              </article>);
          })}
        </section>
      )}
      {cfg && <Config a={cfg} onClose={() => setCfg(null)} />}
      {pedir && (
        <Modal eyebrow={pedir.funcao.toUpperCase()} title={`Pedir trabalho a ${pedir.nome}`} onClose={() => setPedir(null)}
          footer={<><span className="grow" /><button className="btn" onClick={() => setPedir(null)}>Cancelar</button>
            <AgentButton agente={pedir.id} acao={acao} clienteId={cli || null} entrada={() => ({ instrucao: inst })} onDone={() => setPedir(null)}>Enviar ao agente</AgentButton></>}>
          <div className="grid g2">
            <Field label="Ação"><select className="sel" value={acao} onChange={(e) => setAcao(e.target.value)}>{Object.keys(pedir.autonomia).map((k) => <option key={k} value={k}>{ACOES[k] ?? k}</option>)}</select></Field>
            <Field label="Cliente"><select className="sel" value={cli} onChange={(e) => setCli(e.target.value)}><option value="">Geral (sem cliente)</option>{clientes.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}</select></Field>
          </div>
          <Field label="O que você precisa?" hint="O agente já lê o cérebro da marca e o briefing do cliente escolhido."><textarea className="ta" value={inst} onChange={(e) => setInst(e.target.value)} placeholder="Ex.: 4 posts para a semana do Natal, foco em presentes corporativos." /></Field>
          <span className="small muted">Autonomia desta ação: <b>{AUTONOMIA.find((x) => x.k === pedir.autonomia[acao])?.n ?? "Pede aprovação"}</b>.</span>
        </Modal>
      )}
      {parar && <Confirm danger text="Pausar todos os agentes agora? Nada novo será executado até você reativar." yes="Pausar todos" onNo={() => setParar(false)} onYes={pararTodos} />}
    </main>
  );
}
