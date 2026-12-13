import { useState } from "react";
import { Trash2 } from "lucide-react";
import { deleteDoc, saveDoc, useDocs } from "@/lib/db";
import { fmtDay, MESES_CURTOS } from "@/lib/format";
import type { DataEstrategica } from "@/lib/types";
import AgentButton from "@/components/AgentButton";
import { Empty, Field, errMsg, useToast } from "@/components/ui";
import { useCliente } from "./ClientLayout";

export default function Dates() {
  const { cliente: c } = useCliente();
  const toast = useToast();
  const [ano, setAno] = useState(new Date().getFullYear());
  const { items } = useDocs<DataEstrategica>("datas_estrategicas", [["clienteId", c.id]]);
  const doAno = items.filter((d) => d.ano === ano).sort((a, b) => a.data.localeCompare(b.data));
  const [nova, setNova] = useState({ data: "", nome: "", ideia: "" });
  const add = async () => {
    if (!nova.data || !nova.nome) return;
    try { await saveDoc<DataEstrategica>("datas_estrategicas", { clienteId: c.id, ano: Number(nova.data.slice(0, 4)), ...nova }); setNova({ data: "", nome: "", ideia: "" }); toast("Data adicionada."); } catch (e) { toast(errMsg(e)); }
  };

  return (
    <section className="card">
      <div className="row" style={{ alignItems: "flex-end" }}>
        <div className="grow"><p className="eb">DATAS ESTRATÉGICAS</p><h2 className="h2">O ano da marca, mapeado.</h2><p className="small muted" style={{ margin: 0 }}>Feriados e oportunidades editoriais pesquisados para o nicho. O calendário considera as datas salvas no período.</p></div>
        <Field label="Ano" style={{ width: 120 }}><input className="in" type="number" value={ano} onChange={(e) => setAno(Number(e.target.value))} /></Field>
        <AgentButton agente="estrategista" acao="buscar_datas" clienteId={c.id} entrada={() => ({ ano, nicho: c.segmento, cidade: c.cidade, instrucao: "Liste feriados nacionais, datas do nicho e oportunidades locais. Em 'resultado', uma data por linha no formato 'AAAA-MM-DD — Nome — ideia de pauta'." })}>Buscar datas</AgentButton>
      </div>
      <div className="grid g7" style={{ gridTemplateColumns: "repeat(12, minmax(0,1fr))", gap: 6 }}>
        {MESES_CURTOS.map((m, i) => <div key={m} className="small" style={{ background: "var(--soft-2)", borderRadius: 10, padding: "8px 4px", textAlign: "center", color: "var(--muted)" }}>{m}<div style={{ fontWeight: 700, color: "var(--text)" }}>{doAno.filter((d) => Number(d.data.slice(5, 7)) === i + 1).length}</div></div>)}
      </div>
      {doAno.map((d) => (
        <div key={d.id} className="list-row"><span className="pill violet" style={{ minWidth: 80, justifyContent: "center" }}>{fmtDay(d.data)}</span><div className="grow"><b>{d.nome}</b>{d.ideia && <div className="small muted">{d.ideia}</div>}</div>
          <button className="btn sm icon danger" aria-label={`Remover ${d.nome}`} onClick={() => deleteDoc("datas_estrategicas", d.id)}><Trash2 size={14} /></button></div>
      ))}
      {!doAno.length && <Empty title="Nenhuma data salva para este ano." />}
      <div className="row" style={{ alignItems: "flex-end", borderTop: "1px solid var(--line-2)", paddingTop: 12 }}>
        <Field label="Data"><input className="in" type="date" value={nova.data} onChange={(e) => setNova({ ...nova, data: e.target.value })} /></Field>
        <Field label="Nome" style={{ flex: "1 1 200px" }}><input className="in" value={nova.nome} onChange={(e) => setNova({ ...nova, nome: e.target.value })} /></Field>
        <Field label="Ideia de pauta" style={{ flex: "2 1 260px" }}><input className="in" value={nova.ideia} onChange={(e) => setNova({ ...nova, ideia: e.target.value })} /></Field>
        <button className="btn" onClick={add}>Adicionar data</button>
      </div>
    </section>
  );
}
