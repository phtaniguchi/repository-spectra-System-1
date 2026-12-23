import { useState } from "react";
import { CalendarHeart, CalendarPlus, ChevronLeft, ChevronRight, Trash2 } from "lucide-react";
import { deleteDoc, saveDoc, useDocs } from "@/lib/db";
import { useEtapa } from "@/lib/etapa";
import { fmtDay, MESES, MESES_CURTOS, parseDay, plural, today } from "@/lib/format";
import type { DataEstrategica } from "@/lib/types";
import AgentButton from "@/components/AgentButton";
import { EtapaTopo, QuadroTitulo } from "@/components/Etapa";
import { Empty, Field, errMsg, useToast } from "@/components/ui";
import { useCliente } from "./ClientLayout";

/** Etapa 06 do Onboarding: feriados e datas do nicho que o calendário considera (#datas). */
export default function Dates() {
  const { cliente: c } = useCliente();
  const toast = useToast();
  const [ano, setAno] = useState(new Date().getFullYear());
  const { items, loading } = useDocs<DataEstrategica>("datas_estrategicas", [["clienteId", c.id]]);
  const doAno = items.filter((d) => d.ano === ano).sort((a, b) => a.data.localeCompare(b.data));
  const hoje = today(), proximas = items.filter((d) => d.data >= hoje).sort((a, b) => a.data.localeCompare(b.data));
  const doMes = (i: number) => doAno.filter((d) => Number(d.data.slice(5, 7)) === i + 1);
  const { ref, aberto, setAberto } = useEtapa("datas", loading);
  const [nova, setNova] = useState({ data: "", nome: "", ideia: "" });
  const add = async () => {
    if (!nova.data || !nova.nome) return;
    try { await saveDoc<DataEstrategica>("datas_estrategicas", { clienteId: c.id, ano: Number(nova.data.slice(0, 4)), ...nova }); setNova({ data: "", nome: "", ideia: "" }); toast("Data adicionada."); } catch (e) { toast(errMsg(e)); }
  };

  return (
    <section className="card etapa-on" data-etapa="06" id="datas" ref={ref}>
      <EtapaTopo icone={CalendarHeart} n="06" ok={!loading && doAno.length > 0} situacao="CALENDÁRIO DO ANO" titulo="Datas estratégicas"
        acoes={aberto !== null && <button className="btn" aria-expanded={aberto} aria-controls="datas-campos" onClick={() => setAberto(!aberto)}>{aberto ? "Recolher" : "Ver e editar"}</button>}>
        {loading ? "Carregando…" : doAno.length ? `${doAno.length} data(s) salva(s) para ${ano}. O calendário considera as do período.` : `Nenhuma data salva para ${ano}.`}</EtapaTopo>

      {aberto === false && proximas.length > 0 && <div className="et-resumo"><span className="small muted">Próximas</span>
        {proximas.slice(0, 3).map((d) => <span key={d.id} className="et-etiqueta"><b>{fmtDay(d.data)}</b> {d.nome}</span>)}</div>}

      {aberto && <div id="datas-campos" className="et-corpo">
        <div className="quadro cor">
          <div className="et-linha">
            <span className="small grow" style={{ flex: "1 1 220px", alignSelf: "center" }}>Feriados e oportunidades editoriais pesquisados para o nicho.</span>
            <div className="ano"><button type="button" aria-label="Ano anterior" onClick={() => setAno(ano - 1)}><ChevronLeft size={18} /></button>
              <input type="number" aria-label="Ano" value={ano} onChange={(e) => setAno(Number(e.target.value))} />
              <button type="button" aria-label="Próximo ano" onClick={() => setAno(ano + 1)}><ChevronRight size={18} /></button></div>
            <AgentButton agente="estrategista" acao="buscar_datas" clienteId={c.id} entrada={() => ({ ano, nicho: c.segmento, cidade: c.cidade, instrucao: "Liste feriados nacionais, datas do nicho e oportunidades locais. Em 'resultado', uma data por linha no formato 'AAAA-MM-DD — Nome — ideia de pauta'." })}>Buscar datas</AgentButton>
          </div>
          <ol className="meses">
            {MESES_CURTOS.map((m, i) => { const n = doMes(i).length; return <li key={m} data-tem={n > 0} data-agora={hoje.slice(0, 7) === `${ano}-${String(i + 1).padStart(2, "0")}`} title={`${MESES[i]}: ${plural(n, "data", "datas")}`}>{m.replace(".", "")}<b>{n}</b></li>; })}
          </ol>
        </div>

        {MESES.map((m, i) => { const lista = doMes(i); return lista.length > 0 && (
          <div key={m} className="mes"><h3>{m}</h3>
            <ul>{lista.map((d) => (
              <li key={d.id} className="data" data-passou={d.data < hoje}>
                <time dateTime={d.data}><b>{d.data.slice(8, 10)}</b>{parseDay(d.data).toLocaleDateString("pt-BR", { weekday: "short" }).replace(".", "")}</time>
                <div className="grow"><b>{d.nome}</b>{d.id === proximas[0]?.id && <span className="pill violet">Próxima</span>}{d.ideia && <span className="small muted">{d.ideia}</span>}</div>
                <button className="lixo" aria-label={`Remover ${d.nome}`} onClick={() => deleteDoc("datas_estrategicas", d.id)}><Trash2 size={15} /></button>
              </li>))}</ul></div>); })}
        {!doAno.length && <Empty title="Nenhuma data salva para este ano." />}

        <div className="quadro tracejado">
          <QuadroTitulo icone={CalendarPlus} titulo="Incluir uma data">Aniversário da marca, lançamento, evento da cidade</QuadroTitulo>
          <div className="et-linha">
            <Field label="Data" style={{ flex: "0 1 160px" }}><input className="in" type="date" value={nova.data} onChange={(e) => setNova({ ...nova, data: e.target.value })} /></Field>
            <Field label="Nome" style={{ flex: "1 1 200px" }}><input className="in" value={nova.nome} onChange={(e) => setNova({ ...nova, nome: e.target.value })} /></Field>
            <Field label="Ideia de pauta" style={{ flex: "2 1 240px" }}><input className="in" value={nova.ideia} onChange={(e) => setNova({ ...nova, ideia: e.target.value })} /></Field>
            <button className="btn dark" onClick={add}>Adicionar data</button>
          </div>
        </div>
      </div>}
    </section>
  );
}
