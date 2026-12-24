import { useEffect, useRef, useState } from "react";
import { ArrowUpRight, FileText, LayoutGrid, Lightbulb, Link2, Paperclip, Plus, Presentation, Search, Trash2, Upload } from "lucide-react";
import { deleteDoc, patchDoc, saveDoc, uploadFile, useDocs } from "@/lib/db";
import { blobUrl } from "@/lib/supabase";
import { fmtDateTime, plural } from "@/lib/format";
import type { Doc, ItemCriativo } from "@/lib/types";
import { Empty, Field, Modal, errMsg, useToast } from "@/components/ui";
import { useCliente } from "./ClientLayout";

/** A cor de cada tipo vem de `data-tipo` no app.css. */
const TIPOS = [
  { k: "Ideia", ic: Lightbulb, d: "Um pensamento solto" }, { k: "Referência", ic: Link2, d: "Algo que inspira" }, { k: "Documento", ic: FileText, d: "Texto ou link de apoio" },
  { k: "Moodboard", ic: LayoutGrid, d: "Clima e estética" }, { k: "Mural", ic: Presentation, d: "Quadro de conexões" }, { k: "Upload", ic: Upload, d: "Arquivo do aparelho" },
] as const;
const icone = (k?: string) => TIPOS.find((t) => t.k === k)?.ic ?? Lightbulb;
const site = (u: string) => { try { return new URL(u).hostname.replace(/^www\./, ""); } catch { return u; } };

/** Quantas colunas cabem no mural. Os cartões têm alturas diferentes e se encaixam, mantendo a ordem da esquerda para a direita. */
function useColunas() {
  const ref = useRef<HTMLDivElement>(null);
  const [n, setN] = useState(3);
  useEffect(() => {
    if (!ref.current) return;
    const ro = new ResizeObserver(([e]) => setN(Math.max(1, Math.floor((e.contentRect.width + 14) / 314))));
    ro.observe(ref.current);
    return () => ro.disconnect();
  }, []);
  return { ref, n };
}

