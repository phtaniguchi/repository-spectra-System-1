import { useCallback, useState } from "react";
import { Bold, Copy, Italic, Send, Upload, X } from "lucide-react";
import { deleteDoc, saveDoc, uploadFile, useDocs } from "@/lib/db";
import { blobUrl } from "@/lib/supabase";
import { useAuth } from "@/lib/auth";
import { useClientes } from "@/lib/hooks";
import { pedirAoEspecialista, useMacs } from "@/lib/especialistas";
import { fmtDateTime } from "@/lib/format";
import { APROV, ETAPAS_POST, FORMATOS, PUBLICACAO, REDES_POST, postStatus, type Aprov, type Arquivo, type Doc, type EtapaKey, type Mensagem, type Post } from "@/lib/types";
import AgentButton from "./AgentButton";
import PublicarPost from "./PublicarPost";
import { Bar, Confirm, Field, Modal, Xp, errMsg, useToast } from "./ui";

const corAprov: Record<Aprov, string> = { Rascunho: "", "Em aprovação": "warn", Ajuste: "bad", Aprovado: "ok" };

function Editor({ value, onChange, label, ph }: { value: string; onChange: (v: string) => void; label: string; ph: string }) {
  const wrap = (m: string) => {
    const el = document.getElementById(`ed-${label}`) as HTMLTextAreaElement | null;
    if (!el) return;
    const { selectionStart: a, selectionEnd: b } = el;
    onChange(value.slice(0, a) + m + value.slice(a, b) + m + value.slice(b));
  };
  return (
    <div className="col" style={{ gap: 6 }}>
      <div className="row small muted" style={{ gap: 4 }}>
        <button type="button" className="btn sm icon" aria-label="Destacar texto em negrito" onClick={() => wrap("**")}><Bold size={14} /></button>
        <button type="button" className="btn sm icon" aria-label="Destacar texto em itálico" onClick={() => wrap("_")}><Italic size={14} /></button>
        Texto livre · Markdown<span className="grow" />
        <button type="button" className="btn sm" onClick={() => navigator.clipboard.writeText(value)}><Copy size={14} />Copiar</button>
      </div>
      <textarea id={`ed-${label}`} aria-label={label} className="ta" style={{ minHeight: 220 }} value={value} onChange={(e) => onChange(e.target.value)} placeholder={ph} />
      <span className="small muted">{value.length} caracteres</span>
    </div>
  );
}

