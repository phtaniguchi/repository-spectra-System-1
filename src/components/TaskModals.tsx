import { useState } from "react";
import { Upload, X } from "lucide-react";
import { deleteDoc, saveDoc, uploadFile, useDocs } from "@/lib/db";
import { useAuth } from "@/lib/auth";
import { useClientes } from "@/lib/hooks";
import { fmtDateTime } from "@/lib/format";
import { baixarIcs, icsFrom, type TarefaMensal } from "@/lib/tasks";
import { STATUS_TAREFA, type Arquivo, type Doc, type GrupoTarefa, type Pessoa, type Tarefa } from "@/lib/types";
import { Avatar, Field, Modal, Seg, errMsg, useToast } from "./ui";

export function usePeople() {
  const { team } = useAuth();
  const { items } = useDocs<Pessoa>("pessoas");
  return [...team.filter((p) => p.papel !== "pendente").map((p) => ({ id: p.id, nome: p.nome || p.email, email: p.email, conta: true })), ...items.map((p) => ({ id: p.id, nome: p.nome, email: p.email ?? "", conta: false }))];
}

export function TaskModal({ tarefa, grupos, mes, clienteFixo, onClose }: { tarefa?: Doc<TarefaMensal>; grupos: Doc<GrupoTarefa>[]; mes: string; clienteFixo?: string; onClose: () => void }) {
  const { me } = useAuth();
  const toast = useToast();
  const { ativos: clientes } = useClientes();
  const pessoas = usePeople();
  const { items: arquivos } = useDocs<Arquivo>("arquivos", tarefa?.clienteId || clienteFixo ? [["clienteId", tarefa?.clienteId ?? clienteFixo!]] : [], !!(tarefa?.clienteId || clienteFixo));
  const [tab, setTab] = useState<"tarefa" | "historico">("tarefa");
  const [t, setT] = useState<TarefaMensal>(() => tarefa ? { ...tarefa } : {
    clienteId: clienteFixo ?? clientes[0]?.id ?? "", titulo: "", grupoId: grupos.find((g) => g.frequencia === "pontual")?.id ?? grupos[0]?.id ?? "", status: "A fazer", pessoas: me ? [me.id] : [],
    entrega: { mostrarNoCliente: true, arquivos: [] }, historico: [] });
  const [upd, setUpd] = useState("");
  const [baseAberta, setBaseAberta] = useState(!tarefa);
  const grupo = grupos.find((g) => g.id === t.grupoId);
  const recorrente = grupo?.frequencia === "mensal";
  const set = <K extends keyof TarefaMensal>(k: K, v: TarefaMensal[K]) => setT((x) => ({ ...x, [k]: v }));
  const ent = t.entrega ?? { mostrarNoCliente: true, arquivos: [] };
  const setEnt = (p: Partial<NonNullable<Tarefa["entrega"]>>) => set("entrega", { ...ent, ...p });

  const salvar = async () => {
    if (!t.clienteId || !t.titulo.trim()) { toast("Escolha o cliente e dê um título."); return; }
    if (recorrente && !t.recorrencia?.dia) { toast("Defina o dia de cada mês."); return; }
    try {
      const hist = [...(t.historico ?? [])];
      if (!tarefa) hist.push({ por: me?.id ?? "", em: new Date().toISOString(), texto: `Tarefa adicionada a ${grupo?.nome ?? "grupo"}.` });
      let body: TarefaMensal = { ...t, historico: hist };
      if (recorrente) {
        const inst = { ...(t.mensal?.[mes] ?? {}), status: t.status, entrega: ent, concluidaEm: t.status === "Concluída" ? new Date().toISOString() : undefined };
        body = { ...body, mensal: { ...(t.mensal ?? {}), [mes]: inst }, recorrencia: { dia: t.recorrencia!.dia, desde: t.recorrencia?.desde ?? mes, hora: t.recorrencia?.hora ?? "09:00" } };
        delete body.data;
      } else if (t.status === "Concluída" && !t.concluidaEm) body.concluidaEm = new Date().toISOString();
      await saveDoc<TarefaMensal>("tarefas", body, tarefa?.id);
      toast(tarefa ? "Entrega salva." : "Tarefa criada.");
      onClose();
    } catch (e) { toast(errMsg(e)); }
  };
  const anexar = async (files: FileList | null) => {
    if (!files) return;
    try {
      const novos = [];
      for (const f of Array.from(files)) {
        if (f.size > (f.type.startsWith("video") ? 100e6 : 25e6)) { toast(`${f.name} passa do limite.`); continue; }
        const u = await uploadFile(f); novos.push({ id: u.id, nome: u.nome, tipo: u.tipo });
        await saveDoc<Arquivo>("arquivos", { clienteId: t.clienteId, nome: u.nome, tipo: u.tipo, tamanho: u.tamanho, pasta: "Novos arquivos", assetId: u.id, em: new Date().toISOString() });
      }
      setEnt({ arquivos: [...ent.arquivos, ...novos] });
    } catch (e) { toast(errMsg(e)); }
  };
  const enviarUpd = async () => {
    if (!upd.trim() || !tarefa) return;
    const hist = [...(t.historico ?? []), { por: me?.id ?? "", em: new Date().toISOString(), texto: upd.trim() }];
    await saveDoc<TarefaMensal>("tarefas", { ...tarefa, historico: hist }, tarefa.id); set("historico", hist); setUpd("");
  };
  const arquivar = async () => { if (!tarefa) return; await saveDoc<TarefaMensal>("tarefas", { ...tarefa, arquivada: true }, tarefa.id); toast("Tarefa arquivada."); onClose(); };
  const cli = clientes.find((c) => c.id === t.clienteId);

  return (
    <Modal size="mid" eyebrow={`${cli?.nome ?? ""} / ${recorrente ? fmtMes(mes) : grupo?.nome ?? ""}`.toUpperCase()} title={`${t.titulo || "Nova tarefa"}.`} onClose={onClose}
      footer={<>{tarefa && <button className="btn danger" onClick={arquivar}>Arquivar tarefa</button>}<span className="grow" /><button className="btn" onClick={onClose}>Cancelar</button><button className="btn primary" onClick={salvar}>Salvar entrega</button></>}>
      <Seg label="Seção" value={tab} onChange={setTab} options={[{ k: "tarefa", n: "Tarefa & entrega" }, { k: "historico", n: "Histórico" }]} />
      {tab === "tarefa" ? <>
        <div className="card" style={{ padding: 16 }}>
          <div className="row"><span className="pill violet">01</span><b className="grow">A tarefa</b>{tarefa && <button className="btn sm" onClick={() => setBaseAberta(!baseAberta)}>Editar base / recorrência</button>}</div>
          {baseAberta && <>
            <div className="grid g2">
              <Field label="Cliente *"><select className="sel" value={t.clienteId} onChange={(e) => set("clienteId", e.target.value)} disabled={!!clienteFixo}>{clientes.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}</select></Field>
              <Field label="Título da tarefa *"><input className="in" value={t.titulo} onChange={(e) => set("titulo", e.target.value)} placeholder="Ex.: Relatório de tráfego orgânico" /></Field>
            </div>
            <Field label="Descrição / orientação"><textarea className="ta" value={t.descricao ?? ""} onChange={(e) => set("descricao", e.target.value)} placeholder="O que precisa ser feito e como você espera a entrega." /></Field>
            <Field label="Grupo"><select className="sel" value={t.grupoId} onChange={(e) => set("grupoId", e.target.value)}>{grupos.map((g) => <option key={g.id} value={g.id}>{g.nome}{g.frequencia === "mensal" ? " · mensal" : ""}</option>)}</select></Field>
            {recorrente && <div className="card soft" style={{ padding: 12 }}><span className="eb">Uma data, todos os meses</span>
              <div className="grid g3">
                <Field label="Dia de cada mês *"><input className="in" type="number" min={1} max={31} value={t.recorrencia?.dia ?? ""} onChange={(e) => set("recorrencia", { dia: Number(e.target.value), desde: t.recorrencia?.desde ?? mes, hora: t.recorrencia?.hora ?? "09:00" })} /></Field>
                <Field label="A partir de *"><input className="in" type="month" value={t.recorrencia?.desde ?? mes} onChange={(e) => set("recorrencia", { dia: t.recorrencia?.dia ?? 1, desde: e.target.value, hora: t.recorrencia?.hora ?? "09:00" })} /></Field>
                <Field label="Horário do lembrete *"><input className="in" type="time" value={t.recorrencia?.hora ?? "09:00"} onChange={(e) => set("recorrencia", { dia: t.recorrencia?.dia ?? 1, desde: t.recorrencia?.desde ?? mes, hora: e.target.value })} /></Field>
              </div><span className="small muted">Em meses mais curtos, usamos o último dia disponível. O lembrete segue o horário de Brasília.</span></div>}
          </>}
          <div className="grid g3">
            <Field label="Status desta entrega"><select className="sel" value={t.status} onChange={(e) => set("status", e.target.value as Tarefa["status"])}>{STATUS_TAREFA.map((s) => <option key={s}>{s}</option>)}</select></Field>
            {!recorrente && <Field label="Data da entrega"><input className="in" type="date" value={t.data ?? ""} onChange={(e) => set("data", e.target.value)} /></Field>}
            {!recorrente && <Field label="Horário do lembrete"><input className="in" type="time" value={t.hora ?? ""} onChange={(e) => set("hora", e.target.value)} /></Field>}
          </div>
          <div className="field">Pessoas responsáveis na base
            <div className="row">{pessoas.map((p) => { const on = t.pessoas.includes(p.id); return (
              <label key={p.id} className="row nowrap" style={{ border: on ? "2px solid var(--violet)" : "1px solid var(--line)", borderRadius: 999, padding: "4px 12px 4px 4px", fontWeight: 500 }}>
                <input type="checkbox" checked={on} onChange={(e) => set("pessoas", e.target.checked ? [...t.pessoas, p.id] : t.pessoas.filter((x) => x !== p.id))} /><Avatar name={p.nome} size={24} />{p.nome}</label>); })}</div>
            <span className="hint">Cadastre outras pessoas pelo botão "Pessoas". Atribuir organiza o trabalho; não concede acesso ao workspace.</span></div>
        </div>
        <div className="card" style={{ padding: 16 }}>
          <div className="row"><span className="pill ok">02</span><b className="grow">O que foi entregue · {cli?.nome}</b><label className="row small"><input type="checkbox" checked={ent.mostrarNoCliente} onChange={(e) => setEnt({ mostrarNoCliente: e.target.checked })} />Mostrar na aba do cliente</label></div>
          <Field label="Link da entrega"><input className="in" type="url" value={ent.link ?? ""} onChange={(e) => setEnt({ link: e.target.value })} placeholder="https://…" /></Field>
          <Field label="Resumo da entrega"><textarea className="ta" value={ent.resumo ?? ""} onChange={(e) => setEnt({ resumo: e.target.value })} placeholder="Registre o que foi feito, os resultados e os próximos passos." /></Field>
          <div className="row"><b className="grow">Apresentações & arquivos · {ent.arquivos.length}</b>
            <select className="sel" style={{ width: 240 }} aria-label="Dos arquivos do cliente" value="" onChange={(e) => { const a = arquivos.find((x) => x.id === e.target.value); if (a?.assetId) setEnt({ arquivos: [...ent.arquivos, { id: a.assetId, nome: a.nome, tipo: a.tipo }] }); }}><option value="" disabled>Dos arquivos do cliente…</option>{arquivos.filter((a) => a.assetId).map((a) => <option key={a.id} value={a.id}>{a.nome}</option>)}</select></div>
          <label className="empty" style={{ cursor: "pointer", padding: 14 }}><Upload size={18} />Anexar apresentação ou arquivo<span className="small">PDF, PowerPoint, documentos, imagens. Até 25 MB · vídeos até 100 MB.</span><input type="file" hidden multiple onChange={(e) => anexar(e.target.files)} /></label>
          {ent.arquivos.map((a, i) => <div key={a.id + i} className="row nowrap" style={{ border: "1px solid var(--line)", borderRadius: 12, padding: "6px 10px" }}><span className="pill violet">{(a.nome ?? "").split(".").pop()?.toUpperCase()}</span><span className="grow small">{a.nome}</span><button className="btn sm danger" onClick={() => setEnt({ arquivos: ent.arquivos.filter((_, j) => j !== i) })}><X size={12} />Retirar anexo</button></div>)}
          <span className="small muted">Os materiais ficam vinculados à entrega e aos arquivos do cliente. Não são liberados automaticamente no portal.</span>
        </div>
      </> : (
        <div className="col">
          {(t.historico ?? []).slice().reverse().map((h, i) => <div key={i} className="row nowrap small"><Avatar name={pessoas.find((p) => p.id === h.por)?.nome ?? "?"} size={26} /><div><b>{pessoas.find((p) => p.id === h.por)?.nome ?? "Alguém"}</b> · {fmtDateTime(h.em)}<div>{h.texto}</div></div></div>)}
          {!t.historico?.length && <span className="muted">Sem atualizações ainda.</span>}
          <div className="row nowrap"><input className="in" value={upd} onChange={(e) => setUpd(e.target.value)} placeholder="Conte à equipe como está esta entrega…" disabled={!tarefa} /><button className="btn dark" onClick={enviarUpd} disabled={!tarefa}>Enviar atualização</button></div>
        </div>
      )}
    </Modal>
  );
}
const fmtMes = (m: string) => { const [y, mm] = m.split("-"); return `${["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"][Number(mm) - 1]} de ${y}`; };

