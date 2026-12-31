import { useState } from "react";
import { NavLink, Navigate, Route, Routes } from "react-router-dom";
import { ExternalLink, LogOut, Pencil, Plus, Send } from "lucide-react";
import { recarregar, useDocs, useRows } from "@/lib/db";
import { blobUrl, sb } from "@/lib/supabase";
import { useMetaConexoes } from "@/lib/meta";
import { useAuth } from "@/lib/auth";
import type { Envio, StatusEnvio } from "@/lib/publicar";
import type { Cliente, Doc, Post } from "@/lib/types";
import { MexerNoPost } from "@/components/MexerNoPost";
import { SpectraMark } from "@/components/Brand";
import { Facebook, Instagram } from "@/components/RedeIcone";
import { Empty, Field, Modal, errMsg, useToast } from "@/components/ui";
import { ContasMeta, NumerosMeta } from "@/pages/client/Social";

/** Acesso de demonstração (analista da Meta), em inglês. Só existe o cliente fictício: quem garante é o banco, não esta tela. */
type ClienteDemo = Cliente & { demoImagens?: string[] };
const STATUS: Record<StatusEnvio, [string, string]> = {
  em_revisao: ["In review", "violet"], aguardando_aprovacao: ["Waiting for approval", "warn"], agendado: ["Publishing within 1 minute", "violet"], enviando: ["Sending", "warn"],
  processando: ["Meta is processing", "warn"], publicado: ["Published", "ok"], erro: ["Failed", "bad"], conferir: ["Check the account", "bad"], cancelado: ["Canceled", ""],
};

export default function Demo() {
  const { me } = useAuth();
  const { items, loading } = useDocs<ClienteDemo>("clientes");
  const c = items[0];
  return (
    <div className="content" style={{ minHeight: "100vh" }}>
      <header className="topbar">
        <SpectraMark size={28} title="Spectra" /><b className="grow">Spectra Workspace · Demo</b>
        <nav className="seg" aria-label="Demo sections"><NavLink className="btn" to="/redes">1. Accounts and insights</NavLink><NavLink className="btn" to="/publicar">2. Create and publish</NavLink></nav>
        <button className="btn" onClick={() => sb.auth.signOut()}><LogOut size={16} aria-hidden="true" />Log out</button>
      </header>
      <main className="main">
        {!c ? (loading ? <div className="loading">Loading…</div> : <Empty title="This demo access has ended">Ask Spectra for a new one: contato@aceleradoraspectra.com.br</Empty>)
          : <Routes>
            <Route path="redes" element={<Redes c={c} />} />
            <Route path="publicar" element={<Publicar c={c} />} />
            <Route path="*" element={<Navigate to="/redes" replace />} />
          </Routes>}
        <p className="small muted">Signed in as {me?.email}. This account only reaches a fictional client. Spectra's real clients are not available here.</p>
      </main>
    </div>
  );
}

const Guia = ({ passos }: { passos: string[] }) => (
  <section className="card" lang="en"><p className="eb">HOW TO TEST</p><ol style={{ margin: 0, paddingLeft: 20, display: "grid", gap: 4 }}>{passos.map((p) => <li key={p}>{p}</li>)}</ol></section>
);

function Redes({ c }: { c: Doc<ClienteDemo> }) {
  const { conexoes } = useMetaConexoes(c.id);
  const minhas = conexoes.filter((m) => m.status !== "desconectada");
  return (
    <>
      <Guia passos={['Click "Conectar pelo Facebook" (Connect with Facebook) and log in with your test user.', "Choose the Page and the Instagram professional account linked to it, then confirm.",
        'The connected accounts appear below. Click "Atualizar números" (Refresh numbers) to read their insights: followers, reach, interactions, profile visits and recent posts.', "The unplug button next to each account disconnects it and deletes its access token."]} />
      <ContasMeta clienteId={c.id} nome={c.nome} demo />
      {!!minhas.length && <NumerosMeta clienteId={c.id} conexoes={minhas} />}
    </>
  );
}

function Publicar({ c }: { c: Doc<ClienteDemo> }) {
  const { items: posts, loading } = useDocs<Post>("posts");
  const { rows: envios } = useRows<Envio>("meta_envios", (q) => q.select("id,post_id,conexao_id,rede,conta,status,link,publicado_em,erro,criado_em,legenda,editado_em").order("criado_em", { ascending: false }));
  const [edita, setEdita] = useState<Doc<Post> | "novo" | null>(null);
  const [envia, setEnvia] = useState<Doc<Post> | null>(null);
  const reler = () => { recarregar("posts"); recarregar("meta_envios"); };
  return (
    <>
      <Guia passos={["Create a post or edit an existing one: pick an image and write the caption.", "Click Publish, choose the connected accounts and confirm.",
        "The post goes live in about 1 minute. The status changes to Published and a link opens it on Instagram or Facebook.", "On a published Facebook post, use Edit caption or Delete to change or remove it from the Page.", "For the agency's team, posts also go through an internal review and approval before this step. The demo skips it so you can test alone."]} />
      <div className="row"><h1 className="h2 grow">Posts of {c.nome}</h1><button className="btn primary" onClick={() => setEdita("novo")}><Plus size={16} aria-hidden="true" />New post</button></div>
      {!posts.length && !loading && <Empty title="No posts yet">Create the first one to test publishing.</Empty>}
      <div className="grid g3">{posts.map((p) => {
        const meus = envios.filter((e) => e.post_id === p.id && e.status !== "cancelado"), travado = meus.some((e) => e.status !== "erro");
        return (
          <article key={p.id} className="card" aria-label={p.titulo}>
            <img src={blobUrl(p.etapas.midia.itens[0]?.id)} alt="" style={{ width: "100%", aspectRatio: "1", objectFit: "cover", borderRadius: 12 }} />
            <b>{p.titulo}</b><p className="small" style={{ margin: 0, whiteSpace: "pre-wrap" }}>{p.etapas.legenda.texto}</p>
            {meus.map((e) => <div key={e.id} className="col small" style={{ gap: 4 }}><div className="row">{e.rede === "facebook" ? <Facebook size={14} /> : <Instagram size={14} />}<span className="grow">{e.conta}</span><span className={`pill ${STATUS[e.status][1]}`}>{STATUS[e.status][0]}</span></div>
              {e.link && <a href={e.link} target="_blank" rel="noreferrer"><ExternalLink size={13} aria-hidden="true" /> Open the post</a>}{e.erro && <span style={{ color: "var(--danger)" }}>{e.erro}</span>}<MexerNoPost envio={e} lingua="en" /></div>)}
            <div className="row" style={{ marginTop: "auto" }}><button className="btn sm" disabled={travado} onClick={() => setEdita(p)}><Pencil size={14} aria-hidden="true" />Edit</button><button className="btn sm primary" onClick={() => setEnvia(p)}><Send size={14} aria-hidden="true" />Publish</button></div>
          </article>);
      })}</div>
      {edita && <Editar c={c} post={edita === "novo" ? null : edita} onFim={() => { setEdita(null); reler(); }} />}
      {envia && <Enviar c={c} post={envia} envios={envios.filter((e) => e.post_id === envia.id)} onFim={() => { setEnvia(null); reler(); }} />}
    </>
  );
}

