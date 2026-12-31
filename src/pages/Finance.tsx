import { useMemo, useState, type ReactNode } from "react";
import { Link, Navigate, NavLink, useParams, useSearchParams } from "react-router-dom";
import { AlarmClock, CalendarClock, Check, ChevronLeft, ChevronRight, Info, Laptop, Lock, Megaphone, MessageCircle, Package, Pencil, PiggyBank, Plus, Receipt, Repeat, Sun, TrendingDown, TrendingUp, Undo2, Users, Wallet, WalletCards } from "lucide-react";
import { recarregar, saveDoc, useDocs } from "@/lib/db";
import { useClientes } from "@/lib/hooks";
import { useAuth } from "@/lib/auth";
import { lancaFinanceiro } from "@/lib/acesso";
import { MESES_CURTOS, addMonths, fmtDay, parseDay, plural, thisMonth, today } from "@/lib/format";
import type { Doc } from "@/lib/types";
import { CADA, CATEGORIAS, CONFIG_PADRAO, acabando, atrasadosAntes, diaLongo, diasEntre, din, foraNoMes, encerrado, nomeMes, plDias, porCliente, resumo, textoSituacao, total, type Baixa, type ConfigFin, type ContratoFin, type Dados, type DespesaFin, type Gasto, type Lanc, type PessoaFin, type Receita } from "@/lib/financeiro";
import { AjusteModal, CobrancaModal, DespesaModal, EquipeModal, PessoasEquipe, QuemVeModal, ReceitaModal, gravarBaixa } from "@/components/FinanceModals";
import { Bar, Empty, Field, errMsg, useToast } from "@/components/ui";

const ABAS = [["", "Visão geral"], ["receitas", "Receitas"], ["despesas", "Despesas"], ["por-cliente", "Por cliente"]] as const;
const TOPO: Record<string, [string, string]> = {
  "": ["Financeiro.", "Quanto entra, quanto sai e o que precisa da sua atenção."], receitas: ["Receitas.", "O que cada cliente combinou de pagar e o que já caiu na conta."],
  despesas: ["Despesas.", "Tudo o que a Spectra paga para funcionar."], "por-cliente": ["Por cliente.", "Quanto cada cliente deixa depois dos gastos."],
};
const ICONE: Record<string, ReactNode> = { Equipe: <Users size={18} />, Ferramentas: <Laptop size={18} />, "Anúncios da Spectra": <Megaphone size={18} />, Impostos: <WalletCards size={18} />, "Contador e internet": <Receipt size={18} />, Outros: <Package size={18} /> };
type Tom = "ok" | "ruim" | "aviso" | "violeta" | "neutro";
const Ic = ({ tom, children }: { tom: Tom; children: ReactNode }) => <span className="fin-ic" data-tom={tom}>{children}</span>;
const Stat = ({ tom, ic, label, v, n }: { tom: Tom; ic: ReactNode; label: string; v: string; n: string }) => <div className="fin-stat"><div className="row nowrap" style={{ fontWeight: 600, fontSize: 13 }}><Ic tom={tom}>{ic}</Ic>{label}</div><b>{v}</b><span className="small muted">{n}</span></div>;
const Prog = ({ label, a, b }: { label: string; a: number; b: number }) => <div className="fin-prog"><span className="muted">{label}</span><Bar pct={b ? a / b * 100 : 0} color="var(--ok)" style={{ flex: "1 1 140px" }} /><b>{din(a)} de {din(b)}</b></div>;
const Aviso = ({ tom, ic, t, s, children }: { tom: Tom; ic: ReactNode; t: string; s: string; children?: ReactNode }) => <div className="fin-aviso"><div className="row nowrap" style={{ flex: "1 1 260px", gap: 12, minWidth: 0 }}><Ic tom={tom}>{ic}</Ic><div style={{ minWidth: 0 }}><b>{t}</b><div className="muted" style={{ fontSize: 13, marginTop: 2 }}>{s}</div></div></div>{children}</div>;
const TOM: Record<Lanc["s"], Tom> = { atrasado: "ruim", hoje: "aviso", vencer: "violeta", pago: "ok" };
const PILL: Record<Lanc["s"], string> = { atrasado: "bad", hoje: "warn", vencer: "violet", pago: "ok" };
const mesCurto = (ym: string) => MESES_CURTOS[Number(ym.slice(5, 7)) - 1].replace(".", "");

type Janela = { k: "receita"; c?: Doc<ContratoFin> } | { k: "despesa"; d?: Doc<DespesaFin> } | { k: "pessoa"; p?: Doc<PessoaFin> } | { k: "cobrar"; r: Receita } | { k: "ajuste"; g: Gasto } | { k: "quem" };

