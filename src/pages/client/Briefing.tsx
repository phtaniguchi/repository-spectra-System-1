import { useEffect, useState } from "react";
import { Copy } from "lucide-react";
import { saveDoc, useDocs } from "@/lib/db";
import type { Briefing as B } from "@/lib/types";
import AgentButton from "@/components/AgentButton";
import { Field, errMsg, useToast } from "@/components/ui";
import { useCliente } from "./ClientLayout";

export default function Briefing() {
  const { cliente: c } = useCliente();
  const toast = useToast();
  const { items } = useDocs<B>("briefings", [["clienteId", c.id]]);
  const doc = items[0];
  const [d, setD] = useState<B>({ clienteId: c.id, nicho: c.segmento });
  const [dirty, setDirty] = useState(false);
  useEffect(() => { if (doc && !dirty) setD({ ...doc }); }, [doc]); // eslint-disable-line react-hooks/exhaustive-deps
  const set = <K extends keyof B>(k: K, v: B[K]) => { setD((x) => ({ ...x, [k]: v })); setDirty(true); };
  const salvar = async () => {
    try { await saveDoc<B>("briefings", { ...d, clienteId: c.id }, doc?.id ?? `${c.id}-briefing`); setDirty(false); toast("Briefing salvo."); } catch (e) { toast(errMsg(e)); }
  };

  return (
    <section className="card">
      <div className="row"><div className="grow"><p className="eb">ANTES DE CRIAR, ENTENDER</p><h2 className="h2">Briefing do cliente.</h2><p className="small muted" style={{ margin: 0 }}>As perguntas certas transformam a primeira reunião em uma boa estratégia.</p></div>
        {dirty && <span className="small" style={{ color: "var(--amber-ink)" }}>Alterações não salvas</span>}<button className="btn dark" onClick={salvar}>Salvar briefing</button></div>
      <div className="row" style={{ alignItems: "flex-end" }}>
        <Field label="Nicho / segmento do cliente" style={{ flex: "1 1 220px" }}><input className="in" value={d.nicho ?? ""} onChange={(e) => set("nicho", e.target.value)} placeholder="Ex.: Cafeteria de cafés especiais" /></Field>
        <Field label="Contexto do projeto" style={{ flex: "2 1 360px" }}><input className="in" value={d.contexto ?? ""} onChange={(e) => set("contexto", e.target.value)} placeholder="Ex.: A marca está abrindo uma segunda unidade e precisa organizar a captação de leads…" /></Field>
        <AgentButton agente="estrategista" acao="gerar_briefing" clienteId={c.id} entrada={() => ({ nicho: d.nicho, contexto: d.contexto, servicos: c.servicos })}>Gerar briefing com IA</AgentButton>
      </div>
      <span className="small muted">O Estrategista considera o nicho, os serviços, os escopos e o cérebro da marca. As perguntas chegam pela fila de aprovação.</span>
      <div className="grid g2">
        <div className="card soft" style={{ padding: 14 }}>
          <div className="row nowrap"><span className="pill violet">01</span><b className="grow">As perguntas · seu roteiro para o kickoff</b>
            <button className="btn sm" onClick={async () => { try { await navigator.clipboard.writeText(d.perguntas ?? ""); toast("Perguntas copiadas."); } catch { toast("Selecione e copie com Ctrl+C."); } }}><Copy size={14} />Copiar perguntas</button></div>
          <textarea className="ta" style={{ minHeight: 320 }} aria-label="Perguntas do briefing" value={d.perguntas ?? ""} onChange={(e) => set("perguntas", e.target.value)} placeholder={`As perguntas específicas para ${d.nicho || "este nicho"} aparecerão aqui. Você pode editar todas.`} />
        </div>
        <div className="card soft" style={{ padding: 14 }}>
          <div className="row nowrap"><span className="pill ok">02</span><b className="grow">A história por trás da marca · respostas</b></div>
          <textarea className="ta" style={{ minHeight: 320 }} aria-label="Respostas do briefing" value={d.respostas ?? ""} onChange={(e) => set("respostas", e.target.value)} placeholder="Cole aqui as respostas, anotações ou a transcrição revisada do kickoff. Quanto mais claro o contexto, melhor o trabalho dos agentes." />
        </div>
      </div>
      <span className="small muted">Briefing e respostas são internos. O cliente vê apenas o que for liberado no portal. Use "Extrair do briefing" no Cérebro da marca para transformar as respostas em regras.</span>
    </section>
  );
}
