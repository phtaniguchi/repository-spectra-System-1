import { useState } from "react";
import { Check, ChevronDown, ChevronUp, Sparkles, X } from "lucide-react";
import { useAuth } from "@/lib/auth";
import { useAgentes } from "@/lib/hooks";
import { decidirProposta, diffLinhas, usePropostas } from "@/lib/especialistas";
import { fmtDateTime } from "@/lib/format";
import type { PropostaHabilidade } from "@/lib/types";
import { Avatar, Seg, errMsg, useToast } from "@/components/ui";

const ST: Record<PropostaHabilidade["status"], [string, string]> = {
  pendente: ["Esperando sua decisão", "warn"], aprovada: ["Aprovada · aplica no Mac em até 5 min", "violet"],
  aplicada: ["Aplicada no Mac", "ok"], rejeitada: ["Rejeitada", ""], erro: ["Erro ao aplicar", "bad"],
};

function Diff({ antes, depois }: { antes: string | null; depois: string }) {
  const linhas = antes === null ? depois.split("\n").map((l) => ({ t: "+" as const, l })) : diffLinhas(antes, depois);
  return (
    <pre style={{ margin: 0, background: "#fff", border: "1px solid var(--line)", borderRadius: 12, padding: 10, fontSize: 12, lineHeight: 1.5, whiteSpace: "pre-wrap", maxHeight: 420, overflow: "auto" }}>
      {linhas.map((x, i) => (
        <div key={i} style={{ background: x.t === "+" ? "var(--ok-soft)" : x.t === "-" ? "var(--danger-soft)" : undefined, color: x.t === "-" ? "#8e2f27" : undefined, textDecoration: x.t === "-" ? "line-through" : undefined }}>
          <span aria-hidden="true" style={{ opacity: 0.5, marginRight: 6 }}>{x.t === "=" ? " " : x.t}</span>{x.l || " "}
        </div>))}
    </pre>
  );
}

function Proposta({ p }: { p: PropostaHabilidade }) {
  const { isAdmin, me } = useAuth();
  const toast = useToast();
  const { rows: agentes } = useAgentes();
  const ag = agentes.find((a) => a.id === p.agente_id);
  const [aberta, setAberta] = useState(p.status === "pendente");
  const [coment, setComent] = useState("");
  const [busy, setBusy] = useState(false);
  const [rot, cor] = ST[p.status];
  const decidir = async (s: "aprovada" | "rejeitada") => {
    setBusy(true);
    try { await decidirProposta(p.id, s, coment, me?.id); toast(s === "aprovada" ? "Aprovada. O Mac aplica na próxima rodada." : "Proposta rejeitada."); }
    catch (e) { toast(errMsg(e)); } finally { setBusy(false); }
  };
  return (
    <article className="card" style={{ gap: 8 }}>
      <div className="row nowrap" style={{ alignItems: "flex-start" }}>
        <Avatar name={ag?.nome} color={ag?.cor} size={36} square />
        <div className="grow">
          <div className="small muted"><b style={{ color: "var(--text)" }}>{ag?.nome ?? p.agente_id}</b> · habilidade <b style={{ color: "var(--text)" }}>{p.habilidade}</b>{p.texto_atual === null ? " (nova)" : ""} · {fmtDateTime(p.criado_em)}</div>
          <p style={{ margin: "4px 0 0" }}>{p.motivo || "Sem motivo informado."}</p>
        </div>
        <span className={`pill ${cor}`}>{rot}</span>
      </div>
      <button className="btn sm ghost" style={{ alignSelf: "flex-start" }} aria-expanded={aberta} onClick={() => setAberta(!aberta)}>
        {aberta ? <ChevronUp size={14} /> : <ChevronDown size={14} />}{aberta ? "Esconder mudança" : "Ver o que muda"}</button>
      {aberta && <Diff antes={p.texto_atual} depois={p.texto_novo} />}
      {p.comentario && <div className="small"><b>Comentário:</b> {p.comentario}</div>}
      {p.status === "erro" && p.erro && <div className="small" style={{ color: "var(--danger)" }}>{p.erro}</div>}
      {p.status === "pendente" && (isAdmin ? (
        <div className="row">
          <input className="in grow" style={{ minWidth: 220 }} aria-label="Comentário (opcional)" placeholder="Comentário (opcional)" value={coment} onChange={(e) => setComent(e.target.value)} />
          <button className="btn ok" disabled={busy} onClick={() => decidir("aprovada")}><Check size={16} />Aprovar</button>
          <button className="btn danger" disabled={busy} onClick={() => decidir("rejeitada")}><X size={16} />Rejeitar</button>
        </div>
      ) : <span className="small muted">Só a administração decide mudanças nas habilidades.</span>)}
    </article>
  );
}

/** Propostas de mudança nas habilidades dos especialistas. Nada entra sem aprovação do administrador. */
export default function SkillProposals() {
  const { rows, loading } = usePropostas();
  const [aba, setAba] = useState<"pendentes" | "historico">("pendentes");
  const pend = rows.filter((p) => p.status === "pendente");
  const lista = aba === "pendentes" ? pend : rows.filter((p) => p.status !== "pendente");
  return (
    <section className="col" style={{ gap: 12 }}>
      <div className="row"><Sparkles size={18} color="var(--violet)" /><b className="grow" style={{ fontSize: 18 }}>Propostas de habilidade</b>
        <Seg label="Propostas" value={aba} onChange={setAba} options={[{ k: "pendentes", n: `Pendentes ${pend.length}` }, { k: "historico", n: "Histórico" }]} /></div>
      <p className="small muted" style={{ margin: 0 }}>Quando um especialista acha que uma habilidade dele deveria mudar, ele propõe aqui. Nada muda sem a sua aprovação; a aprovada é aplicada no Mac na rodada seguinte.</p>
      {loading ? <div className="loading">Carregando…</div> : lista.length ? lista.map((p) => <Proposta key={p.id} p={p} />) :
        <div className="empty"><span>{aba === "pendentes" ? "Nenhuma proposta esperando você." : "Nenhuma decisão ainda."}</span></div>}
    </section>
  );
}