function Editar({ c, post, onFim }: { c: Doc<ClienteDemo>; post: Doc<Post> | null; onFim: () => void }) {
  const toast = useToast();
  const imagens = c.demoImagens ?? [];
  const [titulo, setTitulo] = useState(post?.titulo ?? ""), [legenda, setLegenda] = useState(post?.etapas.legenda.texto ?? "");
  const [imagem, setImagem] = useState(post?.etapas.midia.itens[0]?.id ?? imagens[0]), [busy, setBusy] = useState(false);
  const salvar = async () => {
    setBusy(true);
    const { error } = await sb.rpc("demo_salvar_post", { p_id: post?.id ?? null, p_titulo: titulo, p_legenda: legenda, p_imagem: imagem });
    setBusy(false);
    if (error) toast(errMsg(error)); else { toast("Post saved."); onFim(); }
  };
  return (
    <Modal title={post ? "Edit post" : "New post"} onClose={onFim} footer={<><button className="btn" onClick={onFim}>Cancel</button><button className="btn primary" disabled={busy || !titulo.trim() || !legenda.trim()} onClick={salvar}>{busy ? "Saving…" : "Save"}</button></>}>
      <Field label="Title (internal)"><input className="in" maxLength={120} value={titulo} onChange={(e) => setTitulo(e.target.value)} /></Field>
      <Field label="Caption"><textarea className="in" rows={5} maxLength={2200} value={legenda} onChange={(e) => setLegenda(e.target.value)} /></Field>
      <fieldset style={{ border: 0, padding: 0, margin: 0 }}><legend className="small" style={{ fontWeight: 600, marginBottom: 6 }}>Image</legend>
        <div className="grid g3">{imagens.map((i, n) => <label key={i} style={{ cursor: "pointer" }}><input type="radio" name="imagem" checked={imagem === i} onChange={() => setImagem(i)} aria-label={`Image ${n + 1}`} />
          <img src={blobUrl(i)} alt="" style={{ width: "100%", borderRadius: 12, outline: imagem === i ? "3px solid var(--violet)" : "none" }} /></label>)}</div></fieldset>
    </Modal>
  );
}

function Enviar({ c, post, envios, onFim }: { c: Doc<ClienteDemo>; post: Doc<Post>; envios: Envio[]; onFim: () => void }) {
  const toast = useToast();
  const { conexoes, carregando } = useMetaConexoes(c.id);
  const livres = conexoes.filter((m) => m.status === "ativa" && !envios.some((e) => e.conexao_id === m.id && !["cancelado", "erro"].includes(e.status)));
  const [fora, setFora] = useState<string[]>([]), [busy, setBusy] = useState(false);
  const sel = livres.filter((m) => !fora.includes(m.id));
  const publicar = async () => {
    setBusy(true);
    const { error } = await sb.rpc("demo_publicar", { p_post: post.id, p_conexoes: sel.map((m) => m.id) });
    setBusy(false);
    if (error) toast(errMsg(error)); else { toast("Sent. It goes live in about 1 minute."); onFim(); }
  };
  return (
    <Modal title="Publish now" sub={post.titulo} onClose={onFim} footer={<><button className="btn" onClick={onFim}>Cancel</button><button className="btn primary" disabled={busy || !sel.length} onClick={publicar}><Send size={16} aria-hidden="true" />{busy ? "Sending…" : "Publish"}</button></>}>
      {carregando ? <span className="small muted">Loading…</span> : !livres.length ? <p>{conexoes.some((m) => m.status === "ativa") ? "This post was already sent to every connected account. Create a new post." : <>No connected accounts. <NavLink to="/redes">Connect one first</NavLink>.</>}</p>
        : livres.map((m) => <label key={m.id} className="row"><input type="checkbox" checked={!fora.includes(m.id)} onChange={() => setFora((f) => f.includes(m.id) ? f.filter((x) => x !== m.id) : [...f, m.id])} />{m.rede === "facebook" ? <Facebook size={16} /> : <Instagram size={16} />}{m.usuario ? `@${m.usuario}` : m.nome}</label>)}
    </Modal>
  );
}
