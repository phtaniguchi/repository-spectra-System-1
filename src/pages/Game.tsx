import { useAuth } from "@/lib/auth";
import { useAgentes, useAprovacoes, useXp } from "@/lib/hooks";
import { CONQUISTAS, NIVEIS, RECOMPENSAS, levelOf } from "@/lib/game";
import { Avatar, Bar, Xp } from "@/components/ui";
import { useScore } from "./agents/Agents";

export default function Game() {
  const { me, team } = useAuth();
  const { rows: xp } = useXp();
  const { rows: agentes } = useAgentes();
  const { rows: aprov } = useAprovacoes();
  const score = useScore();
  const meus = xp.filter((x) => x.user_id === me?.id);
  const total = meus.reduce((s, x) => s + x.pontos, 0);
  const lv = levelOf(total);
  const conta = (t: string) => meus.filter((x) => x.tipo === t).length;
  const desbloq: Record<string, boolean> = {
    faisca: !!me, primeira_decisao: conta("aprovar") + conta("aprovar_rapido") > 0, caixa_zero: conta("caixa_zero") >= 7, professor: conta("feedback_ensina") >= 25,
    guardiao: conta("erro_pego") >= 10, primeira_parceria: conta("oportunidade_ganha") > 0, maestro: conta("playbook_criado") >= 5, onboarding: conta("onboarding_completo") > 0,
    diretor: conta("captacao_entregue") >= 10, sem_retrabalho: conta("aprovado_cliente_1a") >= 10, meta_batida: conta("meta_cliente") >= 3,
  };
  const grupos = ["Supervisão", "Ensino", "Resultado", "Eficiência"] as const;
  const liga = team.filter((p) => p.papel !== "pendente").map((p) => ({ p, pts: xp.filter((x) => x.user_id === p.id).reduce((s, x) => s + x.pontos, 0) })).sort((a, b) => b.pts - a.pts);

  return (
    <main className="main">
      <section className="card dark" style={{ flexDirection: "row", flexWrap: "wrap", gap: 24, padding: 32, borderRadius: 26 }}>
        <div className="col" style={{ flex: "1 1 460px" }}><p className="eb">SISTEMA DE JOGO · MODELO AGENTE</p><h1 style={{ fontSize: 46, lineHeight: 1.05 }}>Do faísca à supernova.</h1>
          <p style={{ color: "#d9d4e8", margin: 0 }}>Os agentes fazem o trabalho. Você ganha XP por decidir bem e rápido, ensinar os agentes, pegar erros antes do cliente e pelo resultado de cada marca. Atraso nunca tira XP: baixa a energia do cliente.</p></div>
        <div className="col" style={{ flex: "1 1 300px", background: "var(--ink-2)", borderRadius: 18, padding: 18 }}>
          <b style={{ fontFamily: "var(--f-display)", fontSize: 22 }}>Você: nível {lv.n} · {lv.nome}</b><Bar pct={lv.pct} color="linear-gradient(90deg,#8e6bea,#f2b23a)" style={{ height: 12 }} />
          <span className="small" style={{ color: "var(--on-dark-2)" }}>{total.toLocaleString("pt-BR")} XP{lv.next ? ` · faltam ${(lv.next.min - total).toLocaleString("pt-BR")} para ${lv.next.nome}` : ""}</span></div>
      </section>

      <section className="card"><p className="eb">NÍVEIS</p>
        <div className="grid g5">{NIVEIS.map((n, i) => <div key={n.n} className="col" style={{ borderRadius: 18, padding: 16, gap: 4, minHeight: 140, background: ["#f2f0ec", "#e9e1fa", "#c9b5f2", "#6a45c9", "#15131d"][i], color: i >= 3 ? (i === 4 ? "var(--amber-light)" : "#fff") : "var(--text)", outline: lv.n === n.n ? "3px solid var(--amber)" : undefined }}>
          <span className="small">Nível {n.n}</span><b style={{ font: "600 22px var(--f-display)" }}>{n.nome}</b><b className="small">{n.min.toLocaleString("pt-BR")} XP</b><span className="small" style={{ opacity: .85 }}>{n.mimo}</span></div>)}</div></section>

      <section className="card"><p className="eb">TABELA DE RECOMPENSAS</p><h2 className="h2">O que vale XP no modelo agente</h2>
        <div className="tbl-wrap"><table className="tbl" style={{ minWidth: 760 }}><thead><tr><th scope="col" style={{ width: "16%" }}>Grupo</th><th scope="col" style={{ width: "40%" }}>Ação</th><th scope="col" style={{ width: "10%" }}>XP</th><th scope="col" style={{ width: "34%" }}>Regra</th></tr></thead>
          <tbody>{grupos.flatMap((g) => Object.entries(RECOMPENSAS).filter(([, r]) => r.grupo === g).map(([k, r]) => (
            <tr key={k}><th scope="row" style={{ textAlign: "left" }}>{g}</th><td>{r.n}</td><td><Xp>+{r.pts}</Xp></td><td className="small muted">{r.regra}{r.breve && <span className="pill warn" style={{ marginLeft: 6 }}>contagem automática em breve</span>}</td></tr>)))}</tbody></table></div></section>

      <div className="grid g2" style={{ alignItems: "start" }}>
        <section className="card"><p className="eb">CONQUISTAS</p>
          <div className="grid g3">{CONQUISTAS.map((c) => <div key={c.k} className="col" style={{ alignItems: "center", textAlign: "center", border: "1px solid var(--line)", borderRadius: 16, padding: 12, gap: 4, background: desbloq[c.k] ? "var(--amber-soft)" : "#fff", opacity: desbloq[c.k] ? 1 : 0.6 }}>
            <b className="small" style={{ color: desbloq[c.k] ? "var(--amber-ink)" : undefined }}>{c.n}</b><span className="small muted">{c.d}</span>{desbloq[c.k] && <span className="pill ok">Desbloqueada</span>}</div>)}</div></section>
        <div className="col" style={{ gap: 20 }}>
          <section className="card"><p className="eb">LIGA SPECTRA · TOTAL</p>
            {liga.map((l, i) => <div key={l.p.id} className="row nowrap"><b style={{ width: 20 }}>{i + 1}</b><Avatar name={l.p.nome || l.p.email} size={30} /><span className="grow">{l.p.id === me?.id ? "Você" : l.p.nome || l.p.email}</span><Xp>{l.pts} XP</Xp></div>)}
            <span className="small muted">O ranking pode ser desligado em Equipe e acessos.</span></section>
          <section className="card"><p className="eb">PLACAR DOS AGENTES</p>
            {agentes.map((a) => { const s = score(a.id); return <div key={a.id} className="row nowrap small"><Avatar name={a.nome} color={a.cor} size={26} square /><span className="grow">{a.nome}</span><span className="muted">{s.execucoes} exec.</span><b style={{ width: 70, textAlign: "right" }}>{s.taxa1a === null ? "—" : `${s.taxa1a}% de 1ª`}</b></div>; })}
            <span className="small muted">{aprov.filter((a) => a.status !== "pendente").length} decisões registradas. Taxa de 1ª = aprovado sem ajuste.</span></section>
        </div>
      </div>
      <section className="card soft"><p className="eb">GUARDA-CORPOS</p>
        <div className="grid g4 small"><div><b>Rastreável</b><br />Todo XP aponta para a decisão ou entrega que o gerou.</div><div><b>Limites</b><br />Ações fáceis de repetir têm teto por dia.</div><div><b>Opcional</b><br />Cada pessoa pode ocultar ranking e celebrações.</div><div><b>Admin no controle</b><br />Liga, metas e celebrações em Equipe e acessos.</div></div></section>
    </main>
  );
}
