import { useState } from "react";
import { ArrowRight, Plus, Trash2 } from "lucide-react";
import { sb } from "@/lib/supabase";
import { useRows } from "@/lib/db";
import { useAgentes, useClientes } from "@/lib/hooks";
import { ACOES, runPlaybook } from "@/lib/agents";
import { giveXp } from "@/lib/game";
import { fmtDateTime } from "@/lib/format";
import { AUTONOMIA, type Automacao, type Autonomia } from "@/lib/types";
import { Avatar, Empty, Field, Modal, Xp, errMsg, useToast } from "@/components/ui";

const GATILHOS: Record<string, string> = {
  oportunidade_ganha: "Oportunidade ganha no CRM", oportunidade_criada: "Oportunidade criada no CRM",
  ajuste_portal: "Cliente pede ajuste no portal", agenda: "Agenda (data e hora)", manual: "Só quando eu mandar",
};

export default function Automations() {
  const toast = useToast();
  const { rows, loading } = useRows<Automacao>("automacoes", (q) => q.select("*").order("criado_em"));
  const { rows: agentes } = useAgentes();
  const { ativos: clientes } = useClientes();
  const [edit, setEdit] = useState<Partial<Automacao> | null>(null);
  const [rodar, setRodar] = useState<Automacao | null>(null);
  const [cli, setCli] = useState("");
  const [busy, setBusy] = useState(false);

  const toggle = async (a: Automacao) => { const { error } = await sb.from("automacoes").update({ ativo: !a.ativo }).eq("id", a.id); if (error) toast(errMsg(error)); else toast(a.ativo ? "Playbook desligado." : "Playbook ligado."); };
  const salvar = async () => {
    if (!edit?.nome?.trim() || !edit.passos?.length) { toast("Dê um nome e pelo menos um passo."); return; }
    const body = { nome: edit.nome, descricao: edit.descricao ?? "", gatilho: edit.gatilho ?? { tipo: "manual" }, passos: edit.passos };
    const { error } = edit.id ? await sb.from("automacoes").update(body).eq("id", edit.id) : await sb.from("automacoes").insert(body);
    if (error) { toast(errMsg(error)); return; }
    await giveXp("playbook_criado", edit.id ?? body.nome);
    toast("Playbook salvo.", 40); setEdit(null);
  };
  const executar = async () => {
    if (!rodar) return;
    setBusy(true);
    try {
      const passos = await runPlaybook(rodar, cli || null, { origem: "execução manual" });
      toast(`Playbook executado: ${passos} passo(s). Confira a fila de aprovação.`); setRodar(null);
    } catch (e) { toast(errMsg(e)); } finally { setBusy(false); }
  };

  return (
    <main className="main">
      <section className="page-head">
        <div className="grow"><p className="eb">GATILHO → PLAYBOOK → AGENTES</p><h1 className="h1">Automações.</h1><p className="muted" style={{ margin: 0 }}>Seus processos viram playbooks: quando algo acontece, uma sequência de agentes trabalha, cada um com sua autonomia.</p></div>
        <button className="btn primary" onClick={() => setEdit({ nome: "", descricao: "", gatilho: { tipo: "manual" }, passos: [] })}><Plus size={16} />Novo playbook <Xp>+40</Xp></button>
      </section>
      <div className="small" style={{ background: "#fff8e8", color: "var(--amber-ink)", borderRadius: 12, padding: 12 }}>Gatilhos do CRM já disparam pela plataforma. Gatilhos de agenda e de ajuste no portal precisam do agendador no servidor (próxima etapa); até lá, use "Executar agora".</div>
      {loading ? <div className="loading">Carregando…</div> : rows.map((a) => (
        <article key={a.id} className="card">
          <div className="row"><div className="grow"><b style={{ fontSize: 17 }}>{a.nome}</b><div className="small muted">{a.descricao}</div></div>
            <span className="pill violet">{GATILHOS[a.gatilho.tipo] ?? a.gatilho.tipo}{a.gatilho.detalhe ? ` · ${a.gatilho.detalhe}` : ""}</span>
            <label className="row small"><input type="checkbox" checked={a.ativo} onChange={() => toggle(a)} />{a.ativo ? "Ligado" : "Desligado"}</label></div>
          <div className="row" style={{ gap: 6 }}>
            {a.passos.map((p, i) => { const ag = agentes.find((x) => x.id === p.agente_id); return (
              <span key={i} className="row nowrap" style={{ gap: 6 }}>{i > 0 && <ArrowRight size={14} color="var(--faint)" />}
                <span className="row nowrap" style={{ border: "1px solid var(--line)", borderRadius: 12, padding: "6px 10px", gap: 8 }}><Avatar name={ag?.nome} color={ag?.cor} size={24} square /><span className="small"><b>{ag?.nome}</b><br />{ACOES[p.acao] ?? p.acao}</span><span className={`pill ${p.autonomia === "aprovar" ? "warn" : "ok"}`}>{AUTONOMIA.find((x) => x.k === p.autonomia)?.n}</span></span></span>); })}
          </div>
          <div className="row small muted"><span className="grow">{a.execucoes} execução(ões){a.ultima_execucao ? ` · última ${fmtDateTime(a.ultima_execucao)}` : ""}</span>
            <button className="btn sm" onClick={() => setEdit(a)}>Editar</button><button className="btn sm primary" onClick={() => setRodar(a)}>Executar agora</button></div>
        </article>))}
      {!loading && !rows.length && <Empty title="Nenhum playbook ainda." />}

      {edit && (
        <Modal size="mid" eyebrow="PLAYBOOK" title={edit.id ? "Editar playbook" : "Novo playbook"} onClose={() => setEdit(null)} footer={<><span className="grow" />{edit.id && <button className="btn danger" onClick={async () => { await sb.from("automacoes").delete().eq("id", edit.id!); setEdit(null); }}>Excluir</button>}<button className="btn" onClick={() => setEdit(null)}>Cancelar</button><button className="btn primary" onClick={salvar}>Salvar playbook</button></>}>
          <div className="grid g2"><Field label="Nome"><input className="in" value={edit.nome ?? ""} onChange={(e) => setEdit({ ...edit, nome: e.target.value })} /></Field>
            <Field label="Gatilho"><select className="sel" value={edit.gatilho?.tipo ?? "manual"} onChange={(e) => setEdit({ ...edit, gatilho: { ...edit.gatilho, tipo: e.target.value } })}>{Object.entries(GATILHOS).map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select></Field></div>
          {edit.gatilho?.tipo === "agenda" && <Field label="Quando"><input className="in" value={edit.gatilho.detalhe ?? ""} onChange={(e) => setEdit({ ...edit, gatilho: { tipo: "agenda", detalhe: e.target.value } })} placeholder="Ex.: Dia 20, 09:00" /></Field>}
          <Field label="Descrição"><input className="in" value={edit.descricao ?? ""} onChange={(e) => setEdit({ ...edit, descricao: e.target.value })} /></Field>
          <b>Passos</b>
          {(edit.passos ?? []).map((p, i) => {
            const ag = agentes.find((x) => x.id === p.agente_id);
            return (
              <div key={i} className="row nowrap"><span className="pill">{i + 1}</span>
                <select className="sel" aria-label="Agente" value={p.agente_id} onChange={(e) => setEdit({ ...edit, passos: edit.passos!.map((x, j) => j === i ? { ...x, agente_id: e.target.value, acao: Object.keys(agentes.find((g) => g.id === e.target.value)?.autonomia ?? {})[0] ?? "" } : x) })}>{agentes.map((g) => <option key={g.id} value={g.id}>{g.nome}</option>)}</select>
                <select className="sel" aria-label="Ação" value={p.acao} onChange={(e) => setEdit({ ...edit, passos: edit.passos!.map((x, j) => j === i ? { ...x, acao: e.target.value } : x) })}>{Object.keys(ag?.autonomia ?? {}).map((k) => <option key={k} value={k}>{ACOES[k] ?? k}</option>)}</select>
                <select className="sel" aria-label="Autonomia" value={p.autonomia} onChange={(e) => setEdit({ ...edit, passos: edit.passos!.map((x, j) => j === i ? { ...x, autonomia: e.target.value as Autonomia } : x) })}>{AUTONOMIA.map((x) => <option key={x.k} value={x.k}>{x.n}</option>)}</select>
                <button className="btn icon danger" aria-label="Remover passo" onClick={() => setEdit({ ...edit, passos: edit.passos!.filter((_, j) => j !== i) })}><Trash2 size={16} /></button></div>);
          })}
          <button className="btn" style={{ alignSelf: "flex-start" }} onClick={() => setEdit({ ...edit, passos: [...(edit.passos ?? []), { agente_id: agentes[0]?.id ?? "", acao: Object.keys(agentes[0]?.autonomia ?? {})[0] ?? "", autonomia: "aprovar" }] })}><Plus size={16} />Adicionar passo</button>
          <span className="small muted">A autonomia que vale na execução é a configurada no agente (Central de agentes); aqui ela documenta o combinado do processo.</span>
        </Modal>
      )}
      {rodar && (
        <Modal title={`Executar "${rodar.nome}" agora`} onClose={() => setRodar(null)} footer={<><span className="grow" /><button className="btn" onClick={() => setRodar(null)}>Cancelar</button><button className="btn primary" disabled={busy} onClick={executar}>{busy ? "Agentes trabalhando…" : "Executar"}</button></>}>
          <Field label="Para qual cliente?"><select className="sel" value={cli} onChange={(e) => setCli(e.target.value)}><option value="">Geral (sem cliente)</option>{clientes.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}</select></Field>
          <span className="small muted">Cada passo recebe o resultado do anterior. O que pede aprovação vai para a fila.</span>
        </Modal>
      )}
    </main>
  );
}

