import { useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { ExternalLink, FolderPlus, Trash2, Upload, X } from "lucide-react";
import { deleteDoc, getDoc, patchDoc, saveDoc, uploadFile, useDocs } from "@/lib/db";
import { blobUrl, sb } from "@/lib/supabase";
import { useClientes } from "@/lib/hooks";
import { LIMITES, passaDoLimite } from "@/lib/anexos";
import { apagarVideo, espacoVideos, GRATIS_GB, videoUrl } from "@/lib/videos";
import { fmtDateTime, fmtSize } from "@/lib/format";
import type { Arquivo, Doc, MidiaItem } from "@/lib/types";
import { Avatar, Confirm, Empty, Field, Modal, Seg, errMsg, useToast } from "@/components/ui";

const PADRAO = ["A usar", "Novos arquivos", "Usados", "Marca", "Contratos", "Onboarding"];
interface Captacao { clienteId: string; nome: string; brutos: MidiaItem[]; editados: MidiaItem[]; status?: "Organizando" | "Com o editor" | "Em revisão"; em: string }

export default function Files() {
  const toast = useToast();
  const [sp, setSp] = useSearchParams();
  const { ativos: clientes } = useClientes();
  const cid = sp.get("cliente") ?? "";
  const cliente = clientes.find((c) => c.id === cid);
  const { items: arquivos } = useDocs<Arquivo>("arquivos", [["clienteId", cid]], !!cid);
  const { items: caps } = useDocs<Captacao>("captacoes", [["clienteId", cid]], !!cid);
  const { items: cfg } = useDocs<{ pastas?: string[]; clienteId?: string }>("config");
  const extras = cfg.find((c) => c.id === `pastas-${cid}`)?.pastas ?? [];
  const pastas = [...PADRAO, ...extras];
  const [aba, setAba] = useState<"captacoes" | "final">("final");
  const [pasta, setPasta] = useState("");
  const [q, setQ] = useState("");
  const [sel, setSel] = useState<string[]>([]);
  const [novaPasta, setNovaPasta] = useState<null | "final" | "captacao">(null);
  const [nome, setNome] = useState("");
  const [ren, setRen] = useState<Doc<Arquivo> | null>(null);
  const [del, setDel] = useState<string[] | null>(null);
  const [delPasta, setDelPasta] = useState<string | null>(null);
  const [delCap, setDelCap] = useState<Doc<Captacao> | null>(null);
  const list = useMemo(() => arquivos.filter((a) => !pasta || a.pasta === pasta).filter((a) => !q || a.nome.toLowerCase().includes(q.toLowerCase()))
    .sort((a, b) => (b.em ?? "").localeCompare(a.em ?? "")), [arquivos, pasta, q]);

  const nVideos = arquivos.filter((a) => a.videoId).length;
  const [espaco, setEspaco] = useState<{ bytes: number; videos: number } | null>(null);
  useEffect(() => { espacoVideos().then(setEspaco).catch(() => setEspaco(null)); }, [nVideos]);

  const enviar = async (files: FileList | null, destino = "Novos arquivos") => {
    if (!files || !cid) return;
    try {
      for (const f of Array.from(files)) {
        const motivo = passaDoLimite(f); if (motivo) { toast(motivo); continue; }
        const u = await uploadFile(f);
        await saveDoc<Arquivo>("arquivos", { clienteId: cid, nome: u.nome, tipo: u.tipo, tamanho: u.tamanho, pasta: destino, assetId: u.id, em: new Date().toISOString() });
      }
      toast("Arquivos enviados.");
    } catch (e) { toast(errMsg(e)); }
  };
  const excluir = async (ids: string[]) => {
    try {
      for (const id of ids) { const a = arquivos.find((x) => x.id === id); if (a?.assetId) await sb.storage.from("midias").remove([a.assetId]); if (a?.videoId) await apagarVideo(a.videoId); await deleteDoc("arquivos", id); }
      toast(`${ids.length} arquivo(s) excluído(s).`); setSel([]); setDel(null);
    } catch (e) { toast(errMsg(e)); }
  };
  const criarPasta = async () => {
    if (!nome.trim()) return;
    if (novaPasta === "final" && pastas.some((p) => p.toLowerCase() === nome.trim().toLowerCase())) { toast("Já existe uma pasta com esse nome."); return; }
    try {
      if (novaPasta === "final") {
        const atual = await getDoc<{ pastas?: string[] }>("config", `pastas-${cid}`);
        await saveDoc("config", { clienteId: cid, pastas: [...(atual?.pastas ?? []), nome.trim()] }, `pastas-${cid}`);
      } else await saveDoc<Captacao>("captacoes", { clienteId: cid, nome: nome.trim(), brutos: [], editados: [], status: "Organizando", em: new Date().toISOString() });
      setNome(""); setNovaPasta(null); toast("Pasta criada.");
    } catch (e) { toast(errMsg(e)); }
  };
  /** Só pastas criadas pela equipe saem; as padrão ficam. Os arquivos da pasta vão para "Novos arquivos" (nada é apagado). */
  const excluirPasta = async (nomePasta: string) => {
    if (PADRAO.includes(nomePasta) || !extras.includes(nomePasta)) { setDelPasta(null); return; }
    try {
      const dentro = arquivos.filter((a) => a.pasta === nomePasta);
      for (const a of dentro) await patchDoc<Arquivo>("arquivos", a.id, { pasta: "Novos arquivos" });
      const atual = await getDoc<{ pastas?: string[] }>("config", `pastas-${cid}`);
      await saveDoc("config", { clienteId: cid, pastas: (atual?.pastas ?? []).filter((x) => x !== nomePasta) }, `pastas-${cid}`);
      if (pasta === nomePasta) setPasta("");
      toast(dentro.length ? `Pasta excluída. ${dentro.length} arquivo(s) foram para "Novos arquivos".` : "Pasta excluída.");
    } catch (e) { toast(errMsg(e)); } finally { setDelPasta(null); }
  };
  const excluirCaptacao = async (c: Doc<Captacao>) => {
    try {
      if (c.brutos.length || c.editados.length) { toast("Essa pasta de captação tem material; ela não pode ser excluída."); return; }
      await deleteDoc("captacoes", c.id); toast("Pasta de captação excluída.");
    } catch (e) { toast(errMsg(e)); } finally { setDelCap(null); }
  };
  const capUpload = async (c: Doc<Captacao>, files: FileList | null, campo: "brutos" | "editados") => {
    if (!files) return;
    try {
      const novos: MidiaItem[] = [];
      for (const f of Array.from(files)) { const motivo = passaDoLimite(f); if (motivo) { toast(motivo); continue; } const u = await uploadFile(f); novos.push({ id: u.id, nome: u.nome, tipo: u.tipo }); }
      await patchDoc<Captacao>("captacoes", c.id, { [campo]: [...c[campo], ...novos] } as Partial<Captacao>);
      if (novos.length) toast("Material adicionado.");
    } catch (e) { toast(errMsg(e)); }
  };
  const status = async (c: Doc<Captacao>, s: Captacao["status"]) => {
    await patchDoc<Captacao>("captacoes", c.id, { status: s });
    if (s === "Com o editor" && c.brutos.length) toast("Captação entregue ao editor.");
  };

  return (
    <main className="main">
      <section className="page-head"><div className="grow"><p className="eb">CENTRAL DE ARQUIVOS</p><h1 className="h1">Arquivos.</h1><p className="muted" style={{ margin: 0 }}>Encontre e organize fotos, vídeos e documentos de cada cliente. Os agentes leem daqui.</p></div>
        {cid && <div className="card row nowrap" style={{ padding: "12px 16px" }}><span className="small"><b>{arquivos.filter((a) => a.pasta === "Novos arquivos").length}</b> esperando pasta</span></div>}</section>

      <section className="card" style={{ gap: 10 }}>
        <span className="eb">ESCOLHA O CLIENTE</span>
        <div className="row" role="radiogroup" aria-label="Cliente">
          {clientes.map((c) => <button key={c.id} role="radio" aria-checked={c.id === cid} onClick={() => { setSp({ cliente: c.id }); setSel([]); setPasta(""); }} className="row nowrap"
            style={{ minHeight: 44, borderRadius: 999, padding: "4px 14px 4px 4px", cursor: "pointer", fontWeight: 600, background: c.id === cid ? "var(--ink)" : "#fff", color: c.id === cid ? "#fff" : "var(--text)", border: `1px solid ${c.id === cid ? "var(--ink)" : "var(--line)"}` }}>
            <Avatar name={c.nome} color={c.cor} photo={c.fotoId} size={32} />{c.nome}</button>)}
        </div>
      </section>

      {!cid ? <Empty title="Escolha um cliente para começar">Cada cliente mantém seus próprios arquivos e pastas.</Empty> : <>
        <Seg label="Seção" value={aba} onChange={setAba} options={[{ k: "captacoes", n: "Captações" }, { k: "final", n: "Material finalizado" }]} />
        {aba === "final" ? (
          <section className="card">
            <div className="row"><div className="grow"><p className="eb">MATÉRIA-PRIMA PARA BOAS HISTÓRIAS</p><h2 className="h2">Arquivos de {cliente?.nome}.</h2></div>
              {cliente?.drive && <a className="btn" href={cliente.drive} target="_blank" rel="noreferrer"><ExternalLink size={16} />Pasta no Drive</a>}
              <button className="btn" onClick={() => setNovaPasta("final")}><FolderPlus size={16} />Nova pasta</button>
              <label className="btn primary" style={{ cursor: "pointer" }}><Upload size={16} />Enviar arquivos<input type="file" hidden multiple onChange={(e) => enviar(e.target.files, pasta || "Novos arquivos")} /></label></div>
            <div className="grid g7">
              <button onClick={() => setPasta("")} className="col" style={{ alignItems: "flex-start", gap: 2, borderRadius: 14, padding: 12, cursor: "pointer", background: !pasta ? "var(--ink)" : "var(--soft)", color: !pasta ? "#fff" : "var(--text)", border: "1px solid var(--line)" }}><b className="small">Todos</b><span className="small">{arquivos.length} arquivo(s)</span></button>
              {pastas.map((p) => { const n = arquivos.filter((a) => a.pasta === p).length; const criada = !PADRAO.includes(p); return (
                <div key={p} style={{ position: "relative", display: "flex" }}>
                  <button onClick={() => setPasta(p)} className="col" style={{ flex: 1, alignItems: "flex-start", gap: 2, borderRadius: 14, padding: 12, paddingRight: criada ? 40 : 12, cursor: "pointer", background: pasta === p ? "var(--ink)" : p === "Novos arquivos" && n ? "#fff8e8" : "var(--soft)", color: pasta === p ? "#fff" : "var(--text)", border: "1px solid var(--line)" }}><b className="small">{p}</b><span className="small">{n} arquivo(s)</span></button>
                  {criada && <button className="btn sm icon" aria-label={`Excluir a pasta ${p}`} title="Excluir pasta" onClick={() => setDelPasta(p)} style={{ position: "absolute", top: 8, right: 8 }}><Trash2 size={14} /></button>}
                </div>); })}
            </div>
            <div className="row"><input className="in" style={{ flex: "1 1 240px", width: "auto" }} aria-label="Buscar arquivos" placeholder="Buscar arquivo…" value={q} onChange={(e) => setQ(e.target.value)} />
              <label className="row small"><input type="checkbox" checked={!!list.length && list.every((a) => sel.includes(a.id))} onChange={(e) => setSel(e.target.checked ? list.map((a) => a.id) : [])} />Selecionar itens exibidos</label></div>
            {sel.length > 0 && <div className="bulkbar"><span className="grow">{sel.length} itens selecionados</span><button className="btn ghost" style={{ color: "#ffc9c3", borderColor: "#4a4460" }} onClick={() => setDel(sel)}>Excluir selecionados</button><button className="btn ghost" style={{ color: "#fff", borderColor: "#4a4460" }} onClick={() => setSel([])}>Limpar seleção</button></div>}
            {list.length ? <div className="tbl-wrap"><table className="tbl" style={{ minWidth: 860 }}>
              <thead><tr><th scope="col" style={{ width: "4%" }}><br /></th><th scope="col" style={{ width: "38%" }}>Arquivo</th><th scope="col" style={{ width: "15%" }}>Tamanho · data</th><th scope="col" style={{ width: "17%" }}>Pasta</th><th scope="col" style={{ width: "10%" }}>Portal</th><th scope="col" style={{ width: "16%" }}>Ações</th></tr></thead>
              <tbody>{list.map((a) => (
                <tr key={a.id}>
                  <td><input type="checkbox" aria-label={`Selecionar ${a.nome}`} checked={sel.includes(a.id)} onChange={(e) => setSel(e.target.checked ? [...sel, a.id] : sel.filter((x) => x !== a.id))} /></td>
                  <th scope="row" style={{ textAlign: "left" }}><div className="row nowrap">{/image/.test(a.tipo ?? "") && a.assetId ? <img src={blobUrl(a.assetId)} alt="" style={{ width: 34, height: 34, objectFit: "cover", borderRadius: 8 }} /> : <span className="pill violet">{a.nome.split(".").pop()?.toUpperCase()}</span>}
                    <a href={a.assetId ? blobUrl(a.assetId) : a.url} target="_blank" rel="noreferrer" style={{ color: "var(--text)" }}>{a.nome}</a>{a.postId && <Link className="pill violet" to={`/clientes/${cid}/conteudo?post=${a.postId}`} title="Abrir o post que usa este material">Material de post</Link>}</div></th>
                  <td className="small muted">{fmtSize(a.tamanho)} · {fmtDateTime(a.em)}</td>
                  <td><select className="sel" style={{ minHeight: 34 }} aria-label={`Mover ${a.nome} para outra pasta`} value={a.pasta} onChange={(e) => patchDoc<Arquivo>("arquivos", a.id, { pasta: e.target.value })}>{pastas.map((p) => <option key={p}>{p}</option>)}</select></td>
                  <td><label className="row small"><input type="checkbox" checked={!!a.portal} onChange={(e) => patchDoc<Arquivo>("arquivos", a.id, { portal: e.target.checked })} />Liberado</label></td>
                  <td><div className="row nowrap" style={{ gap: 4 }}><button className="btn sm" onClick={() => { setRen(a); setNome(a.nome); }}>Renomear</button>{a.assetId && <a className="btn sm" href={blobUrl(a.assetId)} download={a.nome}>Baixar</a>}{a.videoId && <a className="btn sm" href={`${videoUrl(a.videoId)}?baixar`}>Baixar</a>}<button className="btn sm icon danger" aria-label={`Excluir ${a.nome}`} onClick={() => setDel([a.id])}><X size={14} /></button></div></td>
                </tr>))}</tbody></table></div> : <Empty title="Nenhum arquivo aqui ainda." />}
            {espaco && <span className="small" style={{ color: espaco.bytes > GRATIS_GB * 1e9 ? "var(--danger)" : "var(--muted)" }}>Vídeos brutos de todos os clientes: {espaco.videos ? fmtSize(espaco.bytes) : "0 MB"} de {GRATIS_GB} GB grátis.{espaco.bytes > GRATIS_GB * 1e9 ? " O que passa disso é cobrado pela Cloudflare. Apague os vídeos já editados para voltar ao grátis." : ""}</span>}
            <span className="small muted">Destino do envio: {pasta || "Novos arquivos"}. {LIMITES} Arquivos usados em conteúdos visíveis também ficam disponíveis naquele post.</span>
          </section>
        ) : (
          <section className="card">
            <div className="row"><div className="grow"><p className="eb">CAPTAÇÕES DA MARCA</p><h2 className="h2">Pastas de captação</h2><span className="small muted">Organize o material bruto e envie os editados para revisão.</span></div>
              <button className="btn primary" onClick={() => setNovaPasta("captacao")}><FolderPlus size={16} />Nova pasta</button></div>
            {caps.map((c) => (
              <div key={c.id} className="card soft" style={{ padding: 14 }}>
                <div className="row"><b className="grow">{c.nome}</b><span className="small muted">{fmtDateTime(c.em)}</span>
                  <select className="sel" style={{ width: 170, minHeight: 34 }} aria-label="Situação da captação" value={c.status ?? "Organizando"} onChange={(e) => status(c, e.target.value as Captacao["status"])}><option>Organizando</option><option>Com o editor</option><option>Em revisão</option></select>
                  <button className="btn sm icon" aria-label={`Excluir a pasta de captação ${c.nome}`} disabled={!!(c.brutos.length || c.editados.length)} title={c.brutos.length || c.editados.length ? "Só dá para excluir pasta de captação vazia" : "Excluir pasta"} onClick={() => setDelCap(c)}><Trash2 size={14} /></button></div>
                <div className="grid g2">
                  {(["brutos", "editados"] as const).map((campo) => (
                    <div key={campo} className="col" style={{ background: "#fff", borderRadius: 12, padding: 10 }}>
                      <div className="row"><b className="grow small">{campo === "brutos" ? "Brutos" : "Editados"} · {c[campo].length}</b><label className="btn sm" style={{ cursor: "pointer" }}><Upload size={14} />Enviar<input type="file" hidden multiple onChange={(e) => capUpload(c, e.target.files, campo)} /></label></div>
                      {c[campo].map((m) => <a key={m.id} className="small" href={blobUrl(m.id)} target="_blank" rel="noreferrer">{m.nome}</a>)}
                    </div>))}
                </div>
              </div>))}
            {!caps.length && <Empty title="Nenhuma captação organizada ainda">Crie uma pasta para separar os brutos e editados.</Empty>}
          </section>
        )}
      </>}

      {novaPasta && <Modal eyebrow="CENTRAL DE ARQUIVOS" title={novaPasta === "captacao" ? "Nova pasta de captação." : "Nova pasta."} onClose={() => setNovaPasta(null)} footer={<><span className="grow" /><button className="btn" onClick={() => setNovaPasta(null)}>Cancelar</button><button className="btn dark" onClick={criarPasta}>Salvar</button></>}>
        <Field label="Nome da pasta"><input className="in" value={nome} onChange={(e) => setNome(e.target.value)} /></Field></Modal>}
      {ren && <Modal title="Renomear arquivo" onClose={() => setRen(null)} footer={<><span className="grow" /><button className="btn" onClick={() => setRen(null)}>Cancelar</button><button className="btn dark" onClick={async () => { await patchDoc<Arquivo>("arquivos", ren.id, { nome }); setRen(null); toast("Arquivo renomeado."); }}>Salvar</button></>}>
        <Field label="Nome"><input className="in" value={nome} onChange={(e) => setNome(e.target.value)} /></Field></Modal>}
      {delPasta && <Confirm danger text={`Excluir a pasta "${delPasta}"?${((n) => n === 1 ? ' O arquivo dela vai para "Novos arquivos" (não é apagado).' : n ? ` Os ${n} arquivos dela vão para "Novos arquivos" (não são apagados).` : "")(arquivos.filter((a) => a.pasta === delPasta).length)}`} yes="Excluir pasta" onNo={() => setDelPasta(null)} onYes={() => excluirPasta(delPasta)} />}
      {delCap && <Confirm danger text={`Excluir a pasta de captação "${delCap.nome}"?`} yes="Excluir pasta" onNo={() => setDelCap(null)} onYes={() => excluirCaptacao(delCap)} />}
      {del && <Confirm danger text={`Excluir ${del.length} arquivo(s)? Não dá para desfazer.`} yes="Excluir" onNo={() => setDel(null)} onYes={() => excluir(del)} />}
    </main>
  );
}
