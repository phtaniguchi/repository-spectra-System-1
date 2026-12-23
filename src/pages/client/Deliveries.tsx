import { Link } from "react-router-dom";
import { CheckCircle2 } from "lucide-react";
import { blobUrl } from "@/lib/supabase";
import { useTarefas } from "@/lib/hooks";
import { fmtDateTime } from "@/lib/format";
import { Empty } from "@/components/ui";
import { useCliente } from "./ClientLayout";

export default function Deliveries() {
  const { cliente: c } = useCliente();
  const { items } = useTarefas(c.id);
  const entregues = items.filter((t) => t.entrega?.mostrarNoCliente && (t.entrega.arquivos.length || t.entrega.link || t.entrega.resumo));
  return (
    <section className="card">
      <p className="eb">ENTREGAS DAS TAREFAS</p><h2 className="h2">Vitrine de entregas</h2>
      {entregues.map((t) => (
        <div key={t.id} className="col" style={{ border: "1px solid var(--line)", borderRadius: 16, padding: 14 }}>
          <div className="row nowrap"><CheckCircle2 size={20} color={t.status === "Concluída" ? "var(--ok)" : "var(--faint)"} /><b className="grow">{t.titulo}</b><span className="small muted">{t.status} · {fmtDateTime(t.concluidaEm)}</span></div>
          {t.entrega?.resumo && <div className="small md">{t.entrega.resumo}</div>}
          {t.entrega?.link && <a href={t.entrega.link} target="_blank" rel="noreferrer" className="small">{t.entrega.link}</a>}
          {t.entrega?.arquivos.map((a) => <a key={a.id} href={`${blobUrl(a.id)}?download=`} target="_blank" rel="noreferrer" className="row small" style={{ border: "1px solid var(--line-2)", borderRadius: 12, padding: "8px 10px", textDecoration: "none" }}><span className="pill violet">{(a.nome ?? "").split(".").pop()?.toUpperCase()}</span>{a.nome}<span className="grow" />Baixar</a>)}
        </div>))}
      {!entregues.length && <Empty title="Nenhuma entrega na vitrine ainda." action={<Link className="btn" to={`/clientes/${c.id}/tarefas`}>Abrir tarefas</Link>}>Aparecem aqui as entregas marcadas "Mostrar na aba do cliente".</Empty>}
    </section>
  );
}
