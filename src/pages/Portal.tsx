import { useCallback, useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import { sb, blobUrl } from "@/lib/supabase";
import { addMonths, fmtDateTime, fmtDay, MESES, thisMonth } from "@/lib/format";
import { ETAPAS_POST, type Aprov, type EtapaKey, type Post } from "@/lib/types";
import { Avatar, Empty, Modal, Seg, errMsg, useToast } from "@/components/ui";
import { SpectraMark, SpectraName } from "@/components/Brand";

interface PPost { id: string; titulo: string; data?: string; hora?: string; mes?: string; formato: string; canal: string; status: Aprov; versao: string; etapas: Post["etapas"] | null; conversa: { texto: string; lado: string; em: string }[] }
interface Dados { cliente: { id: string; nome: string; segmento?: string; handle?: string; fotoId?: string; cor?: string }; posts: PPost[];
  ideias: { id: string; tipo: string; titulo: string; texto?: string; url?: string; arquivos?: { id: string; nome: string; tipo?: string }[]; em?: string }[];
  arquivos: { id: string; nome: string; assetId?: string; url?: string; tipo?: string; em?: string; pasta?: string }[] }
const ROTULO: Record<Aprov, string> = { Rascunho: "Em preparo", "Em aprovação": "Esperando sua aprovação", Ajuste: "A equipe está ajustando", Aprovado: "Aprovado" };
const PARTES: [EtapaKey, string][] = [["midia", "A arte ou o vídeo"], ["legenda", "A legenda"], ["roteiro", "O roteiro"], ["tema", "A ideia do post"]];
const COR: Record<Aprov, string> = { Rascunho: "#8a8597", "Em aprovação": "#c98a12", Ajuste: "#b4382f", Aprovado: "#2f7d5b" };

export default function Portal() {
  const { token = "" } = useParams();
  const toast = useToast();
  const [d, setD] = useState<Dados | null | undefined>(undefined);
  const [tab, setTab] = useState<"cal" | "ideias" | "rel" | "arq">("cal");
  const [mes, setMes] = useState(thisMonth());
  const [canal, setCanal] = useState<"Feed" | "Stories">("Feed");
  const [aberto, setAberto] = useState<PPost | null>(null);
  const [nota, setNota] = useState("");
  const [mudar, setMudar] = useState<EtapaKey[]>([]);
  const [pedindo, setPedindo] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const abrir = (p: PPost | null) => { setAberto(p); setNota(""); setMudar([]); setPedindo(false); };
  const load = useCallback(async () => {
    const { data, error } = await sb.rpc("portal_dados", { p_token: token });
    setD(error ? null : (data as Dados | null));
  }, [token]);
  // A equipe também pode aprovar: ao voltar para esta página, mostra a situação atual.
  useEffect(() => { load(); window.addEventListener("focus", load); return () => window.removeEventListener("focus", load); }, [load]);
  if (d === undefined) return <div className="loading">Abrindo seu universo… Um instante para reunir as novidades da sua marca.</div>;
  if (!d) return <div className="loading">Este link não está mais ativo. Fale com a equipe da Spectra.</div>;
  const posts = d.posts.filter((p) => (p.mes ?? p.data?.slice(0, 7)) === mes && p.canal === canal).sort((a, b) => `${a.data}${a.hora}`.localeCompare(`${b.data}${b.hora}`));
  const pendentes = d.posts.filter((p) => p.status === "Em aprovação").length;
  const [y, m] = mes.split("-").map(Number);
  const responder = async (acao: "aprovar" | "ajuste" | "comentar") => {
    if (!aberto) return;
    if (acao === "ajuste" && !mudar.length) { toast("Marque o que precisa mudar."); return; }
    if (acao !== "aprovar" && !nota.trim()) { toast(acao === "ajuste" ? "Conte o que precisa mudar." : "Escreva seu comentário."); return; }
    setEnviando(true);
    const { error } = await sb.rpc("portal_responder", { p_token: token, p_post_id: aberto.id, p_acao: acao, p_nota: nota, p_versao: aberto.versao, p_etapas: acao === "ajuste" ? mudar : null });
    setEnviando(false);
    if (error) { toast(errMsg(error)); if (/já está aprovado|mudou enquanto/.test(error.message)) { abrir(null); load(); } return; }
    toast(acao === "aprovar" ? "Aprovado. Obrigado!" : acao === "ajuste" ? "Pedido de ajuste enviado à equipe." : "Comentário enviado.");
    abrir(null); load();
  };

  return (
    <div style={{ minHeight: "100vh", background: "var(--paper)" }}>
      <header className="row" style={{ background: "var(--ink)", color: "#fff", padding: "16px 28px" }}>
        <SpectraMark size={30} title="Spectra" />
        <div className="col" style={{ gap: 6 }}><SpectraName size={15} /><div className="small" style={{ letterSpacing: ".2em", color: "#a9a3bd" }}>PORTAL DO CLIENTE</div></div>
        <span className="grow" /><span className="small" style={{ color: "#d9d4e8" }}>Seu espaço, sua marca.</span>
      </header>
      <main className="main" style={{ margin: "0 auto" }}>
        <section className="row" style={{ background: `linear-gradient(120deg, ${d.cliente.cor ?? "#6a45c9"}, #15131d 75%)`, color: "#fff", borderRadius: 24, padding: 24 }}>
          <Avatar name={d.cliente.nome} color="#fff" photo={d.cliente.fotoId} size={72} square />
          <div className="grow"><p className="eb" style={{ color: "#d9d4e8" }}>VAMOS CRIAR BOAS HISTÓRIAS</p><h1 style={{ fontSize: 34 }}>{d.cliente.nome}.</h1><span className="small" style={{ color: "#d9d4e8" }}>{[d.cliente.segmento, d.cliente.handle].filter(Boolean).join(" · ")}</span></div>
          <div className="col" style={{ background: "rgba(255,255,255,.1)", borderRadius: 16, padding: 14, minWidth: 240 }}><span className="small" style={{ color: "#d9d4e8" }}>Esperando sua aprovação</span><b style={{ fontSize: 28 }}>{pendentes}</b><span className="small">Selo "Parceiro ágil" ao aprovar em até 2 dias</span></div>
        </section>
        <nav className="tabs" role="tablist">{([["cal", "Calendário de conteúdo"], ["ideias", "Ideias & referências"], ["rel", "Relatórios"], ["arq", "Arquivos da marca"]] as const).map(([k, n]) => <button key={k} role="tab" aria-selected={tab === k} className={`tab ${tab === k ? "active" : ""}`} onClick={() => setTab(k)}>{n}</button>)}</nav>

        {tab === "cal" && <section className="card">
          <div className="row"><div className="grow"><p className="eb">DA IDEIA À CONEXÃO</p><h2 className="h2">O próximo capítulo da sua marca.</h2><span className="small muted">Veja o planejamento e abra cada conteúdo para acompanhar os detalhes.</span></div>
            <button className="btn icon" aria-label="Mês anterior" onClick={() => setMes(addMonths(mes, -1))}>‹</button>
            <select className="sel" style={{ width: 150 }} aria-label="Mês" value={m} onChange={(e) => setMes(`${y}-${String(e.target.value).padStart(2, "0")}`)}>{MESES.map((n, i) => <option key={n} value={i + 1}>{n[0].toUpperCase() + n.slice(1)}</option>)}</select>
            <select className="sel" style={{ width: 110 }} aria-label="Ano" value={y} onChange={(e) => setMes(`${e.target.value}-${String(m).padStart(2, "0")}`)}>{Array.from({ length: 10 }, (_, i) => 2024 + i).map((a) => <option key={a}>{a}</option>)}</select>
            <button className="btn icon" aria-label="Próximo mês" onClick={() => setMes(addMonths(mes, 1))}>›</button>
            <Seg label="Canal" value={canal} onChange={setCanal} options={[{ k: "Feed", n: "Feed" }, { k: "Stories", n: "Stories" }]} /></div>
          {posts.length ? <div className="grid g3">{posts.map((p) => {
            const capa = p.etapas?.midia?.capaId ?? p.etapas?.midia?.itens?.[0]?.id;
            return <button key={p.id} onClick={() => abrir(p)} className="col" style={{ border: "1px solid var(--line)", borderRadius: 16, overflow: "hidden", padding: 0, gap: 0, background: "#fff", cursor: "pointer", textAlign: "left" }}>
              <div style={{ aspectRatio: "4/5", background: capa ? `center/cover url(${blobUrl(capa)})` : "linear-gradient(135deg,#ede6fb,#f7f5f1)" }} />
              <div className="col" style={{ padding: 12, gap: 4 }}><span className="small muted">{fmtDay(p.data)} · {p.hora} · {p.formato}</span><b>{p.titulo}</b><span className="small" style={{ color: COR[p.status], fontWeight: 600 }}>{ROTULO[p.status]}</span></div></button>;
          })}</div> : <Empty title="Novas histórias estão a caminho.">Os conteúdos liberados pela equipe aparecerão aqui. Você também pode consultar outro mês.</Empty>}
        </section>}
        {tab === "ideias" && <section className="card"><p className="eb">REFERÊNCIAS QUE INSPIRAM</p><h2 className="h2">Um mural de possibilidades.</h2><span className="small muted">Ideias e referências que a equipe compartilhou para sua marca.</span>
          {d.ideias.length ? <div className="grid g3">{d.ideias.map((i) => <div key={i.id} className="card soft"><span className="pill violet">{i.tipo}</span><b>{i.titulo}</b>{i.texto && <span className="small">{i.texto}</span>}{i.url && <a className="small" href={i.url} target="_blank" rel="noreferrer">Abrir link</a>}</div>)}</div>
            : <Empty title="Espaço para a próxima boa ideia.">Referências liberadas para sua marca aparecerão aqui.</Empty>}</section>}
        {tab === "rel" && <section className="card"><p className="eb">DESEMPENHO NAS REDES</p><h2 className="h2">Relatórios de métricas</h2><span className="small muted">Veja os resultados compartilhados pela Spectra.</span><Empty title="Nenhum relatório disponível." /></section>}
        {tab === "arq" && <section className="card"><p className="eb">MATERIAIS REUNIDOS</p><h2 className="h2">Os arquivos da sua marca.</h2><span className="small muted">Materiais que a equipe liberou para você visualizar e baixar.</span>
          {d.arquivos.length ? d.arquivos.map((a) => <a key={a.id} href={a.assetId ? blobUrl(a.assetId) : a.url} target="_blank" rel="noreferrer" className="list-row" style={{ textDecoration: "none", color: "var(--text)" }}><span className="pill violet">{a.nome.split(".").pop()?.toUpperCase()}</span><span className="grow">{a.nome}</span><span className="small muted">{fmtDateTime(a.em)}</span></a>)
            : <Empty title="Os materiais certos, no mesmo lugar.">Os arquivos liberados para você aparecerão aqui.</Empty>}</section>}
        <footer className="row small muted" style={{ justifyContent: "space-between" }}><span>Stay inspired, never stop creating.</span><span style={{ letterSpacing: ".16em" }}>SPECTRA — ACELERADORA DE RESULTADOS</span></footer>
      </main>

      {aberto && <Modal size="mid" eyebrow={`${fmtDay(aberto.data)} · ${aberto.hora} · ${aberto.formato}`} title={aberto.titulo} onClose={() => abrir(null)}
        footer={aberto.status === "Aprovado" ? <span className="pill ok">Aprovado</span> : <div className="col grow">
          {pedindo && <div className="col" style={{ gap: 8 }}><b className="small">O que precisa mudar?</b><div className="row" style={{ gap: 6 }}>{PARTES.map(([k, n]) => <button key={k} type="button" className={`chip ${mudar.includes(k) ? "on" : ""}`} aria-pressed={mudar.includes(k)} onClick={() => setMudar(mudar.includes(k) ? mudar.filter((x) => x !== k) : [...mudar, k])}>{n}</button>)}</div></div>}
          <textarea className="ta" style={{ minHeight: 60 }} aria-label="Comentário" value={nota} onChange={(e) => setNota(e.target.value)} placeholder={pedindo ? "Conte o que você gostaria de mudar" : "Comentário (opcional para aprovar)"} />
          <div className="row"><button className="btn" disabled={enviando} onClick={() => responder("comentar")}>Só comentar</button><span className="grow" />
            {aberto.status === "Em aprovação" && (pedindo ? <><button className="btn" onClick={() => setPedindo(false)}>Voltar</button><button className="btn primary" disabled={enviando} onClick={() => responder("ajuste")}>Enviar pedido de ajuste</button></>
              : <><button className="btn" disabled={enviando} onClick={() => setPedindo(true)}>Pedir ajuste</button><button className="btn ok" disabled={enviando} onClick={() => responder("aprovar")}>Aprovar</button></>)}</div></div>}>
        {!aberto.etapas && <p className="muted" style={{ margin: 0 }}>A equipe está ajustando este conteúdo. A nova versão aparece aqui para você aprovar.</p>}
        {ETAPAS_POST.filter((e) => e.k !== "midia").map((e) => { const t = (aberto.etapas?.[e.k] as { texto?: string } | undefined)?.texto; return t ? <div key={e.k}><b>{e.n}</b><div className="md small">{t}</div></div> : null; })}
        {!!aberto.etapas?.midia?.itens?.length && <div className="row">{aberto.etapas.midia.capa && <a href={blobUrl(aberto.etapas.midia.capa.id)} target="_blank" rel="noreferrer"><img src={blobUrl(aberto.etapas.midia.capa.id)} alt="Capa do vídeo" style={{ width: 140, borderRadius: 10 }} /></a>}{aberto.etapas.midia.itens.map((x) => x.video ? <video key={x.id} src={blobUrl(x.video)} poster={blobUrl(x.id)} controls loop playsInline preload="none" aria-label={x.nome || "Tela do carrossel"} style={{ width: 200, borderRadius: 10 }} /> : /image/.test(x.tipo ?? "") ? <img key={x.id} src={blobUrl(x.id)} alt="" style={{ width: 140, borderRadius: 10 }} /> : <a key={x.id} href={blobUrl(x.id)} target="_blank" rel="noreferrer">{x.nome}</a>)}</div>}
        {!!aberto.conversa.length && <div className="col"><b>Conversa</b>{aberto.conversa.map((c, i) => <div key={i} className="small" style={{ background: c.lado === "cliente" ? "var(--violet-soft)" : "var(--soft)", borderRadius: 10, padding: 8 }}>{c.texto}<div className="muted">{fmtDateTime(c.em)}</div></div>)}</div>}
      </Modal>}
    </div>
  );
}
