import { useState } from "react";
import { Send } from "lucide-react";
import { useClientes } from "@/lib/hooks";
import { recarregar } from "@/lib/db";
import { useMacs } from "@/lib/especialistas";
import { DIRETOR, pedirAoDiretor } from "@/lib/diretor";
import type { Demanda } from "@/lib/types";
import { Field, Modal, errMsg, useToast } from "./ui";

/** Janela "Falar com o Diretor": tarefa ou observação em texto livre. Ele decide quem faz. */
export default function DirectorRequest({ clienteId, post, onClose }: { clienteId?: string; post?: { id: string; titulo: string; temTexto: boolean; video: boolean }; onClose: () => void }) {
  const toast = useToast();
  const { ativos: clientes } = useClientes();
  const { online, prontos } = useMacs();
  const [cli, setCli] = useState(clienteId ?? "");
  const [texto, setTexto] = useState("");
  const [prio, setPrio] = useState<Demanda["prioridade"]>("normal");
  const [busy, setBusy] = useState(false);
  const ligado = online.length > 0 && prontos.has(DIRETOR);
  const atalhos = post ? [post.temTexto ? "Melhore os textos deste post." : "Escreva os textos deste post.", ...(post.video ? [] : ["Crie a arte deste post."])] : [];

  const enviar = async () => {
    if (!texto.trim()) return;
    setBusy(true);
    try {
      await pedirAoDiretor({ texto, clienteId: cli || null, postId: post?.id, prioridade: prio });
      recarregar("demandas");
      toast(ligado ? "O Diretor recebeu. Ele repassa em até 5 minutos." : "Pedido guardado. O Diretor repassa quando o Mac do Pedro ligar.");
      onClose();
    } catch (e) { toast(errMsg(e)); } finally { setBusy(false); }
  };

  return (
    <Modal eyebrow="DIRETOR" title="Falar com o Diretor" sub={post ? `Sobre o post "${post.titulo || "sem título"}"` : undefined} onClose={onClose}
      footer={<><span className="grow" /><button className="btn" onClick={onClose}>Cancelar</button>
        <button className="btn primary" disabled={!texto.trim() || busy} onClick={enviar}><Send size={16} />{busy ? "Enviando…" : "Enviar ao Diretor"}</button></>}>
      <Field label="O que você precisa?" hint="Pode ser uma tarefa, várias de uma vez ou uma observação. O Diretor decide quem faz, e as entregas chegam em Aprovações.">
        <textarea className="ta" style={{ minHeight: 140 }} value={texto} onChange={(e) => setTexto(e.target.value)}
          placeholder={post ? "Ex.: a legenda está longa demais e o fundo da arte pode ser mais claro." : "Ex.: 3 posts para a semana do Natal e o relatório do mês. Este cliente não gosta de emoji."} />
      </Field>
      {atalhos.length > 0 && <div className="row" style={{ gap: 6 }}>{atalhos.map((a) => <button key={a} type="button" className="chip" onClick={() => setTexto((t) => (t.trim() ? `${t.trimEnd()}\n${a}` : a))}>{a}</button>)}</div>}
      {!post && <div className="grid g2">
        <Field label="Cliente">
          <select className="sel" value={cli} disabled={!!clienteId} onChange={(e) => setCli(e.target.value)}>
            <option value="">O Diretor descobre pelo texto</option>{clientes.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}</select></Field>
        <Field label="Prioridade">
          <select className="sel" value={prio} onChange={(e) => setPrio(e.target.value as Demanda["prioridade"])}>
            <option value="alta">Alta (passa na frente)</option><option value="normal">Normal</option><option value="baixa">Baixa</option></select></Field>
      </div>}
      {!ligado && <div className="small" style={{ background: "var(--soft)", borderRadius: 12, padding: 10 }}>
        {online.length ? <><b>O Diretor ainda não está ligado no Mac.</b> O pedido fica guardado até lá.</> : <><b>Mac do Pedro desligado.</b> O pedido fica guardado e começa quando o Mac ligar.</>}</div>}
    </Modal>
  );
}
