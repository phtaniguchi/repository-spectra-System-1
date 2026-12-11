import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowLeft, Copy, Plus } from "lucide-react";
import { sb } from "@/lib/supabase";
import { getDoc, saveDoc } from "@/lib/db";
import { useAuth } from "@/lib/auth";
import { useClientes, useXp } from "@/lib/hooks";
import { levelOf } from "@/lib/game";
import type { Perfil } from "@/lib/types";
import { Avatar, Confirm, Field, Modal, errMsg, useToast } from "@/components/ui";

const AREAS = [
  { k: "arquivos", n: "Arquivos", d: "Captações, arquivos anteriores e uploads." },
  { k: "tarefas", n: "Tarefas", d: "Quadros, tarefas e entregas. Anexos exigem Arquivos ou Clientes." },
  { k: "clientes", n: "Clientes e conteúdo", d: "Fichas, briefing, contratos, calendário e materiais. Editar não libera publicação." },
  { k: "crm", n: "CRM", d: "Oportunidades, propostas e valores comerciais." },
  { k: "agentes", n: "Agentes de criação", d: "Central de agentes, fila de aprovação, editor de vídeos." },
];
const PERFIS: Record<string, Record<string, string>> = {
  "Só arquivos": { arquivos: "editar", tarefas: "nenhum", clientes: "nenhum", crm: "nenhum", agentes: "nenhum" },
  Produção: { arquivos: "editar", tarefas: "editar", clientes: "editar", crm: "nenhum", agentes: "editar" },
  "Gestão de clientes": { arquivos: "editar", tarefas: "editar", clientes: "editar", crm: "ver", agentes: "editar" },
};
type Perm = Record<string, string> & { completo?: string; clientes_arquivos?: string };
interface Jogo { ranking: boolean; metaDecisoes: number; celebracoes: boolean; xp: boolean }

function PermForm({ p, setP }: { p: Perm; setP: (x: Perm) => void }) {
  const { ativos: clientes } = useClientes();
  const lim = (p.clientes_arquivos ?? "").split(",").filter(Boolean);
  return (
    <>
      <span className="small muted">Comece com um perfil e ajuste cada área abaixo.</span>
      <div className="grid g3">{Object.keys(PERFIS).map((k) => <button key={k} className="btn" onClick={() => setP({ ...PERFIS[k], completo: "" })}>{k}</button>)}</div>
      <label className="row small" style={{ background: "var(--soft)", borderRadius: 12, padding: 10 }}><input type="checkbox" checked={p.completo === "sim"} onChange={(e) => setP({ ...p, completo: e.target.checked ? "sim" : "" })} /><span><b>Acesso completo</b> — inclui clientes, valores, integrações e publicação. Não permite administrar a equipe.</span></label>
      {p.completo !== "sim" && AREAS.map((a) => (
        <div key={a.k} className="row nowrap" style={{ borderTop: "1px solid var(--line-2)", paddingTop: 10 }}><div className="grow"><b>{a.n}</b><div className="small muted">{a.d}</div></div>
          <select className="sel" style={{ width: 190 }} aria-label={`Permissão em ${a.n}`} value={p[a.k] ?? "nenhum"} onChange={(e) => setP({ ...p, [a.k]: e.target.value })}><option value="nenhum">Sem acesso</option><option value="ver">Pode visualizar</option><option value="editar">Pode editar</option></select></div>))}
      {p.completo !== "sim" && <div className="col"><b className="small">Limitar Arquivos a clientes específicos</b><span className="small muted">Sem seleção, todos os clientes ficam disponíveis.</span>
        <div className="grid g2" style={{ gap: 4 }}>{clientes.map((c) => <label key={c.id} className="row small"><input type="checkbox" checked={lim.includes(c.id)} onChange={(e) => setP({ ...p, clientes_arquivos: (e.target.checked ? [...lim, c.id] : lim.filter((x) => x !== c.id)).join(",") })} />{c.nome}</label>)}</div></div>}
    </>
  );
}

