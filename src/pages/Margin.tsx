import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { getDoc, patchDoc, saveDoc } from "@/lib/db";
import { useAprovacoes, useClientes, useExecucoes, useOportunidades } from "@/lib/hooks";
import { fmtBRL, thisMonth } from "@/lib/format";
import type { Cliente } from "@/lib/types";
import AgentButton from "@/components/AgentButton";
import { Avatar, Bar, Field, errMsg, useToast } from "@/components/ui";

interface Fin { cambio: number; minutosPorDecisao: number; custoHora: number; metaMargem: number }
const PADRAO: Fin = { cambio: 5.5, minutosPorDecisao: 6, custoHora: 60, metaMargem: 60 };

export default function Margin() {
  const toast = useToast();
  const { ativos: clientes } = useClientes();
  const { items: opps } = useOportunidades();
  const { rows: execs } = useExecucoes(5000);
  const { rows: aprov } = useAprovacoes();
  const [f, setF] = useState<Fin>(PADRAO);
  useEffect(() => { getDoc<Fin>("config", "financeiro").then((d) => d && setF({ ...PADRAO, ...d })); }, []);
  const salvarCfg = async () => { try { await saveDoc("config", f, "financeiro"); toast("Premissas salvas."); } catch (e) { toast(errMsg(e)); } };
  const mes = thisMonth();
  const linhas = clientes.map((c) => {
    const contratos = opps.filter((o) => o.estagio === "ganho" && o.nome === c.nome).flatMap((o) => o.contratos ?? []).filter((k) => k.status === "Ativo" && k.tipo === "recorrente");
    const receita = c.meta?.mensalidade ?? contratos.reduce((s, k) => s + (Number(k.valor) || 0), 0);
    const ia = execs.filter((e) => e.cliente_id === c.id && e.criado_em.slice(0, 7) === mes).reduce((s, e) => s + Number(e.custo_usd), 0) * f.cambio;
    const decisoes = aprov.filter((a) => a.cliente_id === c.id && a.decidido_em?.slice(0, 7) === mes).length;
    const humano = (decisoes * f.minutosPorDecisao / 60) * f.custoHora;
    const margem = receita - ia - humano;
    return { c, receita, ia, humano, decisoes, margem, pct: receita ? (margem / receita) * 100 : 0 };
  });
  const tot = linhas.reduce((s, l) => ({ r: s.r + l.receita, ia: s.ia + l.ia, h: s.h + l.humano }), { r: 0, ia: 0, h: 0 });
  const pctTot = tot.r ? ((tot.r - tot.ia - tot.h) / tot.r) * 100 : 0;

  return (
    <main className="main">
      <section className="page-head"><div className="grow"><p className="eb">NUMA AGÊNCIA AGENTE, A MARGEM É O PLACAR</p><h1 className="h1">Margem por cliente.</h1><p className="muted" style={{ margin: 0 }}>Mensalidade − custo dos agentes − horas humanas de supervisão. Valores do mês atual; custo de IA estimado pelos tokens.</p></div>
        <AgentButton className="btn" agente="financeiro" acao="preparar_cobranca" clienteId={null} entrada={() => ({ mes, clientes: linhas.map((l) => ({ cliente: l.c.nome, mensalidade: l.receita })) })}>Pedir ao Financeiro: preparar cobranças</AgentButton></section>
      <section className="grid g4">
        <div className="card" style={{ gap: 4 }}><span className="eb">Receita recorrente</span><b style={{ fontSize: 26 }}>{fmtBRL(tot.r)}</b></div>
        <div className="card" style={{ gap: 4 }}><span className="eb">Custo dos agentes</span><b style={{ fontSize: 26 }}>{fmtBRL(tot.ia)}</b></div>
        <div className="card" style={{ gap: 4 }}><span className="eb">Supervisão humana</span><b style={{ fontSize: 26 }}>{fmtBRL(tot.h)}</b></div>
        <div className="card dark" style={{ gap: 4 }}><span className="eb">Margem do mês</span><b style={{ fontSize: 26, color: pctTot >= f.metaMargem ? "#9fe0be" : "var(--amber-light)" }}>{Math.round(pctTot)}%</b><span className="small" style={{ color: "var(--on-dark-2)" }}>meta {f.metaMargem}%</span></div>
      </section>
      <section className="card">
        <div className="tbl-wrap"><table className="tbl" style={{ minWidth: 880 }}>
          <thead><tr><th scope="col" style={{ width: "24%" }}>Cliente</th><th scope="col" style={{ width: "15%" }}>Mensalidade</th><th scope="col" style={{ width: "13%" }}>Agentes</th><th scope="col" style={{ width: "15%" }}>Supervisão</th><th scope="col" style={{ width: "13%" }}>Margem</th><th scope="col" style={{ width: "20%" }}>Margem %</th></tr></thead>
          <tbody>{linhas.map((l) => (
            <tr key={l.c.id}>
              <th scope="row" style={{ textAlign: "left" }}><Link to={`/clientes/${l.c.id}`} className="row nowrap" style={{ color: "var(--text)", textDecoration: "none" }}><Avatar name={l.c.nome} color={l.c.cor} photo={l.c.fotoId} size={26} square />{l.c.nome}</Link></th>
              <td><input className="in" type="number" min={0} aria-label={`Mensalidade de ${l.c.nome}`} style={{ minHeight: 34, width: 130 }} defaultValue={l.c.meta?.mensalidade ?? l.receita} onBlur={(e) => patchDoc<Cliente>("clientes", l.c.id, { meta: { ...l.c.meta, mensalidade: Number(e.target.value) || 0 } })} /></td>
              <td className="small">{fmtBRL(l.ia)}</td><td className="small">{fmtBRL(l.humano)} <span className="muted">({l.decisoes} decisões)</span></td>
              <td><b>{fmtBRL(l.margem)}</b></td>
              <td><div className="row nowrap small"><Bar pct={Math.max(0, l.pct)} color={l.pct >= f.metaMargem ? "var(--ok)" : l.pct >= f.metaMargem / 2 ? "var(--warn)" : "var(--danger)"} style={{ flex: 1 }} /><b style={{ width: 44, textAlign: "right" }}>{l.receita ? `${Math.round(l.pct)}%` : "—"}</b></div></td>
            </tr>))}</tbody></table></div>
        <span className="small muted">Margem acima da meta no mês vale +50 XP por cliente para a equipe (Sistema de jogo).</span>
      </section>
      <section className="card">
        <p className="eb">PREMISSAS</p>
        <div className="grid g4">
          <Field label="Câmbio US$ → R$"><input className="in" type="number" step="0.01" value={f.cambio} onChange={(e) => setF({ ...f, cambio: Number(e.target.value) })} /></Field>
          <Field label="Minutos por decisão na fila"><input className="in" type="number" value={f.minutosPorDecisao} onChange={(e) => setF({ ...f, minutosPorDecisao: Number(e.target.value) })} /></Field>
          <Field label="Custo da hora humana (R$)"><input className="in" type="number" value={f.custoHora} onChange={(e) => setF({ ...f, custoHora: Number(e.target.value) })} /></Field>
          <Field label="Meta de margem (%)"><input className="in" type="number" value={f.metaMargem} onChange={(e) => setF({ ...f, metaMargem: Number(e.target.value) })} /></Field>
        </div>
        <button className="btn dark" style={{ alignSelf: "flex-start" }} onClick={salvarCfg}>Salvar premissas</button>
      </section>
    </main>
  );
}
