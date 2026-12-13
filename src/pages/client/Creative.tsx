import { useState } from "react";
import { FileText, Image, Lightbulb, Link2, Presentation, Trash2, Upload, LayoutGrid } from "lucide-react";
import { deleteDoc, patchDoc, saveDoc, uploadFile, useDocs } from "@/lib/db";
import { blobUrl } from "@/lib/supabase";
import { fmtDateTime } from "@/lib/format";
import type { Doc, ItemCriativo } from "@/lib/types";
import { Empty, Field, Modal, Xp, errMsg, useToast } from "@/components/ui";
import { useCliente } from "./ClientLayout";

const TIPOS = [
  { k: "Ideia", ic: Lightbulb }, { k: "Referência", ic: Link2 }, { k: "Documento", ic: FileText },
  { k: "Moodboard", ic: LayoutGrid }, { k: "Mural", ic: Presentation }, { k: "Upload", ic: Upload },
] as const;

export default function Creative() {
  const { cliente: c } = useCliente();
  const toast = useToast();
  const { items } = useDocs<ItemCriativo>("criativo", [["clienteId", c.id]]);
  const [q, setQ] = useState("");
  const [tipo, setTipo] = useState("");
  const [edit, setEdit] = useState<Partial<Doc<ItemCriativo>> | null>(null);
  const list = items.filter((i) => !tipo || i.tipo === tipo).filter((i) => !q || `${i.titulo} ${i.tags?.join(" ")} ${i.texto}`.toLowerCase().includes(q.toLowerCase()))
    .sort((a, b) => (b.em ?? "").localeCompare(a.em ?? ""));

  const salvar = async () => {
    if (!edit?.titulo?.trim()) { toast("Dê um nome à ideia."); return; }
    try {
      const { id, ...rest } = edit;
      await saveDoc<ItemCriativo>("criativo", { ...(rest as ItemCriativo), clienteId: c.id, em: rest.em ?? new Date().toISOString() }, id);
      toast(id ? "Ideia atualizada." : "Ideia salva. Os agentes já podem usar."); setEdit(null);
    } catch (e) { toast(errMsg(e)); }
  };
  const upload = async (f?: File) => {
    if (!f) return;
    try { const u = await uploadFile(f); await saveDoc<ItemCriativo>("criativo", { clienteId: c.id, titulo: f.name, tipo: "Upload", arquivos: [{ id: u.id, nome: u.nome, tipo: u.tipo }], em: new Date().toISOString() }); toast("Arquivo na central."); }
    catch (e) { toast(errMsg(e)); }
  };

  return (
    <section className="card">
      <div className="row"><div className="grow"><p className="eb">UM BOM INSIGHT MERECE UM LUGAR</p><h2 className="h2">Bora criar para {c.nome}?</h2><p className="small muted" style={{ margin: 0 }}>Ideias soltas, referências e possibilidades. Tudo conectado à marca e lido pelos agentes.</p></div><Xp>Ideia usada em post: +15 XP</Xp></div>
      <div className="grid g3" style={{ gridTemplateColumns: "repeat(6,minmax(0,1fr))" }}>
        {TIPOS.map(({ k, ic: Ic }) => k === "Upload"
          ? <label key={k} className="col" style={{ border: "1px solid var(--line)", background: "var(--soft)", borderRadius: 16, minHeight: 84, alignItems: "center", justifyContent: "center", cursor: "pointer", fontWeight: 600 }}><Ic size={22} color="var(--violet)" />{k}<input type="file" hidden onChange={(e) => upload(e.target.files?.[0])} /></label>
          : <button key={k} className="col" onClick={() => setEdit({ tipo: k, titulo: "", tags: [] })} style={{ border: "1px solid var(--line)", background: "var(--soft)", borderRadius: 16, minHeight: 84, alignItems: "center", justifyContent: "center", cursor: "pointer", fontWeight: 600 }}><Ic size={22} color="var(--violet)" />{k}</button>)}
      </div>
      <div className="row"><b className="grow">Seu mural de possibilidades · {items.length}</b>
        <input className="in" style={{ width: 260 }} aria-label="Buscar na central criativa" placeholder="Buscar ideias ou tags…" value={q} onChange={(e) => setQ(e.target.value)} />
        <select className="sel" style={{ width: 180 }} aria-label="Filtrar tipo de ideia" value={tipo} onChange={(e) => setTipo(e.target.value)}><option value="">Qualquer tipo</option>{TIPOS.map((t) => <option key={t.k}>{t.k}</option>)}</select></div>
      <div className="grid g3">
        {list.map((i) => (
          <article key={i.id} className="card soft" style={{ padding: 14 }}>
            <div className="row nowrap"><span className="pill violet">{i.tipo}</span>{i.portal && <span className="pill ok">No portal</span>}{i.usadoEmPost && <span className="pill warn">Usada em post</span>}<span className="grow" />
              <button className="btn sm icon danger" aria-label={`Excluir ${i.titulo}`} onClick={() => deleteDoc("criativo", i.id)}><Trash2 size={14} /></button></div>
            <button onClick={() => setEdit(i)} style={{ border: 0, background: "none", textAlign: "left", padding: 0, cursor: "pointer" }}><b>{i.titulo}</b>{i.texto && <div className="small muted" style={{ marginTop: 4 }}>{i.texto.slice(0, 160)}</div>}</button>
            {i.arquivos?.[0] && /image/.test(i.arquivos[0].tipo ?? "") && <img src={blobUrl(i.arquivos[0].id)} alt="" style={{ width: "100%", borderRadius: 10, maxHeight: 160, objectFit: "cover" }} />}
            {i.arquivos?.[0] && !/image/.test(i.arquivos[0].tipo ?? "") && <a href={blobUrl(i.arquivos[0].id)} target="_blank" rel="noreferrer" className="small"><Image size={12} /> {i.arquivos[0].nome}</a>}
            {i.url && <a className="small" href={i.url} target="_blank" rel="noreferrer">{i.url}</a>}
            <div className="row small muted">{i.tags?.map((t) => <span key={t}>#{t}</span>)}<span className="grow" />{fmtDateTime(i.em)}</div>
            <label className="row small"><input type="checkbox" checked={!!i.portal} onChange={(e) => patchDoc<ItemCriativo>("criativo", i.id, { portal: e.target.checked })} />Liberar no portal do cliente</label>
          </article>
        ))}
      </div>
      {!items.length && <Empty title="Tudo começa com uma ideia" action={<button className="btn primary" onClick={() => setEdit({ tipo: "Ideia", titulo: "", tags: [] })}>Adicionar ideia</button>}>Salve o que inspira a marca. Referências e ideias também ajudam os agentes a criar os próximos conteúdos.</Empty>}

      {edit && (
        <Modal eyebrow="CENTRAL CRIATIVA" title="Uma nova possibilidade." onClose={() => setEdit(null)} footer={<><span className="grow" /><button className="btn" onClick={() => setEdit(null)}>Cancelar</button><button className="btn dark" onClick={salvar}>Salvar ideia</button></>}>
          <div className="grid g2">
            <Field label="Título"><input className="in" value={edit.titulo ?? ""} onChange={(e) => setEdit({ ...edit, titulo: e.target.value })} placeholder="Dê um nome à sua ideia" /></Field>
            <Field label="Tipo"><select className="sel" value={edit.tipo} onChange={(e) => setEdit({ ...edit, tipo: e.target.value as ItemCriativo["tipo"] })}>{TIPOS.filter((t) => t.k !== "Upload").map((t) => <option key={t.k}>{t.k}</option>)}</select></Field>
          </div>
          <Field label="Tags (separadas por vírgula)"><input className="in" value={(edit.tags ?? []).join(", ")} onChange={(e) => setEdit({ ...edit, tags: e.target.value.split(",").map((t) => t.trim()).filter(Boolean) })} placeholder="Campanha, produto, inspiração…" /></Field>
          <Field label="Ideia, observações ou conteúdo"><textarea className="ta" value={edit.texto ?? ""} onChange={(e) => setEdit({ ...edit, texto: e.target.value })} placeholder="O que torna esta referência interessante para a marca?" /></Field>
          <Field label="Link da referência / documento"><input className="in" value={edit.url ?? ""} onChange={(e) => setEdit({ ...edit, url: e.target.value })} placeholder="https://…" /></Field>
          <label className="row small"><input type="checkbox" checked={!!edit.portal} onChange={(e) => setEdit({ ...edit, portal: e.target.checked })} /><span><b>Liberar no portal do cliente</b> — o cliente poderá ler esta ideia e abrir o link.</span></label>
        </Modal>
      )}
    </section>
  );
}
