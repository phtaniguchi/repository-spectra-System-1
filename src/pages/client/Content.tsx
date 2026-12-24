import { useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { Check, Download, Inbox, Plus } from "lucide-react";
import { getDoc, patchDoc, useDocs } from "@/lib/db";
import { blobUrl } from "@/lib/supabase";
import { useFila } from "@/lib/hooks";
import { podeEnviar, SITUACAO, situacaoGeral, situacoes, type Situacao } from "@/lib/fila";
import { addMonths, fmtDay, MESES, thisMonth, today, weeksOfMonth } from "@/lib/format";
import { ETAPAS_POST, REDES_POST, emptyPost, resumoPortal, type Analise, type Arquivo, type Doc, type EtapaKey, type Post } from "@/lib/types";
import { ROTULO_CLIENTE, situacaoCliente, useRespostas, type SituacaoCliente } from "@/lib/cliente";
import ListaGravacao from "@/components/ListaGravacao";
import PostEditor from "@/components/PostEditor";
import { capaDoPost, Selo } from "@/components/PostVisual";
import AgentButton from "@/components/AgentButton";
import { Field, Modal, Seg, errMsg, useToast } from "@/components/ui";
import { useCliente, useEtapaDaTrilha } from "./ClientLayout";

const SITS: Situacao[] = ["A fazer", "Em produção", "Em aprovação", "Em ajuste", "Aprovado"];
const FUNDO: Record<Situacao, string> = { "A fazer": "#fff", "Em produção": "var(--violet-soft)", "Em aprovação": "#fff8e3", "Em ajuste": "var(--danger-soft)", Aprovado: "#2f7d5b" };

/** Cartão do calendário: a cor é a situação do post; ao passar o mouse aparece a arte e cada etapa. */
function PostCard({ p, sit, cli, onOpen, compact }: { p: Doc<Post>; cli: SituacaoCliente | null; sit: Record<EtapaKey, Situacao>; onOpen: () => void; compact?: boolean }) {
  const st = situacaoGeral(sit), verde = st === "Aprovado";
  const capa = capaDoPost(p);
  const pe = p.publicacao === "Publicado" ? "Publicado" : p.publicacao === "Programação automática" ? "A caminho das redes" : cli ? ROTULO_CLIENTE[cli][0] : st;
  return (
    <button onClick={onOpen} className="semana-post" style={{ background: FUNDO[st], borderColor: verde ? "#1f5e43" : SITUACAO[st].cor, color: verde ? "#fff" : undefined }}>
      <span className="row nowrap small" style={{ gap: 5, opacity: .85 }}>{verde && <Check size={13} aria-hidden="true" />}{fmtDay(p.data)} · {p.hora}</span>
      <b style={{ overflowWrap: "anywhere" }}>{p.titulo || "Sem título"}</b>
      <span className="small" style={{ opacity: .85 }}>{p.formato} · {p.redes[0]}{p.redes.length > 1 ? ` +${p.redes.length - 1}` : ""}</span>
      <span className="small" style={{ fontWeight: 700 }}>{pe}{p.geradoPorAgente ? " · feito por agente" : ""}</span>
      {!compact && <span className="espia">{capa && <img src={blobUrl(capa)} alt="" loading="lazy" />}
        <span className="bolinhas">{ETAPAS_POST.map((e) => <span key={e.k}><i className="dot" style={{ background: SITUACAO[sit[e.k]].cor }} />{e.n}</span>)}</span></span>}
    </button>
  );
}

export default function Content() {
  const { cliente: c } = useCliente();
  const toast = useToast();
  const [sp, setSp] = useSearchParams();
  const { posts, cartoes, demandas } = useFila(c.id);
  const sits = useMemo(() => new Map(posts.map((p) => [p.id, situacoes(p, p.id, cartoes, demandas)])), [posts, cartoes, demandas]);
  const { respostas } = useRespostas(c.id);
  const cliDe = (p: Doc<Post>) => situacaoCliente(p, respostas.get(p.id));
  const sitDe = (p: Doc<Post>) => situacaoGeral(sits.get(p.id)!);
  const { items: analises } = useDocs<Analise>("analises", [["clienteId", c.id]]);
  const { items: arquivos } = useDocs<Arquivo>("arquivos", [["clienteId", c.id]]);
  const [mes, setMes] = useState(thisMonth());
  const [canal, setCanal] = useState<"Feed" | "Stories">("Feed");
  const [status, setStatus] = useState<Situacao | "">("");
  const [fmt, setFmt] = useState(""); const [rede, setRede] = useState(""); const [tag, setTag] = useState(""); const [q, setQ] = useState("");
  const [view, setView] = useState<"semanal" | "mensal" | "feed" | "gravacao" | "lote">("semanal");
  const [sel, setSel] = useState<string[]>([]);
  const [edit, setEdit] = useState<Doc<Post> | Post | null>(null);
  const [gerar, setGerar] = useState(false);
  const [g, setG] = useState({ inicio: `${addMonths(thisMonth(), 1)}-01`, fim: "", canal: "Feed", qtd: 12, dir: "" });
  const aprovada = analises.some((a) => a.aprovada), calendario = useEtapaDaTrilha("07");
  /** O que falta para gerar com IA; vazio quando está liberado. */
  const falta = !calendario.liberada && calendario.falta ? `Conclua a etapa ${calendario.falta.k} do Onboarding (${calendario.falta.n}) para liberar o primeiro calendário.` : aprovada ? "" : "Aprove uma análise na aba Onboarding deste cliente para liberar a geração de feed e stories.";

  useEffect(() => { const pid = sp.get("post"); if (pid) { const p = posts.find((x) => x.id === pid); if (p) { setEdit(p); sp.delete("post"); setSp(sp, { replace: true }); } } }, [posts, sp, setSp]);

  const doMes = posts.filter((p) => (p.mes ?? p.data?.slice(0, 7)) === mes);
  const tags = [...new Set(posts.flatMap((p) => p.tags ?? []))];
  const list = useMemo(() => doMes.filter((p) => p.canal === canal).filter((p) => !status || situacaoGeral(sits.get(p.id)!) === status)
    .filter((p) => !fmt || p.formato === fmt).filter((p) => !rede || p.redes.includes(rede)).filter((p) => !tag || p.tags?.includes(tag))
    .filter((p) => !q || `${p.titulo} ${p.etapas.roteiro.texto}`.toLowerCase().includes(q.toLowerCase()))
    .sort((a, b) => `${a.data}${a.hora}`.localeCompare(`${b.data}${b.hora}`)), [doMes, sits, canal, status, fmt, rede, tag, q]);
  const aprovadosMes = doMes.filter((p) => sitDe(p) === "Aprovado").length;
  const novo = (data?: string) => setEdit({ ...emptyPost(c.id, data ?? `${mes}-01`), canal });
  const [y, m] = mes.split("-").map(Number);
  const exportar = () => {
    const rows = [["data", "hora", "canal", "formato", "tema", "status", "redes"].join(";"), ...list.map((p) => [p.data, p.hora, p.canal, p.formato, `"${p.titulo.replace(/"/g, '""')}"`, sitDe(p), p.redes.join(", ")].join(";"))];
    const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob(["﻿" + rows.join("\n")], { type: "text/csv" })); a.download = `${c.nome} - calendário ${mes}.csv`; a.click();
  };
  const enviarLote = async () => {
    let n = 0;
    try {
      for (const id of sel) { const p = await getDoc<Post>("posts", id); if (!p) continue;
        const naFila = cartoes.find((x) => x.postId === id)?.etapas ?? {};
        const vao = ETAPAS_POST.filter(({ k }) => !["Aprovado", "Em aprovação"].includes(p.etapas[k].status) && !(k in naFila) && podeEnviar(p, k));
        if (!vao.length) continue;
        const etapas = { ...p.etapas, ...Object.fromEntries(vao.map(({ k }) => [k, { ...p.etapas[k], status: "Em aprovação" }])) } as Post["etapas"];
        await patchDoc<Post>("posts", id, { etapas, status: resumoPortal({ ...p, etapas }) }); n++; }
      toast(n ? `${n} conteúdo(s) enviados para Aprovações.` : "Nada novo para enviar nesses conteúdos."); setSel([]);
    } catch (e) { toast(errMsg(e)); }
  };
  const diasMes = new Date(y, m, 0).getDate();
  const offset = new Date(y, m - 1, 1).getDay();

  return (
    <>
      <section className="card">
        <div className="row">
          <button className="btn icon" aria-label="Mês anterior" onClick={() => setMes(addMonths(mes, -1))}>‹</button>
          <select className="sel" style={{ width: 150 }} aria-label="Mês do calendário" value={m} onChange={(e) => setMes(`${y}-${String(e.target.value).padStart(2, "0")}`)}>{MESES.map((n, i) => <option key={n} value={i + 1}>{n[0].toUpperCase() + n.slice(1)}</option>)}</select>
          <select className="sel" style={{ width: 110 }} aria-label="Ano do calendário" value={y} onChange={(e) => setMes(`${e.target.value}-${String(m).padStart(2, "0")}`)}>{Array.from({ length: 19 }, (_, i) => 2024 + i).map((a) => <option key={a}>{a}</option>)}</select>
          <button className="btn icon" aria-label="Próximo mês" onClick={() => setMes(addMonths(mes, 1))}>›</button>
          <button className="btn" onClick={() => setMes(thisMonth())}>Hoje</button>
          <span className="grow" />
          <button className="btn" onClick={() => setGerar(true)} title={falta || undefined}>Gerar calendário com IA</button>
          <button className="btn primary" onClick={() => novo()}><Plus size={16} />Novo conteúdo</button>
        </div>
        <div className="row">
          {SITS.map((s) => <button key={s} className={`btn ${status === s ? "dark" : ""}`} aria-pressed={status === s} onClick={() => setStatus(status === s ? "" : s)}><span className="dot" style={{ background: SITUACAO[s].cor }} />{doMes.filter((p) => p.canal === canal && sitDe(p) === s).length} {s}</button>)}
          <Seg label="Canal" value={canal} onChange={setCanal} options={[{ k: "Feed", n: `Feed ${doMes.filter((p) => p.canal === "Feed").length}` }, { k: "Stories", n: `Stories ${doMes.filter((p) => p.canal === "Stories").length}` }]} />
          <span className="grow" />
          <div className="row nowrap card dark" style={{ padding: "6px 12px", borderRadius: 12, gap: 8 }}><span className="small">Mês aprovado</span><div className="bar" style={{ width: 90 }}><i style={{ width: `${doMes.length ? (aprovadosMes / doMes.length) * 100 : 0}%`, background: "var(--amber)" }} /></div><b className="small" style={{ color: "var(--amber-light)" }}>{aprovadosMes}/{doMes.length}</b></div>
        </div>
        <div className="row">
          <select className="sel" style={{ width: 170 }} aria-label="Filtrar formato" value={fmt} onChange={(e) => setFmt(e.target.value)}><option value="">Todos os formatos</option><option>Estático</option><option>Carrossel</option><option>Reels</option></select>
          <select className="sel" style={{ width: 170 }} aria-label="Filtrar rede social" value={rede} onChange={(e) => setRede(e.target.value)}><option value="">Todas as redes</option>{REDES_POST.map((r) => <option key={r}>{r}</option>)}</select>
          <select className="sel" style={{ width: 150 }} aria-label="Filtrar tag" value={tag} onChange={(e) => setTag(e.target.value)}><option value="">Todas as tags</option>{tags.map((t) => <option key={t}>{t}</option>)}</select>
          <input className="in" style={{ flex: "1 1 180px", width: "auto" }} aria-label="Buscar conteúdo" placeholder="Buscar tema ou roteiro…" value={q} onChange={(e) => setQ(e.target.value)} />
          <button className="btn" onClick={exportar}><Download size={16} />Exportar calendário</button>
          <Seg label="Visualização" value={view} onChange={setView} options={[{ k: "semanal", n: "Semanal" }, { k: "mensal", n: "Mensal" }, { k: "feed", n: "Feed" }, { k: "gravacao", n: "Gravação" }, { k: "lote", n: "Em lote" }]} />
        </div>
      </section>

      {!!cartoes.length && <div className="faixa warn" style={{ borderRadius: 14 }}><Inbox size={16} aria-hidden="true" /><span className="grow">{cartoes.length === 1 ? "1 post deste cliente espera" : `${cartoes.length} posts deste cliente esperam`} sua decisão{cartoes.some((x) => !x.postId) ? ", incluindo posts novos que ainda não estão no calendário" : ""}.</span><Link className="btn sm" to={`/aprovacoes?cliente=${c.id}`}>Abrir em Aprovações</Link></div>}

      {view === "semanal" && <section className="grid g5" style={{ alignItems: "start" }}>
        {weeksOfMonth(mes).map((w, i) => (
          <div key={w.ini} className="card" style={{ padding: 12, minHeight: 300 }}>
            <div className="row nowrap"><div className="grow"><b>Semana {i + 1}</b><div className="small muted">{fmtDay(w.ini)} – {fmtDay(w.fim)}</div></div><button className="btn sm icon" aria-label={`Adicionar conteúdo à semana ${i + 1}`} onClick={() => novo(w.ini)}><Plus size={14} /></button></div>
            {list.filter((p) => (p.data ?? "") >= w.ini && (p.data ?? "") <= w.fim).map((p) => <PostCard key={p.id} p={p} sit={sits.get(p.id)!} cli={cliDe(p)} onOpen={() => setEdit(p)} />)}
            <button onClick={() => novo(w.ini)} className="empty" style={{ cursor: "pointer", background: "transparent", minHeight: 80, padding: 10 }}>Uma ideia cabe aqui.<b style={{ color: "var(--violet-ink)", fontSize: 13 }}>Adicionar conteúdo</b></button>
          </div>))}
      </section>}

      {view === "mensal" && <section className="card">
        <div className="grid g7" style={{ gap: 4 }}>
          {["DOM", "SEG", "TER", "QUA", "QUI", "SEX", "SÁB"].map((d) => <span key={d} className="eb" style={{ textAlign: "center" }}>{d}</span>)}
          {Array.from({ length: offset }, (_, i) => <span key={`v${i}`} />)}
          {Array.from({ length: diasMes }, (_, i) => {
            const d = `${mes}-${String(i + 1).padStart(2, "0")}`;
            return <div key={d} style={{ border: d === today() ? "2px solid var(--violet)" : "1px solid var(--line-2)", borderRadius: 10, minHeight: 96, padding: 4 }} className="col">
              <div className="row nowrap small"><b className="grow">{i + 1}</b><button className="btn sm icon" style={{ minHeight: 24, width: 24 }} aria-label={`Novo conteúdo em ${i + 1}`} onClick={() => novo(d)}>+</button></div>
              {list.filter((p) => p.data === d).map((p) => <button key={p.id} onClick={() => setEdit(p)} className="small" style={{ border: 0, borderLeft: `3px solid ${SITUACAO[sitDe(p)].cor}`, background: "var(--soft-2)", textAlign: "left", padding: "2px 4px", borderRadius: 4, cursor: "pointer" }}>{p.hora} {p.titulo}</button>)}
            </div>;
          })}
        </div>
      </section>}

      {view === "feed" && <section className="card" style={{ maxWidth: 520 }}>
        <div className="grid g3" style={{ gap: 3 }}>{list.map((p) => {
          const capa = p.etapas.midia.capaId ?? p.etapas.midia.itens[0]?.id;
          return <button key={p.id} onClick={() => setEdit(p)} aria-label={p.titulo} style={{ aspectRatio: "4/5", border: 0, borderRadius: 6, cursor: "pointer", background: capa ? `center/cover url(${blobUrl(capa)})` : "linear-gradient(135deg,#ede6fb,#f7f5f1)", position: "relative", padding: 6, display: "flex", alignItems: "flex-end" }}>
            <Selo s={sitDe(p)} /></button>;
        })}</div>
        <span className="small muted">Prévia do perfil como o seguidor verá.</span>
      </section>}

      {view === "gravacao" && <ListaGravacao posts={posts} arquivos={arquivos} onAbrir={setEdit} />}

      {view === "lote" && <section className="card">
        <div className="row"><label className="row"><input type="checkbox" checked={sel.length === list.length && !!list.length} onChange={(e) => setSel(e.target.checked ? list.map((p) => p.id) : [])} />Selecionar todos ({list.length})</label>
          <b>{sel.length} selecionado(s)</b>
          <button className="btn" disabled={!sel.length} onClick={enviarLote}><Inbox size={16} />Enviar para aprovação</button><span className="small muted">A decisão acontece na aba Aprovações.</span></div>
        {list.map((p) => <label key={p.id} className="list-row"><input type="checkbox" checked={sel.includes(p.id)} onChange={(e) => setSel(e.target.checked ? [...sel, p.id] : sel.filter((x) => x !== p.id))} /><div className="grow"><PostCard p={p} sit={sits.get(p.id)!} cli={cliDe(p)} compact onOpen={() => setEdit(p)} /></div></label>)}
      </section>}

      <div className="row small muted" style={{ justifyContent: "space-between" }}><span><b style={{ color: "var(--text)" }}>{list.length} conteúdo(s)</b> · {canal} · {MESES[m - 1]} {y}</span><span>Horários em Brasília · GMT−3</span></div>

      {edit && <PostEditor key={(edit as Doc<Post>).id ?? "novo"} post={edit} onClose={() => setEdit(null)} onNext={() => { const i = list.findIndex((p) => p.id === (edit as Doc<Post>).id); setEdit(list[i + 1] ?? null); }} />}
      {gerar && (
        <Modal eyebrow="IA + CONTEXTO DA MARCA" title="Dar vida ao próximo calendário." onClose={() => setGerar(false)}
          footer={<><span className="grow" /><button className="btn" onClick={() => setGerar(false)}>Cancelar</button>
            <AgentButton agente="estrategista" acao="gerar_calendario" clienteId={c.id} disabled={!!falta} onDone={() => setGerar(false)}
              entrada={() => ({ periodo: { inicio: g.inicio, fim: g.fim }, canal: g.canal, quantidade: g.qtd, direcionamento: g.dir, instrucao: "Devolva cada post em 'posts', com tema, roteiro, direção e legenda completos." })}>Gerar conteúdos</AgentButton></>}>
          <p className="muted" style={{ margin: 0 }}>Considera cadastro, briefing, cérebro da marca, escopos, tarefas, análise aprovada, ideias e datas. Cada post vem com tema, roteiro, direção e legenda, e passa pelo Revisor antes da fila.</p>
          {falta && <div className="small" style={{ background: "#fff8e8", color: "var(--amber-ink)", borderRadius: 12, padding: 10 }}>{falta}</div>}
          <div className="grid g4">
            <Field label="Início do período"><input className="in" type="date" value={g.inicio} onChange={(e) => setG({ ...g, inicio: e.target.value })} /></Field>
            <Field label="Fim do período"><input className="in" type="date" value={g.fim} onChange={(e) => setG({ ...g, fim: e.target.value })} /></Field>
            <Field label="Canal do calendário"><select className="sel" value={g.canal} onChange={(e) => setG({ ...g, canal: e.target.value })}><option>Feed</option><option>Stories</option></select></Field>
            <Field label="Quantidade de conteúdos"><input className="in" type="number" min={1} max={40} value={g.qtd} onChange={(e) => setG({ ...g, qtd: Number(e.target.value) })} /></Field>
          </div>
          <Field label="Direcionamento deste período"><textarea className="ta" value={g.dir} onChange={(e) => setG({ ...g, dir: e.target.value })} placeholder="Campanhas confirmadas, produtos, objetivos, datas e distribuição desejada por formato…" /></Field>
        </Modal>
      )}
    </>
  );
}
