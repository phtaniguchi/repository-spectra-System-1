import { Link } from "react-router-dom";
import { Laptop } from "lucide-react";
import { useMacs } from "@/lib/especialistas";

export default function Designer() {
  const { prontos } = useMacs();
  const pronto = prontos.has("designer");
  return (
    <main className="main">
      <section className="page-head"><div className="grow"><p className="eb">SPECTRA / AGENTES DE CRIAÇÃO</p><h1 className="h1">Designer.</h1><p className="muted" style={{ margin: 0 }}>Cria as artes dos posts em PNG, no Mac do Pedro, a partir do kit visual e das fotos do cliente.</p></div><span className={`pill ${pronto ? "ok" : "warn"}`}>{pronto ? "Pronto no Mac" : "Mac desligado ou sem navegador"}</span></section>
      <section className="card dark" style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 18 }}>
        <Laptop size={32} color="var(--amber-light)" />
        <div className="grow" style={{ flex: "1 1 320px" }}>
          <h2 className="h2">Como pedir uma arte</h2>
          <p className="small" style={{ color: "var(--on-dark-2)", margin: 0 }}>Abra um post no calendário do cliente e clique em <b>Pedir arte ao Designer</b>: ele lê o roteiro e a direção de arte.
            Também dá para pedir uma peça avulsa em Especialistas. A arte passa pelo Revisor e pela fila de aprovação; ao aprovar, vai para a etapa Mídia do post e para Arquivos.
            Sem kit visual o resultado é simples: preencha a etapa Visual no Onboarding do cliente para artes com a cara da marca.</p>
        </div>
        <Link className="btn" to="/agentes/especialistas">Ver os pedidos</Link>
      </section>
    </main>
  );
}