export function PeopleModal({ onClose }: { onClose: () => void }) {
  const toast = useToast();
  const { me } = useAuth();
  const pessoas = usePeople();
  const [p, setP] = useState<Pessoa & { id?: string }>({ nome: "", email: "" });
  const salvar = async () => {
    if (!p.nome.trim()) { toast("Informe o nome."); return; }
    try { await saveDoc<Pessoa>("pessoas", { nome: p.nome.trim(), email: p.email }, p.id); setP({ nome: "", email: "" }); toast("Pessoa salva."); } catch (e) { toast(errMsg(e)); }
  };
  return (
    <Modal eyebrow="O TRABALHO ACONTECE EM CONJUNTO" title="Pessoas da equipe." onClose={onClose} footer={<><span className="grow" /><button className="btn" onClick={onClose}>Fechar</button><button className="btn dark" onClick={salvar}>Salvar pessoa</button></>}>
      {pessoas.map((x) => (
        <div key={x.id} className="row nowrap"><Avatar name={x.nome} size={34} /><div className="grow"><b>{x.nome}{x.id === me?.id ? " · Você" : ""}</b><div className="small muted">{x.email || "Responsável nas tarefas"}{x.conta ? " · conta no workspace" : ""}</div></div>
          {!x.conta && <><button className="btn sm" onClick={() => setP({ id: x.id, nome: x.nome, email: x.email })}>Editar</button><button className="btn sm danger" onClick={() => deleteDoc("pessoas", x.id)}>Remover</button></>}</div>))}
      <div className="grid g2" style={{ borderTop: "1px solid var(--line-2)", paddingTop: 12 }}>
        <Field label={p.id ? "Editar nome *" : "Nome *"}><input className="in" value={p.nome} onChange={(e) => setP({ ...p, nome: e.target.value })} placeholder="Nome da pessoa" /></Field>
        <Field label="E-mail (opcional)"><input className="in" type="email" value={p.email ?? ""} onChange={(e) => setP({ ...p, email: e.target.value })} placeholder="pessoa@agenciaspectra.com" /></Field>
      </div>
      <span className="small muted">Este cadastro serve para atribuir tarefas. Não envia convites nem concede acesso ao workspace.</span>
    </Modal>
  );
}

