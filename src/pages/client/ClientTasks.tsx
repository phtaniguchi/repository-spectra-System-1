import { useAuth } from "@/lib/auth";
import { pode } from "@/lib/acesso";
import Tasks from "@/pages/Tasks";
import { useCliente } from "./ClientLayout";

/** Aba Tarefas: só as tarefas deste cliente. Segue a permissão da área Tarefas, não a de Clientes. */
export default function ClientTasks() {
  const { cliente: c } = useCliente();
  const { me } = useAuth();
  if (!pode(me, "tarefas")) return <section className="card"><h2 className="h2">Você não tem acesso às tarefas.</h2><p className="small muted" style={{ margin: 0 }}>Peça ao Pedro para liberar em Equipe e acessos.</p></section>;
  return (
    <>
      {!pode(me, "tarefas", true) && <div className="small" role="status" style={{ background: "#fff8e8", border: "1px solid #f2d99a", borderRadius: 12, padding: "8px 12px", color: "var(--amber-ink)" }}>Você só pode visualizar as tarefas. Para editar, peça ao Pedro em Equipe e acessos.</div>}
      <Tasks key={c.id} clienteId={c.id} />
    </>
  );
}
