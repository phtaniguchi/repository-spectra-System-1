import { useEffect, useState } from "react";
import { Link, NavLink, Outlet, useNavigate, useOutletContext, useParams } from "react-router-dom";
import { ArrowLeft, Copy, ExternalLink, ShieldCheck } from "lucide-react";
import { sb } from "@/lib/supabase";
import { patchDoc, useDocs } from "@/lib/db";
import { useClientes, useMemoria, usePosts, useTarefas } from "@/lib/hooks";
import { useAuth } from "@/lib/auth";
import { pode } from "@/lib/acesso";
import { energyOf, trilhaOnboarding, type EtapaTrilha } from "@/lib/metrics";
import { thisMonth } from "@/lib/format";
import { naCompetencia } from "@/lib/tasks";
import type { Analise, Briefing, Cliente, DataEstrategica, Doc, ItemCriativo, Arquivo, KitVisual } from "@/lib/types";
import ClientModal from "@/components/ClientModal";
import { Avatar, Bar, Confirm, Modal, errMsg, useToast } from "@/components/ui";

export interface ClientCtx { cliente: Doc<Cliente>; trilha: EtapaTrilha[]; /** Os dados da trilha ainda estão chegando: não mostrar nada como bloqueado. */ trilhaCarregando: boolean }
export const useCliente = () => useOutletContext<ClientCtx>();
/** Uma etapa da trilha. Enquanto carrega, conta como liberada, para não piscar um cadeado. */
export function useEtapaDaTrilha(k: string) {
  const { trilha, trilhaCarregando } = useCliente();
  const e = trilha.find((x) => x.k === k)!;
  return { ...e, liberada: trilhaCarregando || e.liberada, carregando: trilhaCarregando };
}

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
        <p className="muted" style={{ margin: "6px 0 0" }}>Quem tiver o link vê os posts prontos que a equipe mandou para aprovação, os já aprovados, e as ideias e arquivos que você liberar. Ele pode aprovar, pedir ajuste e comentar. Uma aprovação basta: a dele ou a de vocês.</p></div></div>
      <div className="small" style={{ background: "var(--soft)", borderRadius: 12, padding: 10 }}><b>Informações internas ficam com a Spectra.</b> CRM, contratos, briefing, rascunhos, cérebro da marca, tarefas e notas internas não aparecem no portal.</div>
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
  const { items: tarefas, loading: l1 } = useTarefas(id);
  const { items: posts, loading: l2 } = usePosts(id);
  const { items: briefings, loading: l3 } = useDocs<Briefing>("briefings", [["clienteId", id]]);
  const { items: analises, loading: l4 } = useDocs<Analise>("analises", [["clienteId", id]]);
  const { items: kits, loading: l5 } = useDocs<KitVisual>("kits_visuais", [["clienteId", id]]);
  const { items: datas, loading: l6 } = useDocs<DataEstrategica>("datas_estrategicas", [["clienteId", id]]);
  const { me } = useAuth();
  const { rows: mem } = useMemoria(id);
  const [edit, setEdit] = useState(false);
  const [portal, setPortal] = useState(false);
  const [del, setDel] = useState(false);
  const c = items.find((x) => x.id === id);
  if (loading) return <main className="main"><div className="loading">Carregando…</div></main>;
  if (!c) return <main className="main"><p>Cliente não encontrado. <Link to="/clientes">Voltar para clientes</Link></p></main>;
  const e = energyOf(c, tarefas, posts, briefings[0], analises);
  const trilhaCarregando = l1 || l2 || l3 || l4 || l5 || l6;
  const trilha = trilhaOnboarding(c, { tarefas, posts, briefing: briefings[0], analises, kit: kits[0], datas, semTarefas: !pode(me, "tarefas") });
  const abertas = tarefas.map((t) => naCompetencia(t, thisMonth())).filter((t) => t && t.status !== "Concluída").length;
  const tabs: [string, string, string | number | null][] = [
    ["", "Onboarding", `${trilha.filter((s) => s.ok).length}/${trilha.length}`], ["cerebro", "Cérebro da marca", mem.filter((m) => m.ativo).length || null],
    ["central", "Central criativa", null], ["conteudo", "Conteúdo", posts.length || null],
    ...(pode(me, "tarefas") ? [["tarefas", "Tarefas", abertas || null] as [string, string, number | null]] : []), ["entregas", "Entregas", null], ["redes", "Redes sociais", null],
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
          {[["Portal do cliente", () => setPortal(true)], ["Editar cliente", () => setEdit(true)]].map(([n, f]) => (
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
      <Outlet context={{ cliente: c, trilha, trilhaCarregando } satisfies ClientCtx} />
      {edit && <ClientModal cliente={c} onClose={() => setEdit(false)} />}
      {portal && <PortalModal c={c} onClose={() => setPortal(false)} />}
      {del && <Confirm danger text={`Mover ${c.nome} para a lixeira?`} yes="Excluir cliente" onNo={() => setDel(false)}
        onYes={async () => { try { await patchDoc<Cliente>("clientes", c.id, { excluido: true }); toast("Cliente movido para a lixeira."); nav("/clientes"); } catch (er) { toast(errMsg(er)); } }} />}
    </main>
  );
}
