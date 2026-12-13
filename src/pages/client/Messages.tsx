import { useState } from "react";
import { saveDoc, useDocs } from "@/lib/db";
import { useAuth } from "@/lib/auth";
import { fmtDateTime } from "@/lib/format";
import type { Mensagem } from "@/lib/types";
import { Avatar, Empty, errMsg, useToast } from "@/components/ui";
import { useCliente } from "./ClientLayout";

export default function Messages() {
  const { cliente: c } = useCliente();
  const { me } = useAuth();
  const toast = useToast();
  const { items } = useDocs<Mensagem>("mensagens", [["clienteId", c.id]]);
  const [t, setT] = useState("");
  const list = [...items].sort((a, b) => a.em.localeCompare(b.em)).slice(-300);
  const enviar = async () => {
    if (!t.trim()) return;
    try { await saveDoc<Mensagem>("mensagens", { clienteId: c.id, texto: t.trim(), por: me?.id ?? "", porNome: me?.nome || me?.email, em: new Date().toISOString() }); setT(""); } catch (e) { toast(errMsg(e)); }
  };
  return (
    <section className="card">
      <div className="row"><div className="grow"><p className="eb">EQUIPE SPECTRA</p><h2 className="h2">Mensagens do projeto.</h2></div><span className="pill">Somente equipe</span></div>
      <span className="small muted">Alinhamentos da equipe e registros dos agentes. Estas mensagens não aparecem no portal do cliente.</span>
      {list.map((m) => (
        <div key={m.id} className="row nowrap" style={{ alignItems: "flex-start" }}>
          <Avatar name={m.porNome ?? "?"} color={m.por.startsWith("agente:") ? "var(--ink)" : undefined} size={32} />
          <div style={{ background: "var(--soft-2)", borderRadius: "4px 14px 14px 14px", padding: "10px 12px", maxWidth: 720 }}>
            <div className="small muted"><b style={{ color: "var(--text)" }}>{m.porNome}</b>{m.por.startsWith("agente:") && " (agente)"} · {fmtDateTime(m.em)}{m.postId && " · nota de post"}</div><div className="md">{m.texto}</div></div>
        </div>))}
      {!list.length && <Empty title="Uma equipe na mesma página">Registre o próximo alinhamento, decisão ou contexto importante deste projeto.</Empty>}
      <div className="row nowrap"><input className="in" aria-label="Nova mensagem interna" placeholder="O que a equipe precisa saber?" value={t} onChange={(e) => setT(e.target.value)} onKeyDown={(e) => e.key === "Enter" && enviar()} /><button className="btn dark" onClick={enviar}>Enviar mensagem</button></div>
    </section>
  );
}
