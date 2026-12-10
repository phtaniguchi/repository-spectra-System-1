import { useState } from "react";
import { Brain as BrainIcon, Trash2 } from "lucide-react";
import { sb } from "@/lib/supabase";
import { useDocs } from "@/lib/db";
import { useMemoria } from "@/lib/hooks";
import { giveXp } from "@/lib/game";
import { fmtDateTime } from "@/lib/format";
import type { Briefing, Memoria } from "@/lib/types";
import AgentButton from "@/components/AgentButton";
import { Empty, Field, Xp, errMsg, useToast } from "@/components/ui";
import { useCliente } from "./ClientLayout";

const CATS: { k: Memoria["categoria"]; n: string; d: string }[] = [
  { k: "posicionamento", n: "Posicionamento", d: "Como a marca quer ser vista" },
  { k: "publico", n: "Público", d: "Quem compra, quem decide, dores" },
  { k: "tom", n: "Tom de voz", d: "Como fala e como não fala" },
  { k: "oferta", n: "Ofertas", d: "O que vende, prioridades, preços liberados" },
  { k: "regra", n: "Regras", d: "Combinados que valem sempre" },
  { k: "compliance", n: "Compliance", d: "Conselhos, alegações, dados sensíveis" },
  { k: "recusa", n: "Recusas", d: "O que o cliente já recusou e por quê" },
  { k: "aprendizado", n: "Aprendizados", d: "O que funcionou nos resultados" },
];
const FONTE: Record<Memoria["fonte"], string> = { briefing: "Briefing", analise: "Análise", feedback: "Feedback na fila", manual: "Manual", resultado: "Resultado", agente: "Agente" };

export default function Brain() {
  const { cliente: c } = useCliente();
  const toast = useToast();
  const { rows } = useMemoria(c.id);
  const { items: briefings } = useDocs<Briefing>("briefings", [["clienteId", c.id]]);
  const [cat, setCat] = useState<Memoria["categoria"]>("regra");
  const [texto, setTexto] = useState("");
  const [filtro, setFiltro] = useState<string>("");

  const add = async () => {
    if (!texto.trim()) return;
    try {
      const { error } = await sb.from("marca_memoria").insert({ cliente_id: c.id, categoria: cat, texto: texto.trim(), fonte: "manual" });
      if (error) throw error;
      await giveXp("memoria_marca", c.id, c.id);
      setTexto(""); toast("Regra registrada. Todos os agentes passam a seguir.", 5);
    } catch (e) { toast(errMsg(e)); }
  };
  const toggle = async (m: Memoria) => { await sb.from("marca_memoria").update({ ativo: !m.ativo }).eq("id", m.id); };
  const remove = async (m: Memoria) => { await sb.from("marca_memoria").delete().eq("id", m.id); toast("Regra removida."); };
  const list = rows.filter((m) => !filtro || m.categoria === filtro);

  return (
    <>
      <section className="card dark" style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 18 }}>
        <BrainIcon size={40} color="var(--amber-light)" />
        <div className="grow" style={{ flex: "1 1 360px" }}><p className="eb">MEMÓRIA ÚNICA DOS AGENTES</p><h2 className="h2">Cérebro da marca de {c.nome}</h2>
          <p className="small" style={{ color: "var(--on-dark-2)", margin: 0 }}>Tudo o que os agentes leem antes de trabalhar para este cliente. Cada ajuste explicado na fila vira uma linha aqui; quanto mais completo, menos retrabalho.</p></div>
        <div className="col" style={{ gap: 4 }}><span style={{ fontSize: 30, fontWeight: 700 }}>{rows.filter((m) => m.ativo).length}</span><span className="small" style={{ color: "var(--on-dark-2)" }}>regras ativas</span></div>
        <AgentButton className="btn amber" agente="estrategista" acao="extrair_memoria" clienteId={c.id} disabled={!briefings[0]?.respostas}
          title={briefings[0]?.respostas ? undefined : "Preencha as respostas do briefing primeiro"}
          entrada={() => ({ tarefa: "Leia o briefing e devolva em 'memorias' as regras essenciais da marca, uma por linha, sem repetir o que já está no cérebro.", respostas: briefings[0]?.respostas })}>Extrair do briefing</AgentButton>
      </section>

      <section className="card">
        <div className="row" style={{ alignItems: "flex-end" }}>
          <Field label="Categoria" style={{ width: 200 }}><select className="sel" value={cat} onChange={(e) => setCat(e.target.value as Memoria["categoria"])}>{CATS.map((x) => <option key={x.k} value={x.k}>{x.n}</option>)}</select></Field>
          <Field label="Nova regra ou aprendizado" style={{ flex: "1 1 360px" }}><input className="in" value={texto} onChange={(e) => setTexto(e.target.value)} onKeyDown={(e) => e.key === "Enter" && add()} placeholder="Ex.: preços e prazos só aparecem no conteúdo depois de aprovados pelo Pedro." /></Field>
          <button className="btn primary" onClick={add}>Adicionar <Xp>+5</Xp></button>
        </div>
        <div className="row" style={{ gap: 6 }}>
          <button className={`chip ${!filtro ? "on" : ""}`} onClick={() => setFiltro("")}>Tudo {rows.length}</button>
          {CATS.map((x) => <button key={x.k} className={`chip ${filtro === x.k ? "on" : ""}`} title={x.d} onClick={() => setFiltro(x.k)}>{x.n} {rows.filter((m) => m.categoria === x.k).length}</button>)}
        </div>
        {list.map((m) => (
          <div key={m.id} className="list-row" style={{ opacity: m.ativo ? 1 : 0.5 }}>
            <span className="pill violet" style={{ minWidth: 100, justifyContent: "center" }}>{CATS.find((x) => x.k === m.categoria)?.n}</span>
            <div className="grow"><div>{m.texto}</div><div className="small muted">{FONTE[m.fonte]} · {fmtDateTime(m.criado_em)}</div></div>
            <label className="row small"><input type="checkbox" checked={m.ativo} onChange={() => toggle(m)} />Ativa</label>
            <button className="btn sm icon danger" aria-label="Remover regra" onClick={() => remove(m)}><Trash2 size={14} /></button>
          </div>
        ))}
        {!list.length && <Empty title="O cérebro ainda está vazio.">Adicione regras à mão, extraia do briefing ou peça ajustes explicados na fila: tudo vem parar aqui.</Empty>}
      </section>
    </>
  );
}