export function RemindersModal({ tarefas, grupos, onClose }: { tarefas: Doc<TarefaMensal>[]; grupos: Doc<GrupoTarefa>[]; onClose: () => void }) {
  return (
    <Modal eyebrow="UMA DATA, TODOS OS MESES" title="Lembretes no seu ritmo." onClose={onClose}>
      <p style={{ margin: 0, lineHeight: 1.5 }}>Nas tarefas recorrentes, escolha um dia do mês e um horário. A Spectra mantém uma entrega por competência e coloca o lembrete na Caixa de entrada quando chegar o prazo. A caixa e os indicadores atualizam ao abrir a plataforma e enquanto ela está em uso; meses anteriores pendentes continuam visíveis.</p>
      <div className="small" style={{ background: "var(--violet-soft)", color: "var(--violet-dark)", borderRadius: 12, padding: 12 }}><b>Quer o alerta com a plataforma fechada?</b> Exporte o arquivo de calendário e importe no Google Agenda, Apple Calendário ou Outlook. Ele inclui a recorrência mensal e o alerta no horário escolhido.</div>
      <button className="btn primary" onClick={() => baixarIcs(icsFrom(tarefas, grupos))}>Baixar lembretes (.ics)</button>
      <span className="small muted">O arquivo é uma cópia das configurações atuais. Após mudar datas ou recorrências, atualize a importação. Concluir ou arquivar aqui não altera os eventos já importados.</span>
    </Modal>
  );
}