export default function Finance() {
  const { aba = "" } = useParams();
  const { me, isAdmin } = useAuth(), lanca = lancaFinanceiro(me), toast = useToast();
  const [sp, setSp] = useSearchParams(), m = sp.get("mes") ?? "", ym = /^\d{4}-(0[1-9]|1[0-2])$/.test(m) ? m : thisMonth();
  const { items: clientes, ativos } = useClientes();
  const c = useDocs<ContratoFin>("fin_contratos"), d = useDocs<DespesaFin>("fin_despesas"), e = useDocs<PessoaFin>("fin_equipe"), b = useDocs<Baixa>("fin_baixas"), g = useDocs<ConfigFin>("fin_config");
  const [janela, setJanela] = useState<Janela | null>(null), [filtro, setFiltro] = useState<"todos" | "atrasado" | "vencer" | "pago">("todos");
  const hoje = today();
  const dados: Dados = useMemo(() => ({ contratos: c.items, despesas: d.items, equipe: e.items, baixas: b.items, clientes }), [c.items, d.items, e.items, b.items, clientes]);
  const config: ConfigFin = { ...CONFIG_PADRAO, ...g.items.find((x) => x.id === "geral") };
  const r = useMemo(() => resumo(dados, ym, hoje), [dados, ym, hoje]), ant = useMemo(() => resumo(dados, addMonths(ym, -1), hoje), [dados, ym, hoje]);
  const serie = useMemo(() => [-3, -2, -1, 0, 1, 2, 3].map((n) => resumo(dados, addMonths(ym, n), hoje)), [dados, ym, hoje]);
  const velhos = useMemo(() => atrasadosAntes(dados, ym, hoje), [dados, ym, hoje]), porC = useMemo(() => porCliente(r), [r]);
  if (!ABAS.some(([k]) => k === aba)) return <Navigate to="/financeiro" replace />;

  const cli = (id: string) => clientes.find((x) => x.id === id), nome = (id: string) => cli(id)?.nome ?? "Cliente removido";
  const baixa = (id: string) => b.items.find((x) => x.id === id);
  const pagar = async (l: Lanc, sim: boolean) => {
    try { const at = baixa(l.id); await gravarBaixa(l, sim ? { pagoEm: hoje, valor: l.valor } : { pagoEm: null, valor: at?.ajustado ? at.valor : null }, at); toast(sim ? (l.tipo === "receita" ? "Recebido." : "Marcado como pago.") : "Desfeito."); } catch (x) { toast(errMsg(x)); }
  };
  const irMes = (n: number) => setSp((s) => { const x = new URLSearchParams(s), novo = addMonths(ym, n); if (novo === thisMonth()) x.delete("mes"); else x.set("mes", novo); return x; }, { replace: true });
  const busca = sp.get("mes") ? `?mes=${ym}` : "", rota = (k: string) => `/financeiro${k ? `/${k}` : ""}${busca}`;
  const erro = c.error ?? d.error ?? e.error ?? b.error, carrega = c.loading || d.loading || e.loading || b.loading;

  const btReceita = lanca && <button className="btn primary" onClick={() => setJanela({ k: "receita" })}><Plus size={16} />Nova receita</button>;
  const btDespesa = (tipo: string) => lanca && <button className={`btn ${tipo}`} onClick={() => setJanela({ k: "despesa" })}><Plus size={16} />Nova despesa</button>;
  const mes = (extra?: ReactNode) => <div className="row fin-mes"><button className="btn icon" aria-label="Mês anterior" onClick={() => irMes(-1)}><ChevronLeft size={18} /></button><h2 aria-live="polite">{nomeMes(ym)[0].toUpperCase() + nomeMes(ym).slice(1)} <span>{ym.slice(0, 4)}</span></h2><button className="btn icon" aria-label="Próximo mês" onClick={() => irMes(1)}><ChevronRight size={18} /></button>
    {ym !== thisMonth() && <button className="btn sm" onClick={() => irMes((Number(thisMonth().slice(0, 4)) - Number(ym.slice(0, 4))) * 12 + Number(thisMonth().slice(5)) - Number(ym.slice(5)))}>Voltar para hoje</button>}<span className="grow" />{extra}</div>;
  const dif = (a: number, z: number, mm: string) => a === z ? `Igual a ${nomeMes(mm)}` : `${din(Math.abs(a - z))} a ${a > z ? "mais" : "menos"} que ${nomeMes(mm)}`;
  const atras = [...velhos.receitas, ...r.receitas.filter((x) => x.s === "atrasado")], nAtras = new Set(atras.map((x) => x.clienteId)).size;

  // ---------- Visão geral
  const visao = () => {
    const topo = Math.max(1, ...serie.flatMap((s) => [s.entra, s.sai])), max = topo * 1.05, futuro = (m: string) => m > thisMonth();
    const vencem = r.receitas.filter((x) => x.s === "hoje"), fim = acabando(dados.contratos, hoje), conf = dados.contratos.filter((x) => x.conferir), parados = dados.contratos.filter((x) => { const k = cli(x.clienteId); return !!x.cada && !x.fim && !!k && (!!k.excluido || (k.status ?? "Ativo") !== "Ativo"); }), gAtras = [...velhos.gastos, ...r.gastos.filter((x) => x.s === "atrasado")], gHoje = r.gastos.filter((x) => x.s === "hoje");
    const cats = CATEGORIAS.map((k) => ({ k, v: total(r.gastos.filter((x) => x.categoria === k)) })).filter((x) => x.v).sort((a, z) => z.v - a.v);
    const nada = !atras.length && !vencem.length && !fim.length && !conf.length && !parados.length && !gAtras.length && !gHoje.length;
    const linha = (t: string, f: (s: typeof r) => number, forte = false) => <tr><th scope="row">{t}</th>{serie.map((s) => <td key={s.ym} style={{ fontWeight: forte ? 700 : 400 }}>{din(Math.round(f(s))).replace("R$ ", "")}</td>)}</tr>;
    const pior = [...ant.gastos.reduce((q, x) => q.set(x.categoria, (q.get(x.categoria) ?? 0) + x.valor), new Map<string, number>())].sort((a, z) => z[1] - a[1])[0], ante = serie[1], abAnt = ant.receitas.filter((x) => x.s !== "pago");
    return <>
      <section className="card">{mes(<>{btReceita}{btDespesa("")}</>)}
        <div className="fin-stats"><Stat tom="violeta" ic={<TrendingUp size={18} />} label="Faturamento" v={din(r.entra)} n={dif(r.entra, ant.entra, ant.ym)} /><Stat tom="aviso" ic={<TrendingDown size={18} />} label="Despesas" v={din(r.sai)} n={`${din(r.pago)} já pagos`} />
          <Stat tom={r.lucro < 0 ? "ruim" : "ok"} ic={<PiggyBank size={18} />} label={r.lucro < 0 ? "Prejuízo previsto" : "Lucro previsto"} v={din(r.lucro)} n={r.entra ? `${Math.round(r.lucro / r.entra * 100)}% do que entra` : "Nenhuma receita no mês"} /><Stat tom={atras.length ? "ruim" : "ok"} ic={<AlarmClock size={18} />} label="Atrasado" v={din(total(atras))} n={atras.length ? `${plural(nAtras, "cliente", "clientes")}, há ${plDias(diasEntre(atras[0].dia, hoje))}` : "Ninguém está devendo"} /></div>
        <Prog label="Já recebido no mês" a={r.recebido} b={r.entra} /></section>
      <section className="card"><div className="row nowrap"><Ic tom="violeta"><Wallet size={18} /></Ic><div className="grow"><h2 className="fin-h2">O Financeiro separou para você</h2><p>Ele avisa e prepara. Nada é enviado sozinho.</p></div></div>
        {atras.map((x) => <Aviso key={x.id} tom="ruim" ic={<AlarmClock size={18} />} t={`${nome(x.clienteId)} atrasou ${plDias(diasEntre(x.dia, hoje))}`} s={`${din(x.valor)}, venceu em ${diaLongo(x.dia)}. ${x.cobradoEm ? `Mensagem aberta em ${diaLongo(x.cobradoEm)}.` : "A mensagem de cobrança está pronta."}`}>{lanca && <button className="btn primary" onClick={() => setJanela({ k: "cobrar", r: x })}>Ver mensagem</button>}</Aviso>)}
        {vencem.map((x) => <Aviso key={x.id} tom="aviso" ic={<Sun size={18} />} t={`${nome(x.clienteId)} vence hoje`} s={`${din(x.valor)}, por ${(x.contrato.forma ?? "PIX").replace(/^(?!PIX)./, (q) => q.toLowerCase())}. Confira se o pagamento entrou.`}><Link className="btn" to={rota("receitas")}>Ver receitas</Link></Aviso>)}
        {gAtras.length > 0 && <Aviso tom="aviso" ic={<Receipt size={18} />} t={`${plural(gAtras.length, "despesa venceu", "despesas venceram")} sem marcar como paga`} s={`${gAtras.slice(0, 3).map((x) => x.nome).join(", ")}${gAtras.length > 3 ? ` e mais ${gAtras.length - 3}` : ""}. Total de ${din(total(gAtras))}.`}><Link className="btn" to={gAtras[0].mes === thisMonth() ? "/financeiro/despesas" : `/financeiro/despesas?mes=${gAtras[0].mes}`}>Ver despesas</Link></Aviso>}
        {gHoje.length > 0 && <Aviso tom="aviso" ic={<Sun size={18} />} t={`Hoje é dia de pagar ${gHoje.map((x) => x.nome).join(", ")}`} s={`Total de ${din(total(gHoje))}.`}><Link className="btn" to={rota("despesas")}>Ver despesas</Link></Aviso>}
        {fim.map((x) => <Aviso key={x.id} tom="violeta" ic={<CalendarClock size={18} />} t={`O contrato de ${nome(x.clienteId)} acaba em ${diaLongo(x.fim!)}`} s={`São ${din(x.valor)} ${x.cada === 1 ? "por mês" : `por cobrança (${CADA.find((k) => k.k === x.cada)?.n.toLowerCase()})`}. A previsão dos meses seguintes já conta sem ele.`}>{lanca && <button className="btn" onClick={() => setJanela({ k: "receita", c: x })}>Ver contrato</button>}</Aviso>)}
        {conf.map((x) => <Aviso key={x.id} tom="violeta" ic={<Info size={18} />} t={`Confira o contrato de ${nome(x.clienteId)}`} s={`${din(x.valor)} por mês veio da ficha antiga do cliente. O dia ${x.dia} é um palpite.`}>{lanca && <button className="btn" onClick={() => setJanela({ k: "receita", c: x })}>Conferir</button>}</Aviso>)}
        {parados.map((x) => <Aviso key={`parado-${x.id}`} tom="aviso" ic={<Info size={18} />} t={`${nome(x.clienteId)} não está mais ativo`} s={`O contrato de ${din(x.valor)} continua criando cobrança. Se acabou, coloque a data final.`}>{lanca && <button className="btn" onClick={() => setJanela({ k: "receita", c: x })}>Ver contrato</button>}</Aviso>)}
        {nada && <p className="muted" style={{ margin: 0 }}>Nada pedindo a sua atenção agora.</p>}</section>
      <div className="fin-dupla">
        <section className="card" style={{ flex: "2 1 520px" }}><div><h2 className="fin-h2">Mês a mês</h2><p>Três meses para trás, o escolhido e os três seguintes, pelos contratos ativos.</p></div>
          <div className="fin-legenda"><span><i style={{ background: "var(--violet)" }} />Faturamento</span><span><i style={{ background: "var(--warn)" }} />Despesas</span><span><i className="prev" />Tracejado: previsão</span></div>
          <div className="tbl-wrap fin-graf"><table><thead><tr><td />{serie.map((s) => <td key={s.ym} className="fin-bars"><div>{([["e", s.entra, "Faturamento"], ["s", s.sai, "Despesas"]] as const).map(([k, v, n]) => <i key={k} className={`${k} ${futuro(s.ym) ? "prev" : ""}`} style={{ height: `${v ? Math.max(1.5, v / max * 100) : 0}%` }} title={`${n} de ${nomeMes(s.ym)}: ${din(v)}${futuro(s.ym) ? " (previsão)" : ""}`} />)}</div></td>)}</tr>
            <tr><td />{serie.map((s) => <th key={s.ym} scope="col"><span className={s.ym === ym ? "atual" : ""}>{mesCurto(s.ym)}</span></th>)}</tr></thead><tbody>{linha("Faturamento", (s) => s.entra)}{linha("Despesas", (s) => s.sai)}{linha("Lucro", (s) => s.lucro, true)}</tbody></table></div></section>
        <section className="card" style={{ flex: "1 1 280px" }}><div><h2 className="fin-h2">Para onde vai o dinheiro</h2><p>{din(r.sai)} em {nomeMes(ym)}</p></div>
          {cats.map((x) => <div key={x.k} className="col" style={{ gap: 6 }}><div className="row nowrap" style={{ fontSize: 13 }}><span className="muted" style={{ display: "flex" }}>{ICONE[x.k]}</span><span className="grow">{x.k}</span><b>{din(x.v)}</b></div><Bar pct={x.v / cats[0].v * 100} color="var(--warn)" /></div>)}
          {!cats.length && <p className="muted">Nenhuma despesa neste mês.</p>}<Link className="btn" to={rota("despesas")}>Ver despesas</Link></section>
      </div>
      {(ant.entra > 0 || ant.sai > 0) && <section className="card dark"><div className="row nowrap"><Ic tom="violeta"><Wallet size={18} /></Ic><h2 className="fin-h2">Resumo de {nomeMes(ant.ym)}</h2></div><p style={{ margin: 0, lineHeight: 1.6, maxWidth: 760, color: "var(--on-dark)" }}>
        {ant.ym < thisMonth() ? `O faturamento foi de ${din(ant.entra)} e as despesas, de ${din(ant.sai)}.` : `Estão previstos ${din(ant.entra)} de faturamento e ${din(ant.sai)} de despesas.`} {ant.lucro < 0 ? `Faltaram ${din(-ant.lucro)}` : `Sobraram ${din(ant.lucro)}`}{ante.entra || ante.sai ? (ant.lucro === ante.lucro ? `, igual a ${nomeMes(ante.ym)}` : `, ${din(Math.abs(ant.lucro - ante.lucro))} a ${ant.lucro > ante.lucro ? "mais" : "menos"} que em ${nomeMes(ante.ym)}`) : ""}. {ant.receitas.length ? (abAnt.length ? `Falta receber ${din(total(abAnt))}.` : "Todos os clientes pagaram.") : ""} {pior ? `A maior despesa foi ${pior[0].toLowerCase() === "equipe" ? "a equipe" : pior[0].toLowerCase()}.` : ""}</p></section>}
    </>;
  };

  // ---------- Receitas
  const receitas = () => {
    const todas = [...velhos.receitas, ...r.receitas]; const S = { todos: todas, atrasado: todas.filter((x) => x.s === "atrasado"), vencer: todas.filter((x) => x.s === "hoje" || x.s === "vencer"), pago: todas.filter((x) => x.s === "pago") };
    const ordem = { atrasado: 0, hoje: 1, vencer: 2, pago: 3 }, lista = [...S[filtro]].sort((a, z) => ordem[a.s] - ordem[z.s] || a.dia.localeCompare(z.dia));
    const ks = [...dados.contratos].sort((a, z) => Number(encerrado(a, hoje)) - Number(encerrado(z, hoje)) || z.valor - a.valor), mensal = ks.filter((x) => x.cada && !encerrado(x, hoje)).reduce((s, x) => s + x.valor / x.cada, 0);
    return <>
      <section className="card">{mes(btReceita)}
        <div className="fin-stats">{([["todos", "Todas"], ["atrasado", "Atrasadas"], ["vencer", "A receber"], ["pago", "Recebidas"]] as const).map(([k, n]) => <button key={k} className="fin-stat" aria-pressed={filtro === k} onClick={() => setFiltro(k)}><span style={{ fontSize: 13, fontWeight: 600 }}>{n} ({S[k].length})</span><b>{din(total(S[k]))}</b></button>)}</div>
        <Prog label="Já recebido no mês" a={r.recebido} b={r.entra} /></section>
      <section className="card"><div><h2 className="fin-h2">Pagamentos de {nomeMes(ym)}</h2><p>Toque em “Recebi” quando o dinheiro cair na conta.{velhos.receitas.length > 0 && " Os atrasados de meses anteriores também aparecem aqui."}</p></div>
        {lista.map((x) => <div key={x.id} className="fin-linha"><div className="fin-dia" data-tom={TOM[x.s]}><b>{parseDay(x.dia).getDate()}</b><span>{mesCurto(x.mes)}</span></div>
          <div className="fin-quem"><b>{nome(x.clienteId)}</b><div><b data-tom={TOM[x.s]}>{textoSituacao(x, hoje)}</b> · {x.contrato.servico} · {x.contrato.forma ?? "PIX"}</div></div><b className="fin-valor">{din(x.valor)}</b>
          {lanca && <div className="fin-acoes">{x.s === "atrasado" && <button className="btn" onClick={() => setJanela({ k: "cobrar", r: x })}><MessageCircle size={16} />Cobrar</button>}{x.s === "pago" ? <button className="btn" onClick={() => pagar(x, false)}><Undo2 size={16} />Desfazer</button> : <button className="btn fin-sim" onClick={() => pagar(x, true)}><Check size={16} />Recebi</button>}</div>}</div>)}
        {!lista.length && (r.receitas.length ? <p className="muted" style={{ textAlign: "center", padding: 20, margin: 0 }}>Nada aqui neste mês.</p> : <Empty title="Nenhum pagamento neste mês" action={btReceita}>Cadastre o contrato de cada cliente. A cobrança do mês aparece sozinha.</Empty>)}</section>
      <section className="card"><div className="row"><div className="grow" style={{ flexBasis: 220 }}><h2 className="fin-h2">Contratos</h2><p>Cada contrato cria sozinho a cobrança do mês, no dia combinado.</p></div>{lanca && <button className="btn" onClick={() => setJanela({ k: "receita" })}><Plus size={16} />Novo contrato</button>}</div>
        {ks.length > 0 && <div className="tbl-wrap"><table className="tbl fin-tbl"><thead><tr><th style={{ width: "25%" }}>Cliente</th><th style={{ width: "24%" }}>Serviço</th><th className="num" style={{ width: "19%" }}>Valor</th><th style={{ width: "10%" }}>Vence</th><th style={{ width: "22%" }}>Vai até</th></tr></thead>
          <tbody>{ks.map((x) => <tr key={x.id} style={encerrado(x, hoje) ? { opacity: .65 } : undefined}><th scope="row">{lanca ? <button className="fin-link" onClick={() => setJanela({ k: "receita", c: x })}>{nome(x.clienteId)}</button> : nome(x.clienteId)}</th><td data-l="Serviço">{x.servico}</td><td data-l="Valor" className="num">{din(x.valor)}<span className="muted small"> {x.cada ? CADA.find((k) => k.k === x.cada)?.n.toLowerCase() : "uma vez"}</span></td><td data-l="Vence">{x.cada ? `Dia ${x.dia ?? Number(x.inicio.slice(8))}` : fmtDay(x.inicio)}</td>
            <td data-l="Vai até">{!x.cada ? "—" : x.fim ? `${fmtDay(x.fim)} de ${x.fim.slice(0, 4)}` : "Sem data para acabar"} {x.conferir ? <span className="pill warn">Conferir</span> : x.cada && encerrado(x, hoje) ? <span className="pill">Encerrado</span> : acabando([x], hoje).length ? <span className="pill warn">Acaba logo</span> : null}</td></tr>)}</tbody>
          <tfoot><tr><th scope="row" colSpan={2}>Média por mês, contratos ativos</th><td className="num">{din(mensal)}</td><td colSpan={2} /></tr></tfoot></table></div>}</section>
    </>;
  };

  // ---------- Despesas
  const despesas = () => {
    const aberto = r.gastos.filter((x) => x.s !== "pago"), rep = r.gastos.filter((x) => x.cada === 1), de = (x: Gasto) => { const k = Object.keys(x.partes).filter((i) => x.partes[i]); return !k.length || (k.length === 1 && !k[0]) ? "Geral" : k.length === 1 ? nome(k[0]) : plural(k.filter(Boolean).length, "cliente", "clientes") + (k.includes("") ? " + geral" : ""); };
    const grupos = CATEGORIAS.map((k) => ({ k, l: r.gastos.filter((x) => x.categoria === k) })).filter((x) => x.l.length || (x.k === "Equipe" && (lanca || dados.equipe.length)));
    return <>
      <section className="card">{mes(btDespesa("primary"))}
        <div className="fin-stats"><Stat tom="aviso" ic={<TrendingDown size={18} />} label="Total do mês" v={din(r.sai)} n={dif(r.sai, ant.sai, ant.ym)} /><Stat tom="ok" ic={<Check size={18} />} label="Pago" v={din(r.pago)} n={plural(r.gastos.length - aberto.length, "despesa", "despesas")} /><Stat tom="violeta" ic={<CalendarClock size={18} />} label="A pagar" v={din(total(aberto))} n={aberto.length ? `${plural(aberto.length, "despesa", "despesas")}, até o dia ${parseDay(aberto[aberto.length - 1].dia).getDate()}` : "Tudo pago"} /><Stat tom="neutro" ic={<Repeat size={18} />} label="Se repete todo mês" v={din(total(rep))} n="Entra sozinho no próximo mês" /></div>
        <Prog label="Já pago no mês" a={r.pago} b={r.sai} /></section>
      {grupos.map(({ k, l }) => <section key={k} className="card"><div className="row nowrap"><Ic tom="aviso">{ICONE[k]}</Ic><h2 className="fin-h2 grow">{k}</h2><b className="fin-total">{din(total(l))}</b></div>
        {k === "Equipe" && <PessoasEquipe fora={(id) => foraNoMes(cli(id), ym)} pessoas={dados.equipe} receitas={r.receitas} lanca={lanca} abrir={(p) => setJanela({ k: "pessoa", p })} />}
        {l.length > 0 && <div className="tbl-wrap"><table className="tbl fin-tbl"><thead><tr><th style={{ width: "25%" }}>Despesa</th><th style={{ width: "15%" }}>De quem é</th><th style={{ width: "13%" }}>Repete</th><th style={{ width: "10%" }}>Data</th><th className="num" style={{ width: "13%" }}>Valor</th><th style={{ width: "24%" }}>Situação</th></tr></thead>
          <tbody>{l.map((x) => <tr key={x.id}><th scope="row">{lanca ? <button className="fin-link" onClick={() => setJanela(x.pessoa ? { k: "pessoa", p: x.pessoa } : { k: "despesa", d: x.despesa })}>{x.nome}</button> : x.nome}{x.detalhe && <div className="small muted" style={{ fontWeight: 400 }}>{x.detalhe}</div>}</th><td data-l="De quem é">{de(x)}</td><td data-l="Repete">{x.cada ? CADA.find((q) => q.k === x.cada)?.n : "Só este mês"}</td><td data-l="Data">{fmtDay(x.dia)}</td>
            <td data-l="Valor" className="num"><b>{din(x.valor)}</b>{lanca && x.s !== "pago" && x.cada > 0 && <button className="fin-lapis" aria-label={`Mudar o valor de ${x.nome} só neste mês`} title="Mudar só neste mês" onClick={() => setJanela({ k: "ajuste", g: x })}><Pencil size={14} /></button>}</td>
            <td><div className="row nowrap" style={{ justifyContent: "space-between" }}><span className={`pill ${PILL[x.s]}`} title={x.pagoEm ? textoSituacao(x, hoje, false) : undefined}>{x.s === "pago" ? "Pago" : x.s === "vencer" ? `Vence dia ${parseDay(x.dia).getDate()}` : textoSituacao(x, hoje, false)}</span>{lanca && (x.s === "pago" ? <button className="btn sm" aria-label={`Desfazer ${x.nome}`} onClick={() => pagar(x, false)}>Desfazer</button> : <button className="btn sm fin-sim" aria-label={`Paguei ${x.nome}`} onClick={() => pagar(x, true)}><Check size={14} />Paguei</button>)}</div></td></tr>)}</tbody></table></div>}</section>)}
      {!r.gastos.length && <Empty title="Nenhuma despesa neste mês" action={btDespesa("primary")}>O que se repete entra sozinho nos próximos meses.</Empty>}
      <div className="fin-info violeta"><Info size={18} /><span>A verba de anúncio que o cliente paga direto na Meta não entra aqui, porque esse dinheiro não passa pela Spectra.</span></div>
    </>;
  };

  // ---------- Por cliente
  const clientesTela = () => {
    const meta = config.metaSobra, baixo = porC.linhas.filter((l) => l.pct === null ? l.direto > 0 : l.pct < meta), pct = r.entra ? Math.round(r.lucro / r.entra * 100) : null;
    return <>
      <section className="card">{mes()}<div className="fin-stats"><Stat tom="violeta" ic={<TrendingUp size={18} />} label="Clientes pagam" v={din(r.entra)} n={plural(porC.linhas.filter((l) => l.paga).length, "cliente no mês", "clientes no mês")} /><Stat tom="aviso" ic={<Users size={18} />} label="Gasto direto" v={din(porC.direto)} n="O que foi usado em cada cliente" /><Stat tom="neutro" ic={<Receipt size={18} />} label="Gastos gerais" v={din(porC.gerais)} n="Divididos entre todos" /><Stat tom={r.lucro < 0 ? "ruim" : "ok"} ic={<PiggyBank size={18} />} label="Sobra" v={din(r.lucro)} n={pct === null ? "Nenhuma receita no mês" : `${pct}%, ${pct >= meta ? "dentro" : "abaixo"} da meta de ${meta}%`} /></div></section>
      {baixo.length > 0 && <Aviso tom="aviso" ic={<Info size={18} />} t={plural(baixo.length, "cliente abaixo da meta", "clientes abaixo da meta")} s={`${baixo.map((l) => `${nome(l.clienteId)}${l.pct === null ? "" : ` (${l.pct}%)`}`).join(", ")}.`} />}
      <section className="card"><div><h2 className="fin-h2">Quanto sobra de cada cliente</h2><p>Do que mais rende para o que menos rende.</p></div>
        {porC.linhas.length ? <div className="tbl-wrap"><table className="tbl fin-tbl"><thead><tr><th style={{ width: "22%" }}>Cliente</th><th className="num" style={{ width: "11%" }}>Paga</th><th className="num" style={{ width: "12%" }}>Gasto direto</th><th className="num" style={{ width: "13%" }}>Gastos gerais</th><th className="num" style={{ width: "12%" }}>Sobra</th><th style={{ width: "30%" }}>Quanto sobra, em %</th></tr></thead>
          <tbody>{porC.linhas.map((l) => { const ok = l.pct !== null && l.pct >= meta; return <tr key={l.clienteId}><th scope="row"><Link to={`/clientes/${l.clienteId}`} style={{ color: "var(--text)" }}>{nome(l.clienteId)}</Link></th><td data-l="Paga" className="num">{din(l.paga)}</td><td data-l="Gasto direto" className="num">{din(l.direto)}</td><td data-l="Gastos gerais" className="num">{din(l.geral)}</td><td data-l="Sobra" className="num"><b>{din(l.sobra)}</b></td><td><div className="row nowrap"><Bar pct={l.pct ?? 0} color={ok ? "var(--ok)" : "var(--warn)"} style={{ flex: 1 }} /><b style={{ width: 44, textAlign: "right" }}>{l.pct === null ? "—" : `${l.pct}%`}</b><span className={`pill ${ok ? "ok" : "warn"}`}>{ok ? "Boa" : "Abaixo da meta"}</span></div></td></tr>; })}</tbody>
          <tfoot><tr><th scope="row">Total</th><td data-l="Paga" className="num">{din(r.entra)}</td><td data-l="Gasto direto" className="num">{din(porC.direto)}</td><td data-l="Gastos gerais" className="num">{din(porC.gerais)}</td><td data-l="Sobra" className="num">{din(r.lucro)}</td><td>{pct === null ? "" : `${pct}% no total`}</td></tr></tfoot></table></div> : <Empty title="Nenhum cliente com receita ou gasto neste mês" action={btReceita} />}</section>
      {isAdmin && <Regras key={`${config.metaSobra}|${config.pix}`} config={config} />}
    </>;
  };

  return (
    <main className="main fin">
      <section className="page-head"><div className="grow"><h1 className="h1">{TOPO[aba][0]}</h1><p className="muted" style={{ margin: "8px 0 0" }}>{TOPO[aba][1]}</p></div>
        {isAdmin && <button className="btn" onClick={() => setJanela({ k: "quem" })}><Lock size={16} />{config.quemVe === "eu" ? "Só você vê" : config.quemVe === "equipe" ? "A equipe vê" : "Você e quem escolheu"}</button>}</section>
      <nav className="tabs" aria-label="Financeiro">{ABAS.map(([k, n]) => <NavLink key={k} end to={rota(k)} className={({ isActive }) => `tab ${isActive ? "active" : ""}`}>{n}</NavLink>)}</nav>
      {erro ? <Empty title="Não consegui abrir o Financeiro">{erro}</Empty> : carrega ? <p className="muted">Carregando…</p> : aba === "receitas" ? receitas() : aba === "despesas" ? despesas() : aba === "por-cliente" ? clientesTela() : visao()}
      {janela?.k === "receita" && <ReceitaModal contrato={janela.c} clientes={janela.c && !ativos.some((x) => x.id === janela.c!.clienteId) ? clientes : ativos} dados={dados} onClose={() => setJanela(null)} />}
      {janela?.k === "despesa" && <DespesaModal despesa={janela.d} clientes={ativos} dados={dados} onClose={() => setJanela(null)} />}
      {janela?.k === "pessoa" && <EquipeModal pessoa={janela.p} clientes={ativos} dados={dados} receitas={r.receitas} ym={ym} onClose={() => setJanela(null)} />}
      {janela?.k === "cobrar" && <CobrancaModal r={janela.r} cliente={cli(janela.r.clienteId)} config={config} atual={baixa(janela.r.id)} onClose={() => setJanela(null)} />}
      {janela?.k === "ajuste" && <AjusteModal gasto={janela.g} atual={baixa(janela.g.id)} onClose={() => setJanela(null)} />}
      {janela?.k === "quem" && <QuemVeModal config={config} onClose={() => setJanela(null)} />}
    </main>
  );
}

