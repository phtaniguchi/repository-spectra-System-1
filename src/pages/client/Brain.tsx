import { useState } from "react";
import { Ban, Brain as BrainIcon, Compass, Lightbulb, ListChecks, MessageCircle, Plus, ShieldCheck, Tag, Trash2, Users, type LucideIcon } from "lucide-react";
import { sb } from "@/lib/supabase";
import { useDocs } from "@/lib/db";
import { useMemoria } from "@/lib/hooks";
import { fmtDateTime, plural } from "@/lib/format";
import type { Briefing, Memoria } from "@/lib/types";
import AgentButton from "@/components/AgentButton";
import { Empty, errMsg, useToast } from "@/components/ui";
import { useCliente } from "./ClientLayout";

const CATS: { k: Memoria["categoria"]; n: string; d: string; I: LucideIcon }[] = [
  { k: "posicionamento", n: "Posicionamento", d: "Como a marca quer ser vista", I: Compass },
  { k: "publico", n: "Público", d: "Quem compra, quem decide, dores", I: Users },
  { k: "tom", n: "Tom de voz", d: "Como fala e como não fala", I: MessageCircle },
  { k: "oferta", n: "Ofertas", d: "O que vende, prioridades, preços liberados", I: Tag },
  { k: "regra", n: "Regras", d: "Combinados que valem sempre", I: ListChecks },
  { k: "compliance", n: "Compliance", d: "Conselhos, alegações, dados sensíveis", I: ShieldCheck },
  { k: "recusa", n: "Recusas", d: "O que o cliente já recusou e por quê", I: Ban },
  { k: "aprendizado", n: "Aprendizados", d: "O que funcionou nos resultados", I: Lightbulb },
];
const FONTE: Record<Memoria["fonte"], string> = { briefing: "Briefing", analise: "Análise", feedback: "Feedback na fila", manual: "Manual", resultado: "Resultado", agente: "Agente" };

