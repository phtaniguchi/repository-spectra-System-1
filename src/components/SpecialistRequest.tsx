import { useMemo, useState } from "react";
import { Send } from "lucide-react";
import { useAgentes, useClientes } from "@/lib/hooks";
import { ACOES } from "@/lib/agents";
import { ESPECIALISTAS, TIPOS_MAC, pedirAoEspecialista, useMacs } from "@/lib/especialistas";
import type { Demanda } from "@/lib/types";
import { Field, Modal, errMsg, useToast } from "./ui";

/** Janela "Pedir ao especialista": cria uma demanda na fila que o Mac do Pedro atende. */
export default function SpecialistRequest({ clienteId, onClose }: { clienteId?: string; onClose: () => void }) {
  const toast = useToast();
  const { rows: agentes } = useAgentes();
  const { ativos: clientes } = useClientes();
  const { online, prontos } = useMacs();
  const lista = useMemo(() => ESPECIALISTAS.map((id) => agentes.find((a) => a.id === id)).filter((a): a is NonNullable<typeof a> => !!a), [agentes]);
  const primeiro = lista.find((a) => prontos.has(a.id) && a.ativo);
  const [agente, setAgente] = useState("");
  const ag = lista.find((a) => a.id === (agente || primeiro?.id));
  const tipos = ag ? Object.keys(ag.autonomia).filter((k) => (TIPOS_MAC[ag.id] ?? []).includes(k)) : [];
  const [tipo, setTipo] = useState("");
  const [cli, setCli] = useState(clienteId ?? "");
  const [titulo, setTitulo] = useState("");
  const [inst, setInst] = useState("");
  const [prio, setPrio] = useState<Demanda["prioridade"]>("normal");
  const [busy, setBusy] = useState(false);
  const tipoFinal = tipos.includes(tipo) ? tipo : tipos[0] ?? "";
  // Planejamento e posts só são guardados no portal quando o pedido é de um cliente.
  const precisaCliente = ["estrategista", "designer", "editor_video", "analista"].includes(ag?.id ?? "");
  const pode = !!ag && prontos.has(ag.id) && ag.ativo && !!titulo.trim() && !!inst.trim() && (!precisaCliente || !!cli);

  const enviar = async () => {
    if (!ag || !pode) return;
    setBusy(true);
    try {
      await pedirAoEspecialista({ agente_id: ag.id, cliente_id: cli || null, tipo: tipoFinal, titulo: titulo.trim(), instrucoes: inst.trim(), prioridade: prio });
      toast(online.length ? `Pedido enviado. ${ag.nome} começa em até 5 minutos.` : "Pedido na fila. Começa quando o Mac do Pedro ligar.");
      onClose();
    } catch (e) { toast(errMsg(e)); } finally { setBusy(false); }
  };

  return (
    <Modal eyebrow="ESPECIALISTAS" title="Pedir ao especialista" onClose={onClose}
      footer={<><span className="grow" /><button className="btn" onClick={onClose}>Cancelar</button>
        <button className="btn primary" disabled={!pode || busy} onClick={enviar}><Send size={16} />{busy ? "Enviando…" : "Enviar pedido"}</button></>}>
      <div className="small" style={{ background: online.length ? "var(--ok-soft)" : "var(--soft)", borderRadius: 12, padding: 10 }}>
        {online.length
          ? <><b>Mac do Pedro online.</b> O especialista confere a fila a cada 5 minutos. A entrega cai na fila de aprovação.</>
          : <><b>Mac do Pedro desligado.</b> O pedido fica guardado na fila e começa quando o Mac ligar.</>}
      </div>
      <Field label="Especialista">
        <div className="row" style={{ gap: 6 }}>
          {lista.map((a) => {
            const ok = prontos.has(a.id) && a.ativo;
            return <button key={a.id} type="button" className={`chip ${ag?.id === a.id ? "on" : ""}`} disabled={!ok} aria-pressed={ag?.id === a.id}
              title={ok ? a.funcao : !a.ativo ? "Pausado na Central de agentes" : "Ainda não roda no Mac"} onClick={() => setAgente(a.id)}>
              {a.nome}{!ok && " · em breve"}</button>;
          })}
        </div>
      </Field>
      {!primeiro ? (
        <div className="empty"><b>Nenhum especialista pronto ainda.</b><span>O primeiro (Redator) chega na próxima etapa, quando ele passar a rodar no Mac do Pedro.</span></div>
      ) : (<>
        <div className="grid g2">
          <Field label="O que fazer"><select className="sel" value={tipoFinal} onChange={(e) => setTipo(e.target.value)}>{tipos.map((k) => <option key={k} value={k}>{ACOES[k] ?? k}</option>)}</select></Field>
          <Field label="Cliente">
            <select className="sel" value={cli} disabled={!!clienteId} onChange={(e) => setCli(e.target.value)}>
              <option value="">{precisaCliente ? "Escolha o cliente" : "Geral (sem cliente)"}</option>{clientes.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}</select>
          </Field>
        </div>
        <Field label="Título do pedido"><input className="in" value={titulo} onChange={(e) => setTitulo(e.target.value)} placeholder="Ex.: Posts da semana do Natal" /></Field>
        <Field label="O que você precisa?" hint="O especialista já lê o cérebro da marca e o briefing do cliente.">
          <textarea className="ta" value={inst} onChange={(e) => setInst(e.target.value)} placeholder="Ex.: 4 posts para a semana do Natal, foco em presentes corporativos." />
        </Field>
        <Field label="Prioridade">
          <select className="sel" style={{ width: 200 }} value={prio} onChange={(e) => setPrio(e.target.value as Demanda["prioridade"])}>
            <option value="alta">Alta (passa na frente)</option><option value="normal">Normal</option><option value="baixa">Baixa</option></select>
        </Field>
      </>)}
    </Modal>
  );
}
