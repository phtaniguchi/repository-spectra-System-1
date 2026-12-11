import { useState } from "react";
import { useAgentes, useClientes, useExecucoes } from "@/lib/hooks";
import { ACOES } from "@/lib/agents";
import { fmtDateTime, fmtNum, fmtUSD, thisMonth } from "@/lib/format";
import type { Execucao } from "@/lib/types";
import { Avatar, Bar, Drawer, Empty } from "@/components/ui";

const ST: Record<Execucao["status"], [string, string]> = { executando: ["Executando", "violet"], concluida: ["Concluída", "ok"], erro: ["Erro", "bad"], aguardando_aprovacao: ["Na fila", "warn"], cancelada: ["Cancelada", ""] };

export default function Runs() {
  const { rows, loading } = useExecucoes(1000);
  const { rows: agentes } = useAgentes();
  const { ativos: clientes } = useClientes();
  const [ag, setAg] = useState(""); const [cl, setCl] = useState(""); const [st, setSt] = useState("");
  const [ver, setVer] = useState<Execucao | null>(null);
  const list = rows.filter((e) => !ag || e.agente_id === ag).filter((e) => !cl || e.cliente_id === cl).filter((e) => !st || e.status === st);
  const mes = rows.filter((e) => e.criado_em.slice(0, 7) === thisMonth());
  const custo = mes.reduce((s, e) => s + Number(e.custo_usd), 0);
  const porAgente = agentes.map((a) => ({ a, v: mes.filter((e) => e.agente_id === a.id).reduce((s, e) => s + Number(e.custo_usd), 0) })).filter((x) => x.v > 0).sort((x, y) => y.v - x.v);
  return (
    <main className="main">
      <section className="page-head"><div className="grow"><p className="eb">TUDO O QUE CADA AGENTE FEZ</p><h1 className="h1">Execuções e custos.</h1><p className="muted" style={{ margin: 0 }}>Registro completo: entrada, saída, tokens, custo estimado, tempo e erros. É daqui que sai a margem por cliente.</p></div></section>
      <section className="grid g4">
        <div className="card" style={{ gap: 4 }}><span className="eb">Custo do mês</span><b style={{ fontSize: 28 }}>{fmtUSD(custo)}</b><span className="small muted">estimado pelos tokens</span></div>
        <div className="card" style={{ gap: 4 }}><span className="eb">Execuções no mês</span><b style={{ fontSize: 28 }}>{mes.length}</b></div>
        <div className="card" style={{ gap: 4 }}><span className="eb">Tokens no mês</span><b style={{ fontSize: 28 }}>{fmtNum(mes.reduce((s, e) => s + e.tokens_entrada + e.tokens_saida, 0))}</b></div>
        <div className="card" style={{ gap: 4 }}><span className="eb">Erros no mês</span><b style={{ fontSize: 28, color: mes.some((e) => e.status === "erro") ? "var(--danger)" : undefined }}>{mes.filter((e) => e.status === "erro").length}</b></div>
      </section>
      {!!porAgente.length && <section className="card"><span className="eb">Custo por agente no mês</span>{porAgente.map(({ a, v }) => <div key={a.id} className="row nowrap small"><span style={{ width: 160 }}>{a.nome}</span><Bar pct={(v / custo) * 100} style={{ flex: 1 }} color={a.cor} /><b style={{ width: 80, textAlign: "right" }}>{fmtUSD(v)}</b></div>)}</section>}
      <section className="card">
        <div className="row">
          <select className="sel" style={{ width: 200 }} aria-label="Filtrar agente" value={ag} onChange={(e) => setAg(e.target.value)}><option value="">Todos os agentes</option>{agentes.map((a) => <option key={a.id} value={a.id}>{a.nome}</option>)}</select>
          <select className="sel" style={{ width: 220 }} aria-label="Filtrar cliente" value={cl} onChange={(e) => setCl(e.target.value)}><option value="">Todos os clientes</option>{clientes.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}</select>
          <select className="sel" style={{ width: 180 }} aria-label="Filtrar situação" value={st} onChange={(e) => setSt(e.target.value)}><option value="">Todas as situações</option>{Object.entries(ST).map(([k, [n]]) => <option key={k} value={k}>{n}</option>)}</select>
        </div>
        {loading ? <div className="loading">Carregando…</div> : list.length ? (
          <div className="tbl-wrap"><table className="tbl" style={{ minWidth: 900 }}>
            <thead><tr><th scope="col" style={{ width: "14%" }}>Quando</th><th scope="col" style={{ width: "18%" }}>Agente</th><th scope="col" style={{ width: "22%" }}>Ação</th><th scope="col" style={{ width: "16%" }}>Cliente</th><th scope="col" style={{ width: "10%" }}>Situação</th><th scope="col" style={{ width: "10%" }}>Custo</th><th scope="col" style={{ width: "10%" }}>Tempo</th></tr></thead>
            <tbody>{list.map((e) => { const a = agentes.find((x) => x.id === e.agente_id); return (
              <tr key={e.id} onClick={() => setVer(e)} style={{ cursor: "pointer" }}>
                <td className="small">{fmtDateTime(e.criado_em)}</td><th scope="row" style={{ textAlign: "left" }}><span className="row nowrap"><Avatar name={a?.nome} color={a?.cor} size={24} square />{a?.nome ?? e.agente_id}</span></th>
                <td className="small">{ACOES[e.acao] ?? e.acao}<div className="muted">{e.gatilho}</div></td><td className="small">{clientes.find((c) => c.id === e.cliente_id)?.nome ?? "Geral"}</td>
                <td><span className={`pill ${ST[e.status][1]}`}>{ST[e.status][0]}</span></td><td className="small">{fmtUSD(e.custo_usd)}</td><td className="small">{e.duracao_ms ? `${(e.duracao_ms / 1000).toFixed(1)}s` : "—"}</td>
              </tr>); })}</tbody></table></div>
        ) : <Empty title="Nenhuma execução ainda.">Quando um agente trabalhar, o registro aparece aqui.</Empty>}
      </section>
      {ver && <Drawer eyebrow="EXECUÇÃO" title={ACOES[ver.acao] ?? ver.acao} onClose={() => setVer(null)}>
        <div className="small muted">{fmtDateTime(ver.criado_em)} · {fmtNum(ver.tokens_entrada)} tokens de entrada · {fmtNum(ver.tokens_saida)} de saída · {fmtUSD(ver.custo_usd)}</div>
        {ver.erro && <div className="small" style={{ background: "var(--danger-soft)", color: "#8e2f27", borderRadius: 12, padding: 10 }}>{ver.erro}</div>}
        <b>Entrada</b><pre className="small" style={{ background: "var(--soft)", borderRadius: 12, padding: 12, whiteSpace: "pre-wrap" }}>{JSON.stringify(ver.entrada, null, 2)}</pre>
        <b>Saída</b><div className="md small" style={{ background: "var(--soft)", borderRadius: 12, padding: 12 }}>{String((ver.saida as { resultado?: string } | null)?.resultado ?? JSON.stringify(ver.saida, null, 2) ?? "—")}</div>
      </Drawer>}
    </main>
  );
}
