import { useState } from "react";
import { Link } from "react-router-dom";
import { useClientes, useFila } from "@/lib/hooks";
import { SITUACAO, situacaoGeral, situacoes, type Situacao } from "@/lib/fila";
import { addDays, DIAS, fmtDay, parseDay, today } from "@/lib/format";
import { ETAPAS_POST, type Doc, type Post } from "@/lib/types";
import { Avatar, Bar, Seg, Xp } from "@/components/ui";

const COR: Record<Situacao | "Publicado", string> = { "A fazer": SITUACAO["A fazer"].cor, "Em produção": SITUACAO["Em produção"].cor, "Em aprovação": SITUACAO["Em aprovação"].cor, "Em ajuste": SITUACAO["Em ajuste"].cor, Aprovado: SITUACAO.Aprovado.cor, Publicado: "#15131d" };

export default function Daily() {
  const [view, setView] = useState<"dia" | "semana">("semana");
  const [data, setData] = useState(today());
  const [cliente, setCliente] = useState("");
  const [tipo, setTipo] = useState("");
  const [status, setStatus] = useState("");
  const { ativos: clientes } = useClientes();
  const { posts, cartoes, demandas } = useFila();
  const sit = (p: Doc<Post>) => situacoes(p, p.id, cartoes, demandas);
  const geral = (p: Doc<Post>) => situacaoGeral(sit(p));
  const ini = view === "dia" ? data : addDays(data, -parseDay(data).getDay());
  const dias = view === "dia" ? [ini] : Array.from({ length: 7 }, (_, i) => addDays(ini, i));
  const fim = dias[dias.length - 1];
  const list = posts.filter((p) => p.data && p.data >= ini && p.data <= fim).filter((p) => !cliente || p.clienteId === cliente)
    .filter((p) => !tipo || p.canal === tipo).filter((p) => !status || (status === "Publicado" ? p.publicacao === "Publicado" : geral(p) === status))
    .sort((a, b) => `${a.data}${a.hora}`.localeCompare(`${b.data}${b.hora}`));
  const aprovSemana = list.filter((p) => geral(p) === "Aprovado").length;
  const meta = Math.max(3, Math.ceil(list.length * 0.8));

  return (
    <main className="main">
      <section className="page-head">
        <div className="grow"><p className="eb">PALCO DA SEMANA</p><h1 className="h1">Conteúdo diário.</h1><p className="muted" style={{ margin: 0 }}>Calendário de Feed e Stories de todos os clientes da Spectra.</p></div>
        <div className="card row nowrap" style={{ padding: "12px 16px" }}><div><div className="eb">META DA SEMANA</div><b style={{ fontSize: 18 }}>{aprovSemana} de {meta} aprovados</b></div><Bar pct={(aprovSemana / meta) * 100} color="var(--ok)" style={{ width: 120 }} /><Xp>Mês fechado: conquista</Xp></div>
      </section>
      <section className="card row" style={{ flexDirection: "row" }}>
        <Seg label="Visualização" value={view} onChange={setView} options={[{ k: "dia", n: "Dia" }, { k: "semana", n: "Semana" }]} />
        <button className="btn icon" aria-label={view === "dia" ? "Dia anterior" : "Semana anterior"} onClick={() => setData(addDays(data, view === "dia" ? -1 : -7))}>‹</button>
        <b style={{ minWidth: 200, textAlign: "center" }}>{view === "dia" ? fmtDay(ini) : `${fmtDay(ini)} – ${fmtDay(fim)}`} de {ini.slice(0, 4)}</b>
        <button className="btn icon" aria-label={view === "dia" ? "Próximo dia" : "Próxima semana"} onClick={() => setData(addDays(data, view === "dia" ? 1 : 7))}>›</button>
        <button className="btn" onClick={() => setData(today())}>Hoje</button>
        <span className="grow" />
        <select className="sel" style={{ width: 200 }} aria-label="Filtrar cliente" value={cliente} onChange={(e) => setCliente(e.target.value)}><option value="">Todos os clientes</option>{clientes.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}</select>
        <select className="sel" style={{ width: 170 }} aria-label="Filtrar tipo de conteúdo" value={tipo} onChange={(e) => setTipo(e.target.value)}><option value="">Feed e Stories</option><option>Feed</option><option>Stories</option></select>
        <select className="sel" style={{ width: 170 }} aria-label="Filtrar status" value={status} onChange={(e) => setStatus(e.target.value)}><option value="">Todos os status</option>{Object.keys(COR).map((s) => <option key={s}>{s}</option>)}</select>
      </section>
      <div className="row small muted"><b style={{ color: "var(--text)" }}>{list.length} conteúdos</b> · Horário de Brasília<span className="grow" />{Object.entries(COR).map(([k, c]) => <span key={k} className="row nowrap" style={{ gap: 4 }}><span className="dot" style={{ background: c }} />{k}</span>)}</div>
      <section className="grid" style={{ gridTemplateColumns: `repeat(${dias.length}, minmax(0,1fr))`, gap: 10 }}>
        {dias.map((d) => {
          const doDia = list.filter((p) => p.data === d);
          return (
            <div key={d} className="card" style={{ padding: 12, minHeight: 300, border: d === today() ? "2px solid var(--violet)" : undefined }}>
              <button onClick={() => { setView("dia"); setData(d); }} style={{ border: 0, background: "none", textAlign: "left", padding: 0, cursor: "pointer" }}><span className="small muted">{DIAS[parseDay(d).getDay()]}</span><div style={{ font: "600 26px var(--f-display)" }}>{d.slice(8)}</div></button>
              <span className="small muted">{doDia.length} {doDia.length === 1 ? "item" : "itens"}</span>
              {doDia.map((p) => {
                const c = clientes.find((x) => x.id === p.clienteId);
                const s = sit(p);
                const st = p.publicacao === "Publicado" ? "Publicado" : geral(p);
                return (
                  <Link key={p.id} to={`/clientes/${p.clienteId}/conteudo?post=${p.id}`} className="col" style={{ background: "var(--soft-2)", border: "1px solid var(--line)", borderRadius: 14, padding: 10, gap: 6, textDecoration: "none", color: "var(--text)" }}>
                    <div className="row nowrap small"><Avatar name={c?.nome} color={c?.cor} photo={c?.fotoId} size={22} square /><span className="muted">{c?.nome}</span></div>
                    <b>{p.titulo || "Sem título"}</b><span className="small muted">{p.hora} · {p.formato} · {p.canal}</span>
                    <div className="row nowrap" style={{ gap: 3 }}>{ETAPAS_POST.map((e) => <span key={e.k} style={{ flex: 1, height: 5, borderRadius: 3, background: COR[s[e.k]] }} />)}</div>
                    <span className="small" style={{ fontWeight: 600, color: COR[st] }}>{st}</span>
                  </Link>);
              })}
              {!doDia.length && <div className="empty small" style={{ flex: 1, padding: 10 }}>Sem conteúdo neste dia.</div>}
            </div>);
        })}
      </section>
    </main>
  );
}