function Regras({ config }: { config: ConfigFin }) {
  const toast = useToast(); const [meta, setMeta] = useState(String(config.metaSobra)), [pix, setPix] = useState(config.pix ?? "");
  const salvar = async () => { const n = Number(meta); if (!(n >= 0 && n <= 100) || meta === "") return toast("A meta vai de 0 a 100."); try { await saveDoc<ConfigFin>("fin_config", { ...config, metaSobra: n, pix: pix.trim() }, "geral"); recarregar("fin_config"); toast("Salvo."); } catch (e) { toast(errMsg(e)); } };
  return (
    <section className="card"><div><h2 className="fin-h2">Como a conta é feita</h2><p>Os gastos gerais são divididos pelo valor que cada cliente paga: quem paga mais carrega uma parte maior.</p></div>
      <div className="grid g2"><Field label="Meta de sobra por cliente (%)" hint="Abaixo disso, o cliente aparece com aviso."><input className="in" type="number" min={0} max={100} value={meta} onChange={(e) => setMeta(e.target.value)} /></Field>
        <Field label="Chave Pix da Spectra" hint="Entra sozinha na mensagem de cobrança."><input className="in" value={pix} onChange={(e) => setPix(e.target.value)} /></Field></div>
      <button className="btn" style={{ alignSelf: "flex-start" }} onClick={salvar}>Salvar</button></section>
  );
}