export default function PostEditor({ post, onClose, onNext }: { post: Doc<Post> | Post; onClose: () => void; onNext?: () => void }) {
  const { me } = useAuth();
  const toast = useToast();
  const { ativos: clientes } = useClientes();
  const id = (post as Doc<Post>).id as string | undefined;
  const [p, setP] = useState<Post>(post);
  const [etapa, setEtapa] = useState<EtapaKey>("tema");
  const [painel, setPainel] = useState<null | "formato" | "notas" | "replicar">(null);
  const [nota, setNota] = useState("");
  const [rep, setRep] = useState<string[]>([]);
  const [repMidia, setRepMidia] = useState(false);
  const [del, setDel] = useState(false);
  const [publicar, setPublicar] = useState<string | null>(null);
  // Estável entre as teclas digitadas: a janela devolve o foco ao primeiro campo quando esta função muda.
  const fechar = useCallback(() => { if (!publicar) onClose(); }, [publicar, onClose]);
  const { items: notas } = useDocs<Mensagem>("mensagens", [["clienteId", p.clienteId]]);
  const { items: biblioteca } = useDocs<Arquivo>("arquivos", [["clienteId", p.clienteId]]);
  const cli = clientes.find((c) => c.id === p.clienteId);
  const { prontos, online } = useMacs();
  const [pedindoArte, setPedindoArte] = useState(false);
  const designerPronto = prontos.has("designer");
  const pedirArte = async () => {
    if (!id) return;
    setPedindoArte(true);
    try {
      await pedirAoEspecialista({
        agente_id: "designer", cliente_id: p.clienteId, tipo: "criar_arte", prioridade: "normal",
        titulo: `Arte: ${p.titulo || "post"}`,
        instrucoes: `Criar a arte deste post (${p.formato}, ${p.canal}) seguindo a direção de arte e o roteiro.`,
        entrada: { post_id: id, post: { titulo: p.titulo, data: p.data, formato: p.formato, canal: p.canal, tema: p.etapas.tema.texto,
          roteiro: p.etapas.roteiro.texto, direcao: p.etapas.direcao.texto, legenda: p.etapas.legenda.texto } },
      });
      toast(online.length ? "Pedido enviado ao Designer. A arte chega na fila de aprovação em alguns minutos." : "Pedido na fila. O Designer começa quando o Mac do Pedro ligar.");
    } catch (e) { toast(errMsg(e)); } finally { setPedindoArte(false); }
  };
  const setE = <K extends EtapaKey>(k: K, patch: Partial<Post["etapas"][K]>) => setP((x) => ({ ...x, etapas: { ...x.etapas, [k]: { ...x.etapas[k], ...patch } } }));
  const aprovadas = ETAPAS_POST.filter((e) => p.etapas[e.k].status === "Aprovado").length;
  const meta = ETAPAS_POST.find((e) => e.k === etapa)!;

  const salvar = async (fechar = true) => {
    if (!p.etapas.tema.texto.trim() && !p.titulo.trim()) { toast("Defina o tema do conteúdo."); setEtapa("tema"); return null; }
    try {
      const body: Post = { ...p, titulo: p.titulo || p.etapas.tema.texto.slice(0, 80), mes: p.data?.slice(0, 7), status: postStatus(p) };
      const novoId = await saveDoc<Post>("posts", body, id);
      toast("Conteúdo salvo.");
      if (fechar) onClose();
      return novoId;
    } catch (e) { toast(errMsg(e)); return null; }
  };
  const todas = (s: Aprov) => setP((x) => ({ ...x, etapas: Object.fromEntries(ETAPAS_POST.map((e) => [e.k, { ...x.etapas[e.k], status: s }])) as Post["etapas"] }));
  const addMidia = async (files: FileList | null) => {
    if (!files) return;
    try {
      const novos = [];
      for (const f of Array.from(files)) {
        if (f.size > (f.type.startsWith("video") ? 100e6 : 25e6)) { toast(`${f.name} passa do limite.`); continue; }
        const u = await uploadFile(f); novos.push({ id: u.id, nome: u.nome, tipo: u.tipo });
        await saveDoc<Arquivo>("arquivos", { clienteId: p.clienteId, nome: u.nome, tipo: u.tipo, tamanho: u.tamanho, pasta: "Usados", assetId: u.id, em: new Date().toISOString() });
      }
      setE("midia", { itens: [...p.etapas.midia.itens, ...novos] });
    } catch (e) { toast(errMsg(e)); }
  };
  const enviarNota = async () => {
    if (!id) { toast("Salve o conteúdo primeiro para registrar mensagens internas."); return; }
    if (!nota.trim()) return;
    await saveDoc<Mensagem>("mensagens", { clienteId: p.clienteId, postId: id, texto: nota.trim(), por: me?.id ?? "", porNome: me?.nome ?? me?.email, em: new Date().toISOString() });
    setNota("");
  };
  const replicar = async () => {
    try {
      for (const cid of rep) {
        const copia: Post = { ...p, clienteId: cid, publicacao: "Não programado", status: "Rascunho",
          etapas: Object.fromEntries(ETAPAS_POST.map((e) => [e.k, { ...p.etapas[e.k], status: "Rascunho", ...(e.k === "midia" && !repMidia ? { itens: [], capaId: undefined } : {}) }])) as Post["etapas"] };
        await saveDoc<Post>("posts", copia);
      }
      toast(`Replicado para ${rep.length} cliente(s) como rascunho.`); setPainel(null); setRep([]);
    } catch (e) { toast(errMsg(e)); }
  };

  // A janela de publicar abre por cima, fora desta (Esc fecha só a de cima).
  const janelaPublicar = publicar && <PublicarPost id={publicar} post={p} onClose={() => setPublicar(null)} onPedido={() => setP((x) => ({ ...x, publicacao: "Programação automática" }))} />;

  return (<>
    <Modal size="wide" eyebrow={`${cli?.nome ?? ""} / ${p.canal}`.toUpperCase()} title={`${p.titulo || "Novo conteúdo"}.`} onClose={fechar}
      footer={<>
        <select className="sel" style={{ width: 200 }} aria-label="Publicação do conteúdo" value={p.publicacao} onChange={(e) => setP({ ...p, publicacao: e.target.value as Post["publicacao"] })}>{PUBLICACAO.filter((s) => !["Programação automática", "Publicar agora"].includes(s) || s === p.publicacao).map((s) => <option key={s}>{s}</option>)}</select>
        <button className="btn" onClick={() => todas("Em aprovação")}>Enviar todas para aprovação</button>
        <button className="btn" style={{ color: "var(--ok-ink)" }} onClick={() => todas("Aprovado")}>Aprovar todas as etapas</button>
        {id && <button className="btn danger" onClick={() => setDel(true)}>Excluir conteúdo</button>}
        <span className="grow" />
        <button className="btn" onClick={() => { const i = ETAPAS_POST.findIndex((e) => e.k === etapa); setEtapa(ETAPAS_POST[(i + 1) % 5].k); }}>Próxima etapa</button>
        <button className="btn" onClick={async () => { const salvo = id ? await salvar(false) : null; if (salvo) setPublicar(salvo); }} disabled={!id} title={id ? "Instagram e Facebook, depois da revisão e da sua aprovação" : "Salve o post antes de publicar"}><Send size={16} />Publicar nas redes</button>
        <button className="btn primary" onClick={() => salvar()}>Salvar conteúdo</button>
        {onNext && <button className="btn" onClick={async () => { if (await salvar(false)) onNext(); }}>Próximo conteúdo →</button>}
      </>}>
      <div className="row">
        <span className="pill">{p.formato}</span><span className={`pill ${corAprov[postStatus(p)]}`}>{postStatus(p)}</span>
        <input className="in" type="date" aria-label="Data do conteúdo" style={{ width: 170 }} value={p.data ?? ""} onChange={(e) => setP({ ...p, data: e.target.value, mes: e.target.value.slice(0, 7) })} />
        <input className="in" type="time" aria-label="Horário do conteúdo" style={{ width: 120 }} value={p.hora ?? ""} onChange={(e) => setP({ ...p, hora: e.target.value })} />
        <button className="btn" onClick={() => setPainel(painel === "formato" ? null : "formato")}>Formato e redes</button>
        <button className="btn" onClick={() => setPainel(painel === "notas" ? null : "notas")}>Mensagens internas do post</button>
        <button className="btn" onClick={() => setPainel(painel === "replicar" ? null : "replicar")}>Replicar conteúdo</button>
        <span className="grow" />
        <AgentButton className="btn" agente="redator" acao="escrever_post" clienteId={p.clienteId} entrada={() => ({ post_atual: p, ...(id ? { post_id: id } : {}), pedido: "Complete ou melhore roteiro, direção e legenda deste post." })}>Pedir ao Redator</AgentButton>
        <button className="btn" disabled={!id || !designerPronto || pedindoArte} onClick={pedirArte}
          title={!id ? "Salve o post antes de pedir a arte" : !designerPronto ? "O Designer ainda não está pronto no Mac" : "O Designer cria a arte em PNG a partir da direção de arte"}>
          {pedindoArte ? "Enviando…" : designerPronto ? "Pedir arte ao Designer" : "Arte pelo Designer · em breve"}</button>
      </div>

      <div style={{ display: "grid", gridTemplateColumns: painel ? "220px 1fr 300px" : "220px 1fr", gap: 16 }}>
        <nav className="col" aria-label="Etapas do post" style={{ background: "var(--soft)", borderRadius: 16, padding: 14, gap: 6 }}>
          <span className="eb">5 fases · {aprovadas}/5 aprovadas</span>
          <Bar pct={(aprovadas / 5) * 100} color="var(--ok)" />
          {ETAPAS_POST.map((e, i) => (
            <button key={e.k} onClick={() => setEtapa(e.k)} className="row nowrap" style={{ border: etapa === e.k ? "2px solid var(--violet)" : "1px solid transparent", background: etapa === e.k ? "#fff" : "transparent", borderRadius: 14, padding: 10, cursor: "pointer", textAlign: "left" }}>
              <span className="pill" style={{ background: etapa === e.k ? "var(--violet)" : undefined, color: etapa === e.k ? "#fff" : undefined }}>{String(i + 1).padStart(2, "0")}</span>
              <span className="grow"><b style={{ display: "block" }}>{e.n}</b><span className={`small pill ${corAprov[p.etapas[e.k].status]}`} style={{ padding: "1px 6px" }}>{p.etapas[e.k].status}</span></span>
            </button>))}
          <div className="card dark small" style={{ padding: 12, gap: 4 }}><b style={{ color: "var(--amber-light)" }}>Aprovado pelo cliente de primeira</b><span>+20 XP para quem supervisionou</span></div>
        </nav>

        <div className="col" style={{ gap: 14 }}>
          <div className="row"><div className="grow"><p className="eb">{String(ETAPAS_POST.indexOf(meta) + 1).padStart(2, "0")} · {meta.n}</p><h3 style={{ fontSize: 22 }}>{meta.t}</h3></div>
            <Field label={`Aprovação de ${meta.n}`} style={{ width: 180 }}><select className="sel" value={p.etapas[etapa].status} onChange={(e) => setE(etapa, { status: e.target.value as Aprov })}>{APROV.map((s) => <option key={s}>{s}</option>)}</select></Field></div>
          {etapa === "tema" && <>
            <Field label="Tema do conteúdo *"><input className="in" value={p.etapas.tema.texto} onChange={(e) => { setE("tema", { texto: e.target.value }); setP((x) => ({ ...x, titulo: e.target.value.slice(0, 80) })); }} placeholder="Qual história vamos contar?" /></Field>
            <div className="field">Links de referência
              {p.etapas.tema.refs.map((r, i) => <input key={i} className="in" aria-label={`Referência ${i + 1}`} value={r} onChange={(e) => setE("tema", { refs: p.etapas.tema.refs.map((x, j) => j === i ? e.target.value : x) })} placeholder={`Cole o ${i + 1}º link de referência…`} />)}
              <button type="button" className="btn sm" style={{ alignSelf: "flex-start" }} onClick={() => setE("tema", { refs: [...p.etapas.tema.refs, ""] })}>+ Adicionar referência</button></div>
            <Field label="Tags (separadas por vírgula)"><input className="in" value={(p.tags ?? []).join(", ")} onChange={(e) => setP({ ...p, tags: e.target.value.split(",").map((t) => t.trim()).filter(Boolean) })} placeholder="Campanha, produto, bastidores…" /></Field>
          </>}
          {etapa === "roteiro" && <Editor label="Roteiro completo" value={p.etapas.roteiro.texto} onChange={(v) => setE("roteiro", { texto: v })} ph={"Slide 1 / Cena 1 — Texto completo…\n\nSlide 2 / Cena 2 — Desenvolvimento…\n\nEncerramento / CTA…"} />}
          {etapa === "direcao" && <>
            <Editor label="Direção de gravação e fotografia" value={p.etapas.direcao.texto} onChange={(v) => setE("direcao", { texto: v })} ph={"Gravação: ambiente, enquadramento, falas e movimentos.\n\nFotografia: luz, composição, produtos e detalhes.\n\nDesign: hierarquia, estilo, cores e referências."} />
            <Field label="Direção de edição"><textarea className="ta" value={p.etapas.direcao.edicao ?? ""} onChange={(e) => setE("direcao", { edicao: e.target.value })} placeholder="Cortes, ritmo, B-roll, grafismos e sincronização com a fala." /></Field>
          </>}
          {etapa === "midia" && <>
            <div className="row"><b className="grow">Mídias do conteúdo · {p.etapas.midia.itens.length}</b><span className="small muted">Capa geral: clique em ★</span></div>
            <div className="row">{p.etapas.midia.itens.map((m, i) => (
              <div key={m.id} style={{ position: "relative", width: 110 }}>
                {/image/.test(m.tipo ?? "") ? <img src={blobUrl(m.id)} alt="" style={{ width: 110, height: 138, objectFit: "cover", borderRadius: 10, border: p.etapas.midia.capaId === m.id ? "3px solid var(--amber)" : undefined }} />
                  : <div className="empty" style={{ width: 110, height: 138, padding: 6 }}>{m.nome}</div>}
                <div className="row nowrap" style={{ position: "absolute", top: 4, right: 4, gap: 2 }}>
                  <button className="btn sm icon" aria-label="Usar como capa" onClick={() => setE("midia", { capaId: m.id })}>★</button>
                  <button className="btn sm icon" aria-label="Remover mídia" onClick={() => setE("midia", { itens: p.etapas.midia.itens.filter((_, j) => j !== i) })}><X size={12} /></button></div>
              </div>))}</div>
            <label className="empty" style={{ cursor: "pointer" }}><Upload size={20} /><b>Clique ou arraste os arquivos aqui</b>Imagens até 25 MB e vídeos até 100 MB por arquivo.<input type="file" hidden multiple accept="image/*,video/*" onChange={(e) => addMidia(e.target.files)} /></label>
            {!!biblioteca.length && <div className="col"><b className="small">Ou escolha da biblioteca do cliente</b><div className="row">{biblioteca.filter((a) => a.assetId).slice(0, 12).map((a) => (
              <button key={a.id} className="btn sm" onClick={() => setE("midia", { itens: [...p.etapas.midia.itens, { id: a.assetId!, nome: a.nome, tipo: a.tipo }] })}>{a.nome}</button>))}</div></div>}
          </>}
          {etapa === "legenda" && <Editor label="Legenda" value={p.etapas.legenda.texto} onChange={(v) => setE("legenda", { texto: v })} ph="Escreva a legenda completa, mensagem principal e chamada para ação…" />}
        </div>

        {painel && (
          <aside className="col card soft" style={{ padding: 14 }}>
            <div className="row"><b className="grow">{painel === "formato" ? "Formato e redes" : painel === "notas" ? "Notas internas do post" : "Replicar conteúdo"}</b><button className="btn sm icon" aria-label="Fechar painel lateral" onClick={() => setPainel(null)}><X size={14} /></button></div>
            {painel === "formato" && <>
              <Field label="Canal do conteúdo"><select className="sel" value={p.canal} onChange={(e) => setP({ ...p, canal: e.target.value as Post["canal"] })}><option>Feed</option><option>Stories</option></select></Field>
              <div className="field">Formato do conteúdo{FORMATOS.map((f) => <label key={f} className="row small"><input type="radio" name="fmt" checked={p.formato === f} onChange={() => setP({ ...p, formato: f })} />{f} <span className="muted">{f === "Estático" ? "Mídia única" : f === "Carrossel" ? "Múltiplos slides" : "Vídeo vertical"}</span></label>)}</div>
              <div className="field">Redes sociais{REDES_POST.map((r) => <label key={r} className="row small"><input type="checkbox" checked={p.redes.includes(r)} onChange={(e) => setP({ ...p, redes: e.target.checked ? [...p.redes, r] : p.redes.filter((x) => x !== r) })} />{r}</label>)}</div>
              <span className="small muted">Esta seleção define os canais do planejamento. Para publicar no Instagram e no Facebook, use o botão "Publicar nas redes"; as outras redes continuam manuais.</span>
            </>}
            {painel === "notas" && <>
              <span className="small muted">Alinhamentos da equipe. Não aparecem no portal do cliente.</span>
              {notas.filter((n) => n.postId && n.postId === id).map((n) => <div key={n.id} className="small" style={{ background: "#fff", borderRadius: 10, padding: 8 }}><b>{n.porNome}</b> · {fmtDateTime(n.em)}<div>{n.texto}</div></div>)}
              {!id && <span className="small">Salve o conteúdo primeiro para registrar mensagens internas.</span>}
              <textarea className="ta" value={nota} onChange={(e) => setNota(e.target.value)} placeholder="O que a equipe precisa saber?" /><button className="btn sm dark" onClick={enviarNota}>Enviar mensagem</button>
            </>}
            {painel === "replicar" && <>
              <span className="small muted">Escolha os clientes que receberão uma cópia como rascunho. Aprovações e programação não são copiadas.</span>
              {clientes.map((c) => <label key={c.id} className="row small"><input type="checkbox" disabled={c.id === p.clienteId} checked={c.id === p.clienteId || rep.includes(c.id)} onChange={(e) => setRep(e.target.checked ? [...rep, c.id] : rep.filter((x) => x !== c.id))} />{c.nome}{c.id === p.clienteId && <span className="muted"> (atual)</span>}</label>)}
              <label className="row small"><input type="checkbox" checked={repMidia} onChange={(e) => setRepMidia(e.target.checked)} />Copiar também as mídias</label>
              <button className="btn sm primary" disabled={!rep.length} onClick={replicar}>Replicar ({rep.length})</button>
            </>}
          </aside>
        )}
      </div>
      <span className="small muted">Posts escritos pelos agentes chegam aqui depois de passar pelo Revisor de compliance. <Xp>+20 XP se o cliente aprovar de primeira</Xp></span>
      {del && id && <Confirm danger text="Excluir este conteúdo?" yes="Excluir conteúdo" onNo={() => setDel(false)} onYes={async () => { await deleteDoc("posts", id); toast("Conteúdo excluído."); onClose(); }} />}
    </Modal>
    {janelaPublicar}
  </>);
}
