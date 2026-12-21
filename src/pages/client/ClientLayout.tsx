import { useEffect, useState } from "react";
import { Link, NavLink, Outlet, useNavigate, useOutletContext, useParams } from "react-router-dom";
import { ArrowLeft, Copy, ExternalLink, ShieldCheck } from "lucide-react";
import { sb } from "@/lib/supabase";
import { patchDoc, useDocs } from "@/lib/db";
import { useClientes, useMemoria, usePosts, useTarefas } from "@/lib/hooks";
import { energyOf } from "@/lib/metrics";
import type { Analise, Briefing, Cliente, Doc, ItemCriativo, Arquivo } from "@/lib/types";
import ClientModal from "@/components/ClientModal";
import SpecialistRequest from "@/components/SpecialistRequest";
import { Avatar, Bar, Confirm, Modal, errMsg, useToast } from "@/components/ui";

export interface ClientCtx { cliente: Doc<Cliente> }
export const useCliente = () => useOutletContext<ClientCtx>();

function PortalModal({ c, onClose }: { c: Doc<Cliente>; onClose: () => void }) {
  const toast = useToast();
  const [acc, setAcc] = useState<{ token: string; ativo: boolean } | null | undefined>(undefined);
  const [confirm, setConfirm] = useState<"novo" | "off" | null>(null);
  const { items: ideias } = useDocs<ItemCriativo>("criativo", [["clienteId", c.id]]);
  const { items: arqs } = useDocs<Arquivo>("arquivos", [["clienteId", c.id]]);
  useEffect(() => { sb.from("portal_acessos").select("token,ativo").eq("cliente_id", c.id).maybeSingle().then(({ data }) => setAcc(data ?? null)); }, [c.id]);
  const link = acc ? `${location.origin}/p/${acc.token}` : "";
  const save = async (row: { token?: string; ativo: boolean }) => {
    try { const { data, error } = await sb.from("portal_acessos").upsert({ cliente_id: c.id, ...row }).select("token,ativo").single(); if (error) throw error; setAcc(data); setConfirm(null); }
    catch (e) { toast(errMsg(e)); }
  };
  return (
    <Modal eyebrow="SPECTRA" title="Portal do cliente." onClose={onClose}>
      <div className="row nowrap" style={{ alignItems: "flex-start" }}><ShieldCheck size={22} color="var(--violet)" /><div><b>Um link. Só o universo de {c.nome}.</b>
        <p className="muted" style={{ margin: "6px 0 0" }}>Quem tiver o link vê os conteúdos que a equipe já aprovou, e as ideias e arquivos que você liberar. Pode aprovar, pedir ajuste e comentar. Um post só vai para as redes depois do ok do cliente aqui.</p></div></div>
      <div className="small" style={{ background: "var(--soft)", borderRadius: 12, padding: 10 }}><b>Informações internas ficam com a Spectra.</b> CRM, contratos, briefing, rascunhos, cérebro da marca e mensagens internas não aparecem no portal.</div>
      <div className="row"><span className="pill">{ideias.filter((i) => i.portal).length} ideias liberadas</span><span className="pill">{arqs.filter((a) => a.portal).length} arquivos liberados</span></div>
      {acc === undefined ? <div className="loading">Carregando…</div> : acc?.ativo ? (
        <>
          <label className="field">Link individual do cliente<input className="in" readOnly value={link} onFocus={(e) => e.target.select()} /></label>
          <div className="row">
            <button className="btn primary" onClick={async () => { try { await navigator.clipboard.writeText(link); toast("Link copiado."); } catch { toast("Selecione o link e copie com Ctrl+C."); } }}><Copy size={16} />Copiar link</button>
            <a className="btn" href={link} target="_blank" rel="noopener noreferrer"><ExternalLink size={16} />Visualizar portal</a>
            <span className="grow" />
            <button className="btn" onClick={() => setConfirm("novo")}>Gerar novo link</button>
            <button className="btn danger" onClick={() => setConfirm("off")}>Desativar acesso</button>
          </div>
        </>
      ) : (
        <div className="empty"><span>{acc ? "O acesso está desativado. O link antigo não abre mais." : "Este cliente ainda não tem link de portal."}</span>
          <button className="btn primary" onClick={() => save({ token: crypto.randomUUID(), ativo: true })}>{acc ? "Reativar com um link novo" : "Gerar link do portal"}</button></div>
      )}
      {confirm && <Confirm danger={confirm === "off"} text={confirm === "novo" ? "O link atual vai parar de funcionar. Gerar outro?" : "Desativar o acesso deste cliente ao portal?"}
        yes={confirm === "novo" ? "Gerar novo link" : "Desativar"} onNo={() => setConfirm(null)}
        onYes={() => save(confirm === "novo" ? { token: crypto.randomUUID(), ativo: true } : { ativo: false })} />}
    </Modal>
  );
}

