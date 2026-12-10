import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { Camera, Palette, Pencil, Plus, Trash2 } from "lucide-react";
import { patchDoc, uploadFile, useDocs } from "@/lib/db";
import { useClientes, usePosts, useTarefas } from "@/lib/hooks";
import { energyOf } from "@/lib/metrics";
import { energyColor } from "@/lib/game";
import { CORES_CLIENTE } from "@/lib/format";
import { postStatus, type Analise, type Briefing, type Cliente, type Doc } from "@/lib/types";
import ClientModal from "@/components/ClientModal";
import { Avatar, Bar, Empty, Modal, errMsg, useToast } from "@/components/ui";

export default function Clients() {
  const toast = useToast();
  const { ativos, lixeira, loading } = useClientes();
  const { items: posts } = usePosts();
  const { items: tarefas } = useTarefas();
  const { items: briefings } = useDocs<Briefing>("briefings");
  const { items: analises } = useDocs<Analise>("analises");
  const [q, setQ] = useState("");
  const [status, setStatus] = useState("");
  const [tipo, setTipo] = useState("");
  const [modal, setModal] = useState<{ c?: Doc<Cliente> } | null>(null);
  const [trash, setTrash] = useState(false);
  const [cor, setCor] = useState<Doc<Cliente> | null>(null);

  const list = useMemo(() => ativos
    .filter((c) => !q || `${c.nome} ${c.handle} ${c.segmento}`.toLowerCase().includes(q.toLowerCase()))
    .filter((c) => !status || c.status === status).filter((c) => !tipo || c.tipo === tipo), [ativos, q, status, tipo]);

  const foto = async (c: Doc<Cliente>, f?: File) => {
    if (!f) return;
    try { const up = await uploadFile(f); await patchDoc<Cliente>("clientes", c.id, { fotoId: up.id }); toast("Foto atualizada."); } catch (e) { toast(errMsg(e)); }
  };

  return (
    <main className="main">
      <section className="page-head">
        <div className="grow"><p className="eb">CADA MARCA, UM UNIVERSO</p><h1 className="h1">Clientes.</h1>
          <p className="muted" style={{ margin: 0 }}><b style={{ color: "var(--text)" }}>{ativos.length} marcas</b>, infinitas possibilidades. Uma oportunidade ganha no CRM já chega aqui com serviços e contratos.</p></div>
        <button className="btn" onClick={() => setTrash(true)}><Trash2 size={16} />Lixeira <span className="pill">{lixeira.length}</span></button>
        <button className="btn primary" onClick={() => setModal({})}><Plus size={16} />Novo cliente</button>
      </section>
      <section className="row">
        <input className="in" style={{ flex: "1 1 280px", width: "auto" }} aria-label="Buscar clientes" placeholder="Buscar por nome, @ ou segmento…" value={q} onChange={(e) => setQ(e.target.value)} />
        <select className="sel" style={{ width: 190 }} aria-label="Status do cliente" value={status} onChange={(e) => setStatus(e.target.value)}><option value="">Todos os status</option><option>Ativo</option><option>Pausado</option><option>Encerrado</option></select>
        <select className="sel" style={{ width: 200 }} aria-label="Tipo de contratação" value={tipo} onChange={(e) => setTipo(e.target.value)}><option value="">Todos os contratos</option><option>Recorrente</option><option>Pontual</option><option>Misto</option></select>
      </section>

      {loading ? <div className="loading">Carregando…</div> : (
        <section className="grid g3">
          {list.map((c) => {
            const cp = posts.filter((p) => p.clienteId === c.id);
            const e = energyOf(c, tarefas.filter((t) => t.clienteId === c.id), cp, briefings.find((b) => b.clienteId === c.id), analises.filter((a) => a.clienteId === c.id));
            const cnt = (s: string) => cp.filter((p) => postStatus(p) === s).length;
            return (
              <article key={c.id} className="card" style={{ padding: 0, overflow: "hidden", gap: 0 }}>
                <div style={{ height: 86, background: `linear-gradient(135deg, ${c.cor ?? "#6a45c9"}, #15131d)`, padding: 12, display: "flex", justifyContent: "flex-end", gap: 6 }}>
                  <label className="btn sm icon" style={{ background: "rgba(255,255,255,.9)", border: 0, cursor: "pointer" }} aria-label={`Editar foto de ${c.nome}`}><Camera size={15} /><input type="file" hidden accept="image/*" onChange={(ev) => foto(c, ev.target.files?.[0])} /></label>
                  <button className="btn sm icon" style={{ background: "rgba(255,255,255,.9)", border: 0 }} aria-label={`Editar cor de ${c.nome}`} onClick={() => setCor(c)}><Palette size={15} /></button>
                  <button className="btn sm icon" style={{ background: "rgba(255,255,255,.9)", border: 0 }} aria-label={`Editar ${c.nome}`} onClick={() => setModal({ c })}><Pencil size={15} /></button>
                </div>
                <div className="col" style={{ padding: "0 18px 18px", marginTop: -30, gap: 12 }}>
                  <div className="row nowrap" style={{ alignItems: "flex-end" }}>
                    <span style={{ border: "4px solid #fff", borderRadius: 18, display: "inline-flex" }}><Avatar name={c.nome} color={c.cor} photo={c.fotoId} size={56} square /></span>
                    <span className="grow" /><span className="pill violet">{c.tipo}</span><span className={`pill ${c.status === "Ativo" ? "ok" : c.status === "Pausado" ? "warn" : ""}`}>{c.status}</span>
                  </div>
                  <div><div style={{ fontFamily: "var(--f-display)", fontSize: 20, fontWeight: 600 }}>{c.nome}</div><div className="small muted">{[c.segmento, c.handle, c.servicos?.[0]].filter(Boolean).join(" · ")}</div></div>
                  <div className="row nowrap small"><b>Energia {e.energia}</b><Bar pct={e.energia} color={energyColor(e.energia)} style={{ flex: 1 }} /><span className="muted">Onboarding {e.onboarding}%</span></div>
                  <div className="grid g4" style={{ gap: 6, textAlign: "center" }}>
                    {([["Rascunho", "var(--soft-2)", "var(--muted)"], ["Ajuste", "#fdf3f1", "#8e2f27"], ["Em aprovação", "#fff8e8", "var(--amber-ink)"], ["Aprovado", "#eef7f2", "var(--ok-ink)"]] as const).map(([s, bg, fg]) => (
                      <div key={s} style={{ background: bg, borderRadius: 10, padding: 6 }}><b>{cnt(s)}</b><div style={{ fontSize: 10, color: fg }}>{s === "Rascunho" ? "Rascunhos" : s === "Ajuste" ? "Ajustes" : s === "Aprovado" ? "Aprovados" : "Em aprov."}</div></div>))}
                  </div>
                  <Link className="btn dark" to={`/clientes/${c.id}`}>Abrir espaço do cliente</Link>
                </div>
              </article>
            );
          })}
          <button onClick={() => setModal({})} className="empty" style={{ minHeight: 300, cursor: "pointer", background: "transparent" }}><Plus size={28} color="var(--violet)" /><b>Novo universo</b><span className="small">Cadastre e deixe o Estrategista preparar o briefing.</span></button>
        </section>
      )}
      {!loading && !ativos.length && <Empty title="Nenhum cliente ainda.">Marque uma oportunidade como ganha no CRM ou cadastre um cliente.</Empty>}

      {modal && <ClientModal cliente={modal.c} onClose={() => setModal(null)} />}
      {trash && (
        <Modal eyebrow="AS HISTÓRIAS PODEM CONTINUAR" title="Lixeira de clientes." onClose={() => setTrash(false)}>
          {lixeira.map((c) => (
            <div key={c.id} className="row nowrap" style={{ border: "1px solid var(--line)", borderRadius: 14, padding: 10 }}>
              <Avatar name={c.nome} color={c.cor} photo={c.fotoId} size={38} square /><div className="grow"><b>{c.nome}</b><div className="small muted">{c.segmento}</div></div>
              <button className="btn sm" onClick={async () => { try { await patchDoc<Cliente>("clientes", c.id, { excluido: false }); toast("Cliente restaurado."); } catch (e) { toast(errMsg(e)); } }}>Restaurar</button>
            </div>
          ))}
          {!lixeira.length && <Empty title="A lixeira está vazia." />}
        </Modal>
      )}
      {cor && (
        <Modal title={`Cor de ${cor.nome}`} onClose={() => setCor(null)}>
          <div className="row">{CORES_CLIENTE.map((h) => <button key={h} aria-label={`Usar cor ${h}`} onClick={async () => { await patchDoc<Cliente>("clientes", cor.id, { cor: h }); setCor(null); toast("Cor atualizada."); }} style={{ width: 40, height: 40, borderRadius: "50%", border: 0, background: h, cursor: "pointer" }} />)}
            <input type="color" aria-label="Outra cor" defaultValue={cor.cor ?? "#9372d4"} onChange={async (e) => { await patchDoc<Cliente>("clientes", cor.id, { cor: e.target.value }); }} style={{ width: 48, height: 40, border: 0 }} /></div>
        </Modal>
      )}
    </main>
  );
}