export default function Brain() {
  const { cliente: c } = useCliente();
  const toast = useToast();
  const { rows, loading } = useMemoria(c.id);
  const { items: briefings } = useDocs<Briefing>("briefings", [["clienteId", c.id]]);
  const [cat, setCat] = useState<Memoria["categoria"]>("regra");
  const [texto, setTexto] = useState("");
  const [filtro, setFiltro] = useState<Memoria["categoria"] | "">("");

  const add = async () => {
    if (!texto.trim()) return;
    try {
      const { error } = await sb.from("marca_memoria").insert({ cliente_id: c.id, categoria: cat, texto: texto.trim(), fonte: "manual" });
      if (error) throw error;
      setTexto(""); toast("Regra registrada. Todos os agentes passam a seguir.");
    } catch (e) { toast(errMsg(e)); }
  };
  const toggle = async (m: Memoria) => { await sb.from("marca_memoria").update({ ativo: !m.ativo }).eq("id", m.id); };
  const remove = async (m: Memoria) => { await sb.from("marca_memoria").delete().eq("id", m.id); toast("Regra removida."); };
  // Escolher uma categoria no mapa mostra só ela e já deixa a próxima regra nessa categoria.
  const escolher = (k: Memoria["categoria"]) => { if (filtro === k) setFiltro(""); else { setFiltro(k); setCat(k); } };
  const ativas = rows.filter((m) => m.ativo).length;
  // As pausadas vão para o fim de cada grupo; a ordem por data continua dentro de cada parte.
  const grupos = CATS.filter((x) => !filtro || x.k === filtro)
    .map((x) => ({ ...x, itens: rows.filter((m) => m.categoria === x.k).sort((a, b) => Number(b.ativo) - Number(a.ativo)) }))
    .filter((g) => g.itens.length);
  const atual = CATS.find((x) => x.k === cat)!;

  return (
    <>
      <section className="card dark cerebro-topo">
        <span className="cerebro-selo"><BrainIcon size={34} /></span>
        <div className="grow" style={{ flex: "1 1 320px" }}><p className="eb">MEMÓRIA ÚNICA DOS AGENTES</p><h2 style={{ fontSize: 26, margin: "4px 0 6px" }}>Cérebro da marca de {c.nome}</h2>
          <p style={{ color: "var(--on-dark-2)", margin: 0, lineHeight: 1.5, maxWidth: 620 }}>Tudo o que os agentes leem antes de trabalhar para este cliente. Cada ajuste explicado na fila vira uma linha aqui; quanto mais completo, menos retrabalho.</p></div>
        <div className="cerebro-total"><b>{ativas}</b><span>{ativas === 1 ? "regra ativa" : "regras ativas"}</span></div>
        <AgentButton className="btn amber" agente="estrategista" acao="extrair_memoria" clienteId={c.id} disabled={!briefings[0]?.respostas}
          title={briefings[0]?.respostas ? undefined : "Preencha as respostas do briefing no Onboarding primeiro"}
          entrada={() => ({ tarefa: "Leia o briefing e devolva em 'memorias' as regras essenciais da marca, uma por linha, sem repetir o que já está no cérebro.", respostas: briefings[0]?.respostas })}>Extrair do briefing</AgentButton>
      </section>

      <div className="cerebro-mapa" role="group" aria-label="Filtrar por categoria">
        {CATS.map((x) => {
          const n = rows.filter((m) => m.categoria === x.k).length;
          return <button key={x.k} className={`cerebro-cat ${n ? "" : "vazia"}`} data-cat={x.k} aria-pressed={filtro === x.k} title={x.d} onClick={() => escolher(x.k)}>
            <span className="cerebro-ic"><x.I size={20} /></span><b>{n}</b><span>{x.n}</span></button>;
        })}
      </div>

      <section className="cerebro-nova" data-cat={cat}>
        <span className="cerebro-ic"><atual.I size={18} /></span>
        <select className="sel" aria-label="Categoria" value={cat} onChange={(e) => setCat(e.target.value as Memoria["categoria"])}>{CATS.map((x) => <option key={x.k} value={x.k}>{x.n}</option>)}</select>
        <input className="in" aria-label="Nova regra ou aprendizado" value={texto} onChange={(e) => setTexto(e.target.value)} onKeyDown={(e) => e.key === "Enter" && add()} placeholder="Escreva uma nova regra ou aprendizado" />
        <button className="btn primary" onClick={add}><Plus size={16} />Adicionar</button>
      </section>

      {filtro && <div className="row"><span className="muted grow">Mostrando só {CATS.find((x) => x.k === filtro)!.n}.</span><button className="btn sm" onClick={() => setFiltro("")}>Ver tudo ({rows.length})</button></div>}

      {grupos.map((g) => (
        <section key={g.k} className="cerebro-grupo" data-cat={g.k} aria-label={g.n}>
          <header><span className="cerebro-ic"><g.I size={24} /></span>
            <div><h3>{g.n}</h3><p>{g.d}</p><span className="small muted">{plural(g.itens.length, "anotação", "anotações")}</span></div></header>
          <div className={`cerebro-notas ${g.itens.length === 1 ? "uma" : ""}`}>
            {g.itens.map((m) => (
              <article key={m.id} className={`cerebro-nota ${m.ativo ? "" : "pausada"}`}>
                <p>{m.texto}</p>
                <footer><span className="grow">{FONTE[m.fonte]} · {fmtDateTime(m.criado_em)}</span>
                  <label className="chave"><input type="checkbox" role="switch" checked={m.ativo} onChange={() => toggle(m)} /><i aria-hidden="true" />{m.ativo ? "Ativa" : "Pausada"}</label>
                  <button className="cerebro-lixo" aria-label="Remover regra" title="Remover" onClick={() => remove(m)}><Trash2 size={15} /></button></footer>
              </article>
            ))}
          </div>
        </section>
      ))}
      {loading && !rows.length ? <div className="loading">Carregando…</div>
        : !grupos.length && (filtro ? <Empty title={`Nada em ${CATS.find((x) => x.k === filtro)!.n} ainda.`}>Escreva a primeira anotação no campo acima.</Empty>
          : <Empty title="O cérebro ainda está vazio.">Adicione regras à mão, extraia do briefing ou peça ajustes explicados na fila: tudo vem parar aqui.</Empty>)}
    </>
  );
}