export default function ClientLayout() {
  const { id = "" } = useParams();
  const nav = useNavigate();
  const toast = useToast();
  const { items, loading } = useClientes();
  const { items: tarefas } = useTarefas(id);
  const { items: posts } = usePosts(id);
  const { items: briefings } = useDocs<Briefing>("briefings", [["clienteId", id]]);
  const { items: analises } = useDocs<Analise>("analises", [["clienteId", id]]);
  const { items: msgs } = useDocs<{ em: string }>("mensagens", [["clienteId", id]]);
  const { rows: mem } = useMemoria(id);
  const [edit, setEdit] = useState(false);
  const [portal, setPortal] = useState(false);
  const [esp, setEsp] = useState(false);
  const [del, setDel] = useState(false);
  const c = items.find((x) => x.id === id);
  if (loading) return <main className="main"><div className="loading">Carregando…</div></main>;
  if (!c) return <main className="main"><p>Cliente não encontrado. <Link to="/clientes">Voltar para clientes</Link></p></main>;
  const e = energyOf(c, tarefas, posts, briefings[0], analises);
  const obDone = [!!c.nome, tarefas.length > 0, !!briefings[0]?.respostas?.trim(), analises.some((a) => a.aprovada)].filter(Boolean).length;
  const tabs: [string, string, string | number | null][] = [
    ["", "Onboarding", `${obDone}/4`], ["cerebro", "Cérebro da marca", mem.filter((m) => m.ativo).length || null], ["briefing", "Briefing", null], ["visual", "Visual", null],
    ["datas", "Datas estratégicas", null], ["central", "Central criativa", null], ["conteudo", "Conteúdo", posts.length || null], ["entregas", "Entregas", null],
    ["redes", "Redes sociais", null], ["mensagens", "Mensagens internas", msgs.length || null],
  ];

  return (
    <main className="main">
      <Link to="/clientes" className="row small" style={{ fontWeight: 600, textDecoration: "none" }}><ArrowLeft size={14} />Todos os clientes</Link>
      <section style={{ background: `linear-gradient(120deg, ${c.cor ?? "#6a45c9"} 0%, #15131d 70%)`, color: "#fff", borderRadius: 24, padding: 22, display: "flex", flexWrap: "wrap", alignItems: "center", gap: 18 }}>
        <Avatar name={c.nome} color={c.fotoId ? "#fff" : (c.cor || "var(--ink)")} photo={c.fotoId} size={72} square />
        <div className="col" style={{ flex: "1 1 280px", gap: 4 }}>
          <span className="eb" style={{ color: "#d9d4e8" }}>ESPAÇO DE CRIAÇÃO / {c.tipo.toUpperCase()}</span>
          <span style={{ font: "700 32px var(--f-display)" }}>{c.nome}.</span>
          <span className="small" style={{ color: "#d9d4e8" }}>{[c.segmento, c.handle].filter(Boolean).join(" · ")} · <span className="pill ok">{c.status}</span></span>
          <div className="row nowrap small" style={{ marginTop: 6 }}><b>Energia {e.energia}</b><Bar pct={e.energia} color="var(--amber)" style={{ width: 180, background: "rgba(255,255,255,.2)" }} /><span style={{ color: "#d9d4e8" }}>{mem.filter((m) => m.ativo).length} regras no cérebro</span></div>
        </div>
        <div className="row">
          {[["Pedir ao especialista", () => setEsp(true)], ["Pedidos", () => nav(`/agentes/especialistas?cliente=${c.id}`)], ["Tarefas", () => nav(`/tarefas/${c.id}`)], ["Portal do cliente", () => setPortal(true)], ["Editar cliente", () => setEdit(true)]].map(([n, f]) => (
            <button key={n as string} className="btn" style={{ background: "transparent", color: "#fff", borderColor: "#4a4460" }} onClick={f as () => void}>{n as string}</button>))}
          <button className="btn" style={{ background: "transparent", color: "#ffc9c3", borderColor: "#4a4460" }} onClick={() => setDel(true)}>Excluir cliente</button>
        </div>
      </section>
      <nav className="tabs" aria-label="Abas do cliente">
        {tabs.map(([to, n, b]) => (
          <NavLink key={n} end={to === ""} to={to ? `/clientes/${c.id}/${to}` : `/clientes/${c.id}`} className={({ isActive }) => `tab ${isActive ? "active" : ""}`}>{n}{b !== null && <span className="count">{b}</span>}</NavLink>
        ))}
        <NavLink to={`/arquivos?cliente=${c.id}`} className="tab">Arquivos</NavLink>
      </nav>
      <Outlet context={{ cliente: c } satisfies ClientCtx} />
      {edit && <ClientModal cliente={c} onClose={() => setEdit(false)} />}
      {portal && <PortalModal c={c} onClose={() => setPortal(false)} />}
      {esp && <SpecialistRequest clienteId={c.id} onClose={() => setEsp(false)} />}
      {del && <Confirm danger text={`Mover ${c.nome} para a lixeira?`} yes="Excluir cliente" onNo={() => setDel(false)}
        onYes={async () => { try { await patchDoc<Cliente>("clientes", c.id, { excluido: true }); toast("Cliente movido para a lixeira."); nav("/clientes"); } catch (er) { toast(errMsg(er)); } }} />}
    </main>
  );
}
