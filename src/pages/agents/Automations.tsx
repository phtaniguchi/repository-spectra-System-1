import { useState } from "react";
import { ArrowRight, Plus, Trash2 } from "lucide-react";
import { sb } from "@/lib/supabase";
import { useRows } from "@/lib/db";
import { useAgentes, useClientes } from "@/lib/hooks";
import { ACOES, runPlaybook } from "@/lib/agents";
import { DIAS_SEMANA, proximaAgenda, textoAgenda } from "@/lib/agenda";
import { giveXp } from "@/lib/game";
import { fmtDateTime } from "@/lib/format";
import { TIPOS_MAC, rodaNoMac, useMacs } from "@/lib/especialistas";
import type { Automacao } from "@/lib/types";

const acoesMac = (agente: string) => TIPOS_MAC[agente] ?? [];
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
  const { online } = useMacs();
  const naoNoMac = (p: { agente_id: string; acao: string }) => !rodaNoMac(p.agente_id, p.acao) && p.acao !== "revisar_compliance";

  const toggle = async (a: Automacao) => { const { error } = await sb.from("automacoes").update({ ativo: !a.ativo }).eq("id", a.id); if (error) toast(errMsg(error)); else toast(a.ativo ? "Playbook desligado." : "Playbook ligado."); };
  const salvar = async () => {
    if (!edit?.nome?.trim() || !edit.passos?.length) { toast("Dê um nome e pelo menos um passo."); return; }
    const g = edit.gatilho ?? { tipo: "manual" };
    const gatilho = g.tipo === "agenda" ? { tipo: "agenda", frequencia: g.frequencia ?? "mensal", dia: g.dia ?? 1, diaSemana: g.diaSemana ?? 1, hora: g.hora ?? "09:00", detalhe: textoAgenda({ frequencia: "mensal", dia: 1, diaSemana: 1, hora: "09:00", ...g }) } : { tipo: g.tipo };
    const body = { nome: edit.nome, descricao: edit.descricao ?? "", gatilho, passos: edit.passos };
    const { error } = edit.id ? await sb.from("automacoes").update(body).eq("id", edit.id) : await sb.from("automacoes").insert(body);
    if (error) { toast(errMsg(error)); return; }
    await giveXp("playbook_criado", edit.id ?? body.nome);
    toast("Playbook salvo.", 40); setEdit(null);
  };
  const executar = async () => {
    if (!rodar) return;
    setBusy(true);
    try {
      const n = await runPlaybook(rodar, cli || null);
      toast(n ? `${n} pedido(s) enviados aos especialistas do Mac.${online.length ? " As entregas chegam na fila de aprovação." : " Eles começam quando o Mac do Pedro ligar."}` : "Nenhum passo desta automação roda no Mac ainda."); setRodar(null);
    } catch (e) { toast(errMsg(e)); } finally { setBusy(false); }
  };

  return (
    <main className="main">
      <section className="page-head">
        <div className="grow"><p className="eb">GATILHO → PLAYBOOK → AGENTES</p><h1 className="h1">Automações.</h1><p className="muted" style={{ margin: 0 }}>Seus processos viram playbooks: quando algo acontece, uma sequência de agentes trabalha, cada um com sua autonomia.</p></div>
        <button className="btn primary" onClick={() => setEdit({ nome: "", descricao: "", gatilho: { tipo: "manual" }, passos: [] })}><Plus size={16} />Novo playbook <Xp>+40</Xp></button>
      </section>
      <div className="small" style={{ background: "var(--soft)", borderRadius: 12, padding: 12 }}>As automações rodam no servidor, mesmo com o portal fechado: na agenda (horário de Brasília), no CRM e quando o cliente pede ajuste no portal. Cada passo vira um pedido aos especialistas do Mac (assinatura, sem crédito pago) e passa pela fila de aprovação. Passo de cliente sem cliente escolhido roda para cada cliente ativo.</div>
      {loading ? <div className="loading">Carregando…</div> : rows.map((a) => (
        <article key={a.id} className="card">
          <div className="row"><div className="grow"><b style={{ fontSize: 17 }}>{a.nome}</b><div className="small muted">{a.descricao}</div></div>
            <span className="pill violet">{GATILHOS[a.gatilho.tipo] ?? a.gatilho.tipo}{a.gatilho.tipo === "agenda" ? ` · ${textoAgenda(a.gatilho)}` : ""}</span>
            <label className="row small"><input type="checkbox" checked={a.ativo} onChange={() => toggle(a)} />{a.ativo ? "Ligado" : "Desligado"}</label></div>
          <div className="row" style={{ gap: 6 }}>
            {a.passos.map((p, i) => { const ag = agentes.find((x) => x.id === p.agente_id); return (
              <span key={i} className="row nowrap" style={{ gap: 6 }}>{i > 0 && <ArrowRight size={14} color="var(--faint)" />}
                <span className="row nowrap" style={{ border: "1px solid var(--line)", borderRadius: 12, padding: "6px 10px", gap: 8 }}><Avatar name={ag?.nome} color={ag?.cor} size={24} square /><span className="small"><b>{ag?.nome}</b><br />{ACOES[p.acao] ?? p.acao}</span>{naoNoMac(p) ? <span className="pill" title="Este passo é pulado até o agente existir no Mac">ainda não roda no Mac</span> : <span className="pill warn">Fila de aprovação</span>}</span></span>); })}
          </div>
          <div className="row small muted"><span className="grow">{a.execucoes} execução(ões){a.ultima_execucao ? ` · última ${fmtDateTime(a.ultima_execucao)}` : ""}
            {a.gatilho.tipo === "agenda" && (() => { const p = proximaAgenda(a.gatilho); return p ? <b style={{ color: a.ativo ? "var(--violet-dark)" : undefined }}> · {a.ativo ? "próxima" : "próxima se ligar"}: {fmtDateTime(p.toISOString())}</b> : null; })()}</span>
            <button className="btn sm" onClick={() => setEdit(a)}>Editar</button><button className="btn sm primary" onClick={() => setRodar(a)}>Executar agora</button></div>
        </article>))}
      {!loading && !rows.length && <Empty title="Nenhum playbook ainda." />}

      {edit && (
        <Modal size="mid" eyebrow="PLAYBOOK" title={edit.id ? "Editar playbook" : "Novo playbook"} onClose={() => setEdit(null)} footer={<><span className="grow" />{edit.id && <button className="btn danger" onClick={async () => { await sb.from("automacoes").delete().eq("id", edit.id!); setEdit(null); }}>Excluir</button>}<button className="btn" onClick={() => setEdit(null)}>Cancelar</button><button className="btn primary" onClick={salvar}>Salvar playbook</button></>}>
          <div className="grid g2"><Field label="Nome"><input className="in" value={edit.nome ?? ""} onChange={(e) => setEdit({ ...edit, nome: e.target.value })} /></Field>
            <Field label="Gatilho"><select className="sel" value={edit.gatilho?.tipo ?? "manual"} onChange={(e) => setEdit({ ...edit, gatilho: { ...edit.gatilho, tipo: e.target.value } })}>{Object.entries(GATILHOS).map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select></Field></div>
          {edit.gatilho?.tipo === "agenda" && (() => { const g = { frequencia: "mensal" as const, dia: 1, diaSemana: 1, hora: "09:00", ...edit.gatilho, tipo: "agenda" }; const set = (x: Partial<typeof g>) => setEdit({ ...edit, gatilho: { ...g, ...x } }); return (
            <div className="grid g3">
              <Field label="Repetir"><select className="sel" value={g.frequencia} onChange={(e) => set({ frequencia: e.target.value as typeof g.frequencia })}><option value="mensal">Todo mês</option><option value="semanal">Toda semana</option><option value="diaria">Todo dia</option></select></Field>
              {g.frequencia === "mensal" && <Field label="Dia do mês"><select className="sel" value={g.dia} onChange={(e) => set({ dia: Number(e.target.value) })}>{Array.from({ length: 31 }, (_, i) => <option key={i + 1} value={i + 1}>{i + 1}{i + 1 > 28 ? " (ou o último dia)" : ""}</option>)}</select></Field>}
              {g.frequencia === "semanal" && <Field label="Dia da semana"><select className="sel" value={g.diaSemana} onChange={(e) => set({ diaSemana: Number(e.target.value) })}>{DIAS_SEMANA.map((d, i) => <option key={d} value={i}>{d}</option>)}</select></Field>}
              <Field label="Hora (Brasília)"><input className="in" type="time" value={g.hora} onChange={(e) => set({ hora: e.target.value || "09:00" })} /></Field>
            </div>); })()}
          <Field label="Descrição"><input className="in" value={edit.descricao ?? ""} onChange={(e) => setEdit({ ...edit, descricao: e.target.value })} /></Field>
          <b>Passos</b>
          {(edit.passos ?? []).map((p, i) => {
            const ag = agentes.find((x) => x.id === p.agente_id);
            return (
              <div key={i} className="row nowrap"><span className="pill">{i + 1}</span>
                <select className="sel" aria-label="Agente" value={p.agente_id} onChange={(e) => setEdit({ ...edit, passos: edit.passos!.map((x, j) => j === i ? { ...x, agente_id: e.target.value, acao: acoesMac(e.target.value)[0] ?? "" } : x) })}>{agentes.filter((g) => acoesMac(g.id).length || g.id === p.agente_id).map((g) => <option key={g.id} value={g.id}>{g.nome}</option>)}</select>
                <select className="sel" aria-label="Ação" value={p.acao} onChange={(e) => setEdit({ ...edit, passos: edit.passos!.map((x, j) => j === i ? { ...x, acao: e.target.value } : x) })}>{[...new Set([...acoesMac(ag?.id ?? ""), p.acao])].filter(Boolean).map((k) => <option key={k} value={k}>{ACOES[k] ?? k}{rodaNoMac(ag?.id ?? "", k) ? "" : " (ainda não roda no Mac)"}</option>)}</select>
                <button className="btn icon danger" aria-label="Remover passo" onClick={() => setEdit({ ...edit, passos: edit.passos!.filter((_, j) => j !== i) })}><Trash2 size={16} /></button></div>);
          })}
          <button className="btn" style={{ alignSelf: "flex-start" }} onClick={() => { const g = agentes.find((x) => acoesMac(x.id).length); setEdit({ ...edit, passos: [...(edit.passos ?? []), { agente_id: g?.id ?? "", acao: acoesMac(g?.id ?? "")[0] ?? "", autonomia: "aprovar" }] }); }}><Plus size={16} />Adicionar passo</button>
          <span className="small muted">Cada passo recebe o resultado do anterior e passa pelo Revisor e pela fila de aprovação. Só aparecem tarefas que os especialistas do Mac sabem fazer.</span>
        </Modal>
      )}
      {rodar && (
        <Modal title={`Executar "${rodar.nome}" agora`} onClose={() => setRodar(null)} footer={<><span className="grow" /><button className="btn" onClick={() => setRodar(null)}>Cancelar</button><button className="btn primary" disabled={busy} onClick={executar}>{busy ? "Enviando…" : "Executar"}</button></>}>
          <Field label="Para qual cliente?"><select className="sel" value={cli} onChange={(e) => setCli(e.target.value)}><option value="">Todos os clientes ativos (ou geral)</option>{clientes.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}</select></Field>
          <span className="small muted">Os pedidos vão para os especialistas do Mac. Cada passo recebe o resultado do anterior e passa pela fila de aprovação.</span>
        </Modal>
      )}
    </main>
  );
}