/** Um item do mural: imagem ou arquivo no topo, a ideia no meio e a liberação para o portal no pé. */
function Cartao({ i, onOpen }: { i: Doc<ItemCriativo>; onOpen: () => void }) {
  const Ic = icone(i.tipo), arq = i.arquivos?.[0], imagem = !!arq && /image/.test(arq.tipo ?? "");
  return (
    <article className="mu-card" data-tipo={i.tipo}>
      {arq && imagem && <a className="mu-img" href={blobUrl(arq.id)} target="_blank" rel="noreferrer" aria-label={`Abrir a imagem de ${i.titulo}`}><img src={blobUrl(arq.id)} alt="" loading="lazy" /></a>}
      <div className="mu-corpo">
        <header><span className="mu-tipo"><Ic size={14} aria-hidden="true" />{i.tipo}</span>{i.usadoEmPost && <span className="mu-usada">Usada em post</span>}
          <button className="cerebro-lixo" aria-label={`Excluir ${i.titulo}`} title="Excluir" onClick={() => deleteDoc("criativo", i.id)}><Trash2 size={15} /></button></header>
        <button className="mu-abrir" onClick={onOpen}><b>{i.titulo}</b>{i.texto && <span>{i.texto}</span>}</button>
        {arq && !imagem && <a className="mu-link" href={blobUrl(arq.id)} target="_blank" rel="noreferrer"><Paperclip size={15} aria-hidden="true" /><span>{arq.nome}</span><ArrowUpRight size={15} aria-hidden="true" /></a>}
        {i.url && <a className="mu-link" href={i.url} title={i.url} target="_blank" rel="noreferrer"><Link2 size={15} aria-hidden="true" /><span>{site(i.url)}</span><ArrowUpRight size={15} aria-hidden="true" /></a>}
        {!!i.tags?.length && <div className="mu-tags">{i.tags.map((t) => <span key={t}>#{t}</span>)}</div>}
      </div>
      <footer><span>{fmtDateTime(i.em)}</span>
        <label className="chave" title="Liberar no portal do cliente"><input type="checkbox" role="switch" aria-label={`Liberar ${i.titulo} no portal do cliente`} checked={!!i.portal} onChange={(e) => patchDoc<ItemCriativo>("criativo", i.id, { portal: e.target.checked })} /><i aria-hidden="true" />{i.portal ? "No portal" : "Fora do portal"}</label></footer>
    </article>
  );
}

export default function Creative() {
  const { cliente: c } = useCliente();
  const toast = useToast();
  const { items, loading } = useDocs<ItemCriativo>("criativo", [["clienteId", c.id]]);
  const [q, setQ] = useState("");
  const [tipo, setTipo] = useState("");
  const [edit, setEdit] = useState<Partial<Doc<ItemCriativo>> | null>(null);
  const { ref, n: colunas } = useColunas();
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

  const nova = (k: ItemCriativo["tipo"]) => setEdit({ tipo: k, titulo: "", tags: [] });

  return (
    <div className="ct" ref={ref}>
      <section className="card ct-topo">
        <div className="mu-hero"><span className="et-ic"><Lightbulb size={28} aria-hidden="true" /></span>
          <div><p className="eb">UM BOM INSIGHT MERECE UM LUGAR</p><h2>Bora criar para {c.nome}?</h2><p>Ideias soltas, referências e possibilidades. Tudo conectado à marca e lido pelos agentes.</p></div></div>
        <div className="mu-criar" role="group" aria-label="Adicionar à central criativa">
          {TIPOS.map(({ k, ic: Ic, d }) => {
            const dentro = <><i><Ic size={20} aria-hidden="true" /></i><span><b>{k}</b><small>{d}</small></span><Plus className="mu-mais" size={16} aria-hidden="true" /></>;
            return k === "Upload"
              ? <label key={k} data-tipo={k}>{dentro}<input type="file" className="sr" aria-label="Enviar arquivo" onChange={(e) => { upload(e.target.files?.[0]); e.target.value = ""; }} /></label>
              : <button key={k} data-tipo={k} onClick={() => nova(k)}>{dentro}</button>;
          })}
        </div>
      </section>

      {!!items.length && <section className="card ct-barra mu-barra">
        <div className="ct-linha"><h3>Seu mural de possibilidades</h3><label className="ct-busca"><Search size={16} aria-hidden="true" /><input className="in" aria-label="Buscar na central criativa" placeholder="Buscar ideias ou tags…" value={q} onChange={(e) => setQ(e.target.value)} /></label></div>
        <div className="mu-filtros" role="group" aria-label="Filtrar por tipo">
          <button aria-pressed={!tipo} onClick={() => setTipo("")}>Tudo <i>{items.length}</i></button>
          {TIPOS.map(({ k, ic: Ic }) => { const n = items.filter((i) => i.tipo === k).length; return (
            <button key={k} data-tipo={k} data-zero={!n} aria-pressed={tipo === k} onClick={() => setTipo(tipo === k ? "" : k)}><Ic size={15} aria-hidden="true" />{k} <i>{n}</i></button>); })}
        </div>
      </section>}

      {!!list.length && <div className="mu-grade">{Array.from({ length: colunas }, (_, k) => <div key={k}>{list.filter((_, x) => x % colunas === k).map((i) => <Cartao key={i.id} i={i} onOpen={() => setEdit(i)} />)}</div>)}</div>}
      {!!items.length && !list.length && <Empty title="Nada encontrado no mural." action={<button className="btn" onClick={() => { setQ(""); setTipo(""); }}>Ver tudo</button>}>Tente outra palavra ou outro tipo.</Empty>}
      {!items.length && (loading ? <div className="loading">Carregando…</div> : <div className="mu-vazio"><Empty title="Tudo começa com uma ideia" action={<button className="btn primary" onClick={() => nova("Ideia")}><Plus size={17} />Adicionar ideia</button>}>Salve o que inspira a marca. Referências e ideias também ajudam os agentes a criar os próximos conteúdos.</Empty></div>)}
      {!!list.length && <span className="small muted">{plural(list.length, "item no mural", "itens no mural")}{tipo || q ? ` de ${items.length}` : ""}, do mais novo ao mais antigo</span>}

      {edit && (
        <Modal eyebrow="CENTRAL CRIATIVA" title={edit.id ? "Editar possibilidade." : "Uma nova possibilidade."} onClose={() => setEdit(null)} footer={<><span className="grow" /><button className="btn" onClick={() => setEdit(null)}>Cancelar</button><button className="btn primary" onClick={salvar}>Salvar ideia</button></>}>
          <Field label="Título"><input className="in" value={edit.titulo ?? ""} onChange={(e) => setEdit({ ...edit, titulo: e.target.value })} placeholder="Dê um nome à sua ideia" /></Field>
          <div className="field" role="group" aria-label="Tipo">Tipo
            <div className="mu-filtros">{TIPOS.filter((t) => t.k !== "Upload" || edit.tipo === "Upload").map(({ k, ic: Ic }) => <button key={k} type="button" data-tipo={k} aria-pressed={edit.tipo === k} onClick={() => setEdit({ ...edit, tipo: k })}><Ic size={15} aria-hidden="true" />{k}</button>)}</div></div>
          <Field label="Ideia, observações ou conteúdo"><textarea className="ta" style={{ minHeight: 130 }} value={edit.texto ?? ""} onChange={(e) => setEdit({ ...edit, texto: e.target.value })} placeholder="O que torna esta referência interessante para a marca?" /></Field>
          <div className="grid g2">
            <Field label="Link da referência / documento"><input className="in" value={edit.url ?? ""} onChange={(e) => setEdit({ ...edit, url: e.target.value })} placeholder="https://…" /></Field>
            <Field label="Tags (separadas por vírgula)"><input className="in" value={(edit.tags ?? []).join(", ")} onChange={(e) => setEdit({ ...edit, tags: e.target.value.split(",").map((t) => t.trim()).filter(Boolean) })} placeholder="Campanha, produto, inspiração…" /></Field>
          </div>
          <label className="escolha mu-portal" data-on={!!edit.portal}><input type="checkbox" checked={!!edit.portal} onChange={(e) => setEdit({ ...edit, portal: e.target.checked })} /><span><b>Liberar no portal do cliente</b><small>O cliente poderá ler esta ideia e abrir o link.</small></span></label>
        </Modal>
      )}
    </div>
  );
}