export default function Team() {
  const { me, team, isAdmin, refresh } = useAuth();
  const toast = useToast();
  const { rows: xp } = useXp();
  const [edit, setEdit] = useState<Perfil | null>(null);
  const [perm, setPerm] = useState<Perm>({});
  const [conv, setConv] = useState(false);
  const [cv, setCv] = useState({ nome: "", email: "" });
  const [remover, setRemover] = useState<Perfil | null>(null);
  const [jogo, setJogo] = useState<Jogo>({ ranking: true, metaDecisoes: 60, celebracoes: true, xp: true });
  useEffect(() => { getDoc<Jogo>("config", "jogo").then((d) => d && setJogo((j) => ({ ...j, ...d }))); }, []);
  const pend = team.filter((p) => p.papel === "pendente");
  const membros = team.filter((p) => p.papel !== "pendente");

  const update = async (id: string, patch: Partial<Perfil>) => { const { error } = await sb.from("profiles").update(patch).eq("id", id); if (error) toast(errMsg(error)); else { toast("Acesso atualizado."); refresh(); } };
  const convidar = async () => {
    if (!cv.email.trim()) { toast("Informe o e-mail."); return; }
    try { await saveDoc("config", { tipo: "convite", nome: cv.nome, email: cv.email.trim().toLowerCase(), permissoes: perm, em: new Date().toISOString() }, `convite-${cv.email.trim().toLowerCase()}`);
      const msg = `Oi${cv.nome ? `, ${cv.nome}` : ""}! Seu acesso ao Spectra Workspace: abra ${location.origin}, clique em "Tenho um convite" e ative a conta com o e-mail ${cv.email}. Depois eu libero seu acesso.`;
      await navigator.clipboard.writeText(msg).catch(() => undefined);
      toast("Convite registrado e mensagem copiada."); setConv(false); setCv({ nome: "", email: "" }); setPerm({});
    } catch (e) { toast(errMsg(e)); }
  };
  const aprovar = async (p: Perfil) => {
    const c = await getDoc<{ permissoes?: Perm }>("config", `convite-${p.email.toLowerCase()}`);
    await update(p.id, { papel: "equipe", permissoes: c?.permissoes ?? null });
  };

  return (
    <main className="main">
      <Link to="/" className="row small" style={{ fontWeight: 600, textDecoration: "none" }}><ArrowLeft size={14} />Voltar ao Workspace</Link>
      <section className="page-head"><div className="grow"><p className="eb">CONFIGURAÇÕES DO WORKSPACE</p><h1 className="h1">Equipe e acessos.</h1><p className="muted" style={{ margin: 0 }}>Escolha o que cada pessoa poderá ver ou editar antes de gerar o convite.</p></div>
        {isAdmin && <button className="btn primary" onClick={() => { setPerm({ ...PERFIS["Produção"] }); setConv(true); }}><Plus size={16} />Gerar convite</button>}</section>

      {pend.length > 0 && <section className="card" style={{ borderColor: "#f3dda6", background: "#fffbf0" }}><p className="eb">ESPERANDO LIBERAÇÃO</p>
        {pend.map((p) => <div key={p.id} className="row nowrap"><Avatar name={p.nome || p.email} size={36} /><div className="grow"><b>{p.nome || p.email}</b><div className="small muted">{p.email}</div></div>
          {isAdmin && <><button className="btn ok" onClick={() => aprovar(p)}>Liberar acesso</button><button className="btn danger" onClick={() => setRemover(p)}>Recusar</button></>}</div>)}</section>}

      <div className="grid g2" style={{ alignItems: "start" }}>
        <section className="card">
          <p className="eb">CONTAS DA SPECTRA</p><h2 className="h2">Membros e convites</h2>
          <span className="small muted">Somente administradores gerenciam acessos. Suspender mantém a pessoa na lista. Excluir exige um novo convite para voltar.</span>
          {membros.map((p) => {
            const lv = levelOf(xp.filter((x) => x.user_id === p.id).reduce((s, x) => s + x.pontos, 0));
            const resumo = p.papel === "admin" ? "Administra o workspace" : (p.permissoes as Perm | null)?.completo === "sim" || !p.permissoes ? "Workspace completo, sem administrar equipe" : AREAS.filter((a) => (p.permissoes as Perm)[a.k] && (p.permissoes as Perm)[a.k] !== "nenhum").map((a) => a.n).join(", ");
            return (
              <div key={p.id} className="row" style={{ border: "1px solid var(--line)", borderRadius: 16, padding: 14 }}>
                <Avatar name={p.nome || p.email} size={44} />
                <div className="grow" style={{ flex: "1 1 200px" }}><b>{p.nome || p.email}{p.id === me?.id ? " · Você" : ""}</b> <span className={`pill ${p.suspenso ? "bad" : "ok"}`}>{p.suspenso ? "Suspenso" : "Ativo"}</span>
                  <div className="small muted">{p.email} · {resumo}</div><div className="small" style={{ color: "var(--amber-ink)" }}>Nível {lv.n} · {lv.nome}</div></div>
                {isAdmin && p.id !== me?.id && <>
                  <select className="sel" style={{ width: 150, minHeight: 36 }} aria-label={`Papel de ${p.nome}`} value={p.papel} onChange={(e) => update(p.id, { papel: e.target.value as Perfil["papel"] })}><option value="equipe">Equipe</option><option value="admin">Administrador</option><option value="pendente">Pendente</option></select>
                  <button className="btn sm" onClick={() => { setEdit(p); setPerm((p.permissoes as Perm) ?? { completo: "sim" }); }}>Editar acesso</button>
                  <button className="btn sm" onClick={() => update(p.id, { suspenso: !p.suspenso })}>{p.suspenso ? "Reativar" : "Suspender"}</button>
                  <button className="btn sm danger" onClick={() => setRemover(p)}>Excluir acesso</button></>}
              </div>);
          })}
          <span className="small muted">As permissões por área ficam registradas em cada conta; o bloqueio fino por área chega na próxima etapa. Hoje, quem é Equipe acessa o workspace inteiro.</span>
        </section>
        <section className="card">
          <p className="eb">REGRAS DO JOGO</p><h2 className="h2">Gamificação da equipe</h2>
          <label className="row"><span className="grow"><b>XP e níveis</b><br /><span className="small muted">Barra de nível no menu e recompensas nas ações</span></span><input type="checkbox" checked={jogo.xp} disabled={!isAdmin} onChange={(e) => setJogo({ ...jogo, xp: e.target.checked })} /></label>
          <label className="row"><span className="grow"><b>Ranking semanal (Liga Spectra)</b><br /><span className="small muted">Mostra a Liga no Quartel-general</span></span><input type="checkbox" checked={jogo.ranking} disabled={!isAdmin} onChange={(e) => setJogo({ ...jogo, ranking: e.target.checked })} /></label>
          <Field label="Meta coletiva de decisões na fila por mês"><input className="in" type="number" min={1} style={{ width: 120 }} value={jogo.metaDecisoes} disabled={!isAdmin} onChange={(e) => setJogo({ ...jogo, metaDecisoes: Number(e.target.value) })} /></Field>
          <label className="row"><span className="grow"><b>Celebrações</b><br /><span className="small muted">Avisos de XP e conquistas</span></span><input type="checkbox" checked={jogo.celebracoes} disabled={!isAdmin} onChange={(e) => setJogo({ ...jogo, celebracoes: e.target.checked })} /></label>
          {isAdmin && <button className="btn dark" style={{ alignSelf: "flex-start" }} onClick={async () => { await saveDoc("config", jogo, "jogo"); toast("Regras do jogo salvas."); }}>Salvar regras</button>}
        </section>
      </div>

      {edit && <Modal eyebrow="EQUIPE SPECTRA" title="Editar permissões." sub={`${edit.nome} · ${edit.email}`} onClose={() => setEdit(null)} footer={<><span className="grow" /><button className="btn" onClick={() => setEdit(null)}>Cancelar</button><button className="btn primary" onClick={async () => { await update(edit.id, { permissoes: perm }); setEdit(null); }}>Editar permissões</button></>}>
        <PermForm p={perm} setP={setPerm} /></Modal>}
      {conv && <Modal eyebrow="EQUIPE SPECTRA" title="Gerar convite." onClose={() => setConv(false)} footer={<><span className="grow" /><button className="btn" onClick={() => setConv(false)}>Cancelar</button><button className="btn primary" onClick={convidar}><Copy size={16} />Gerar convite</button></>}>
        <div className="grid g2"><Field label="Nome"><input className="in" value={cv.nome} onChange={(e) => setCv({ ...cv, nome: e.target.value })} /></Field><Field label="E-mail"><input className="in" type="email" value={cv.email} onChange={(e) => setCv({ ...cv, email: e.target.value })} /></Field></div>
        <PermForm p={perm} setP={setPerm} />
        <span className="small muted">A pessoa ativa a conta em "Tenho um convite" com este e-mail. Ao liberar, as permissões escolhidas aqui são aplicadas.</span></Modal>}
      {remover && <Confirm danger text={`Remover o acesso de ${remover.nome || remover.email}?`} yes="Excluir acesso" onNo={() => setRemover(null)}
        onYes={async () => { const { error } = await sb.from("profiles").delete().eq("id", remover.id); if (error) toast(errMsg(error)); else { toast("Acesso removido."); refresh(); } setRemover(null); }} />}
    </main>
  );
}
