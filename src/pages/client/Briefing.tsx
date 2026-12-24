import { useEffect, useState } from "react";
import { Copy, ListChecks, Lock, MessageSquareQuote, NotebookPen } from "lucide-react";
import { recarregar, saveDoc, useDocs } from "@/lib/db";
import { useEtapa } from "@/lib/etapa";
import { enderecoEtapa } from "@/lib/metrics";
import type { Briefing as B } from "@/lib/types";
import AgentButton from "@/components/AgentButton";
import { EtapaBloqueada, EtapaTopo, QuadroTitulo } from "@/components/Etapa";
import { Field, errMsg, useToast } from "@/components/ui";
import { useCliente, useEtapaDaTrilha } from "./ClientLayout";

/** Etapa 03 do Onboarding. Fica recolhido quando já há respostas; o link #briefing abre e rola até aqui. */
export default function Briefing() {
  const { cliente: c } = useCliente();
  const toast = useToast();
  const { items, loading } = useDocs<B>("briefings", [["clienteId", c.id]]);
  const doc = items[0];
  const [d, setD] = useState<B>({ clienteId: c.id, nicho: c.segmento });
  const [dirty, setDirty] = useState(false);
  useEffect(() => { if (doc && !dirty) setD({ ...doc }); }, [doc]); // eslint-disable-line react-hooks/exhaustive-deps
  const respondido = !!doc?.respostas?.trim();
  const etapa = useEtapaDaTrilha("03");
  const { ref, aberto, setAberto } = useEtapa("briefing", loading || etapa.carregando, etapa.agora, etapa.liberada);
  const set = <K extends keyof B>(k: K, v: B[K]) => { setD((x) => ({ ...x, [k]: v })); setDirty(true); };
  const salvar = async () => {
    try { await saveDoc<B>("briefings", { ...d, clienteId: c.id }, doc?.id ?? `${c.id}-briefing`); setDirty(false); recarregar("briefings"); toast("Briefing salvo."); } catch (e) { toast(errMsg(e)); }
  };

  if (!etapa.liberada) return <EtapaBloqueada refEl={ref} id="briefing" n="03" titulo="Briefing e contexto" falta={etapa.falta} depoisDe={etapa.depoisDe} to={enderecoEtapa(c.id, etapa.falta?.k ?? "")} />;

  return (
    <section className="card etapa-on" data-etapa="03" id="briefing" ref={ref}>
      <EtapaTopo icone={NotebookPen} n="03" ok={respondido} situacao={respondido ? "CONCLUÍDA" : "EM ANDAMENTO"} titulo="Briefing e contexto" acoes={<>
        {dirty && <span className="pill warn">Alterações não salvas</span>}
        {aberto !== null && <button className="btn" aria-expanded={aberto} aria-controls="briefing-campos" onClick={() => setAberto(!aberto)}>{aberto ? "Recolher" : "Ver e editar"}</button>}
        {(aberto || dirty) && <button className="btn dark" onClick={salvar}>Salvar briefing</button>}</>}>As perguntas certas transformam a primeira reunião em uma boa estratégia.</EtapaTopo>

      {aberto === false && respondido && <div className="et-resumo">
        {d.nicho && <span className="et-etiqueta">{d.nicho}</span>}<p className="et-citacao">{d.respostas}</p></div>}

      {aberto && <div id="briefing-campos" className="et-corpo">
        <div className="quadro cor">
          <div className="et-linha">
            <Field label="Nicho / segmento do cliente" style={{ flex: "1 1 220px" }}><input className="in" value={d.nicho ?? ""} onChange={(e) => set("nicho", e.target.value)} placeholder="Ex.: Cafeteria de cafés especiais" /></Field>
            <Field label="Contexto do projeto" style={{ flex: "2 1 320px" }}><input className="in" value={d.contexto ?? ""} onChange={(e) => set("contexto", e.target.value)} placeholder="Ex.: A marca está abrindo uma segunda unidade e precisa organizar a captação de leads…" /></Field>
            <AgentButton agente="estrategista" acao="gerar_briefing" clienteId={c.id} entrada={() => ({ nicho: d.nicho, contexto: d.contexto, servicos: c.servicos })}>Gerar briefing com IA</AgentButton>
          </div>
          <span className="small">O Estrategista considera o nicho, os serviços, os escopos e o cérebro da marca. As perguntas chegam pela fila de aprovação.</span>
        </div>
        <div className="grid g2">
          <div className="folha">
            <QuadroTitulo icone={ListChecks} titulo="As perguntas" acao={<button className="btn sm" onClick={async () => { try { await navigator.clipboard.writeText(d.perguntas ?? ""); toast("Perguntas copiadas."); } catch { toast("Selecione e copie com Ctrl+C."); } }}><Copy size={14} />Copiar perguntas</button>}>Seu roteiro para o kickoff</QuadroTitulo>
            <textarea aria-label="Perguntas do briefing" value={d.perguntas ?? ""} onChange={(e) => set("perguntas", e.target.value)} placeholder={`As perguntas específicas para ${d.nicho || "este nicho"} aparecerão aqui. Você pode editar todas.`} />
          </div>
          <div className="folha">
            <QuadroTitulo icone={MessageSquareQuote} titulo="As respostas">A história por trás da marca</QuadroTitulo>
            <textarea aria-label="Respostas do briefing" value={d.respostas ?? ""} onChange={(e) => set("respostas", e.target.value)} placeholder="Cole aqui as respostas, anotações ou a transcrição revisada do kickoff. Quanto mais claro o contexto, melhor o trabalho dos agentes." />
          </div>
        </div>
        <p className="et-nota"><Lock size={14} aria-hidden="true" /><span>Briefing e respostas são internos. O cliente vê apenas o que for liberado no portal. Use "Extrair do briefing" no Cérebro da marca para transformar as respostas em regras.</span></p>
      </div>}
    </section>
  );
}
