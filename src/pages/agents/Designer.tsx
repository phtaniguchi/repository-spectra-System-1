import { Link } from "react-router-dom";
import { Lock } from "lucide-react";

export default function Designer() {
  return (
    <main className="main">
      <section className="page-head"><div className="grow"><p className="eb">SPECTRA / AGENTES DE CRIAÇÃO</p><h1 className="h1">Designer.</h1><p className="muted" style={{ margin: 0 }}>Um espaço reservado para o próximo agente da Spectra.</p></div><span className="pill warn">Em preparação</span></section>
      <section className="card dark" style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 18 }}>
        <Lock size={32} color="var(--amber-light)" />
        <div className="grow" style={{ flex: "1 1 320px" }}><h2 className="h2">O agente de design começa aqui.</h2><p className="small" style={{ color: "var(--on-dark-2)", margin: 0 }}>Hoje o Designer propõe sistemas visuais na aba Visual de cada cliente. O fluxo de criação de peças chega na próxima etapa, usando o kit de marca e o cérebro da marca como base.</p></div>
        <Link className="btn" to="/clientes">Abrir clientes</Link>
      </section>
    </main>
  );
}