export function GroupModal({ clienteFixo, onClose }: { clienteFixo?: string; onClose: () => void }) {
  const toast = useToast();
  const { ativos: clientes } = useClientes();
  const [g, setG] = useState<GrupoTarefa>({ nome: "", clienteId: clienteFixo, frequencia: "pontual", cor: "#6a45c9" });
  const salvar = async () => {
    if (!g.nome.trim()) { toast("Dê um nome ao grupo."); return; }
    try { await saveDoc<GrupoTarefa>("grupos_tarefa", { ...g, nome: g.nome.trim() }); toast("Grupo criado."); onClose(); } catch (e) { toast(errMsg(e)); }
  };
  return (
    <Modal eyebrow="ORGANIZE AS ENTREGAS" title="Novo grupo de tarefas." onClose={onClose} footer={<><span className="grow" /><button className="btn" onClick={onClose}>Cancelar</button><button className="btn dark" onClick={salvar}>Salvar grupo</button></>}>
      <Field label="Nome do grupo *"><input className="in" value={g.nome} onChange={(e) => setG({ ...g, nome: e.target.value })} placeholder="Ex.: Onboarding, Tráfego pago, Comercial" /></Field>
      <div className="grid g2">
        <Field label="Cliente"><select className="sel" value={g.clienteId ?? ""} onChange={(e) => setG({ ...g, clienteId: e.target.value || undefined })}><option value="">Todos os clientes</option>{clientes.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}</select></Field>
        <Field label="Frequência"><select className="sel" value={g.frequencia} onChange={(e) => setG({ ...g, frequencia: e.target.value as GrupoTarefa["frequencia"] })}><option value="pontual">Tarefas pontuais</option><option value="mensal">Recorrentes mensais</option></select></Field>
      </div>
      <Field label="Cor"><div className="row">{["#6a45c9", "#2f7d5b", "#c98a12", "#3e7bc4", "#b4382f"].map((c) => <button key={c} type="button" aria-label={`Cor ${c}`} onClick={() => setG({ ...g, cor: c })} style={{ width: 32, height: 32, borderRadius: "50%", background: c, border: g.cor === c ? "3px solid var(--ink)" : 0, cursor: "pointer" }} />)}<input type="color" aria-label="Outra cor" value={g.cor} onChange={(e) => setG({ ...g, cor: e.target.value })} /></div></Field>
      <span className="small muted">Grupos organizam as tarefas. Nos recorrentes, cada mês mantém status e materiais próprios.</span>
    </Modal>
  );
}
