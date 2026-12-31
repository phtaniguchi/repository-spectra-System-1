import { useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { Bookmark, CalendarDays, ChevronLeft, ChevronRight, Clapperboard, Columns3, Download, Grid3x3, Images, Inbox, ListChecks, Lock, Plus, Search, Sparkles, type LucideIcon } from "lucide-react";
import { getDoc, patchDoc, useDocs } from "@/lib/db";
import { blobUrl } from "@/lib/supabase";
import { useFila } from "@/lib/hooks";
import { comEntregaDeMidia, podeEnviar, situacaoGeral, situacoes, type Situacao } from "@/lib/fila";
import { addMonths, DIAS, fmtDay, MESES, parseDay, plural, thisMonth, today, weeksOfMonth } from "@/lib/format";
import { ETAPAS_POST, REDES_POST, emptyPost, resumoPortal, type Analise, type Arquivo, type Doc, type EtapaKey, type Post } from "@/lib/types";
import { ROTULO_CLIENTE, situacaoCliente, useRespostas, type SituacaoCliente } from "@/lib/cliente";
import ListaGravacao from "@/components/ListaGravacao";
import ListaMaterial from "@/components/ListaMaterial";
import { escolhendoFotos, esperaMaterial } from "@/lib/material";
import PostEditor from "@/components/PostEditor";
import { capaDoPost, ICONE_ETAPA, Selo, SINAL } from "@/components/PostVisual";
import AgentButton from "@/components/AgentButton";
import { Avatar, Bar, Empty, Field, Modal, Seg, errMsg, useToast } from "@/components/ui";
import { useCliente, useEtapaDaTrilha } from "./ClientLayout";

const SITS: Situacao[] = ["A fazer", "Em produção", "Em aprovação", "Em ajuste", "Aprovado"];
const ROTULO: Record<Situacao, string> = { "A fazer": "A fazer", "Em produção": "Em produção", "Em aprovação": "Em aprovação", "Em ajuste": "Em ajuste", Aprovado: "Aprovados" };
type Visao = "semanal" | "mensal" | "feed" | "gravacao" | "material" | "lote";
const VISOES: [Visao, string, LucideIcon][] = [["semanal", "Semanal", Columns3], ["mensal", "Mensal", CalendarDays], ["feed", "Feed", Grid3x3], ["gravacao", "Gravação", Clapperboard], ["material", "Material", Images], ["lote", "Em lote", ListChecks]];
const diaSemana = (d: string) => DIAS[parseDay(d).getDay()].slice(0, 3).toLowerCase();

/** Cartão do calendário: a cor (`data-sit` no app.css) é a situação do post; ao passar o mouse aparece cada etapa pelo nome. */
function PostCard({ p, capa, sit, cli, onOpen, linha }: { p: Doc<Post>; capa?: string; cli: SituacaoCliente | null; sit: Record<EtapaKey, Situacao>; onOpen: () => void; /** Deitado, para a lista em lote. */ linha?: boolean }) {
  const st = situacaoGeral(sit), Sinal = SINAL[st];
  const pe = p.publicacao === "Publicado" ? "Publicado" : p.publicacao === "Programação automática" ? "A caminho das redes" : cli ? ROTULO_CLIENTE[cli][0] : st;
  return (
    <button onClick={onOpen} className={`semana-post ${linha ? "linha" : ""}`} data-sit={st}>
      {capa ? <img className="sp-capa" src={blobUrl(capa)} alt="" loading="lazy" /> : linha && <span className="sp-capa sp-sem"><ICONE_ETAPA.midia size={18} aria-hidden="true" /></span>}
      <span className="sp-corpo">
        <span className="sp-quando">{p.data ? <><b>{p.data.slice(8)}</b><span>{linha ? fmtDay(p.data).slice(6) : diaSemana(p.data)}</span></> : <span>Sem data</span>}<span className="sp-hora">{p.hora}</span></span>
        <span className="sp-texto"><b className="sp-tit">{p.titulo || "Sem título"}</b>
          <span className="sp-meta">{p.formato} · {p.redes[0]}{p.redes.length > 1 ? ` +${p.redes.length - 1}` : ""}{p.geradoPorAgente ? " · feito por agente" : ""}</span>{p.modelo && <span className="sp-modelo"><Bookmark size={12} fill="currentColor" aria-hidden="true" />Modelo</span>}</span>
        <span className="sp-etapas" aria-hidden="true">{ETAPAS_POST.map((e) => <i key={e.k} data-sit={sit[e.k]} />)}</span>
      </span>
      <span className="sp-pe"><Sinal size={13} aria-hidden="true" />{pe}</span>
      {!linha && <span className="espia">{ETAPAS_POST.map((e) => { const I = ICONE_ETAPA[e.k]; return <span key={e.k} data-sit={sit[e.k]}><i><I size={13} aria-hidden="true" /></i><b>{e.n}</b><small>{sit[e.k]}</small></span>; })}</span>}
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
  /** A arte entregue já aparece no calendário, antes da aprovação. */
  const capaDe = (p: Doc<Post>) => capaDoPost(comEntregaDeMidia(p, p.id, cartoes).post);
  const semMaterial = posts.filter((p) => esperaMaterial(p) && sits.get(p.id)!.midia === "A fazer");
  const procurando = semMaterial.filter((p) => escolhendoFotos(p.id, demandas)).length, semFoto = semMaterial.length - procurando;
  const [mes, setMes] = useState(thisMonth());
  const [canal, setCanal] = useState<"Feed" | "Stories">("Feed");
  const [status, setStatus] = useState<Situacao | "">("");
  const [fmt, setFmt] = useState(""); const [rede, setRede] = useState(""); const [tag, setTag] = useState(""); const [q, setQ] = useState("");
  const [view, setView] = useState<Visao>(() => VISOES.find(([k]) => k === sp.get("ver"))?.[0] ?? "semanal");
  const [sel, setSel] = useState<string[]>([]);
  const [edit, setEdit] = useState<Doc<Post> | Post | null>(null);
  const [gerar, setGerar] = useState(false);
  const [g, setG] = useState({ inicio: `${addMonths(thisMonth(), 1)}-01`, fim: "", canal: "Feed", qtd: 12, dir: "" });
  const aprovada = analises.some((a) => a.aprovada), calendario = useEtapaDaTrilha("08");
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

  // Sem próximo, o botão não aparece: salvar já fecha a janela.
  const noCalendario = edit ? list.findIndex((p) => p.id === (edit as Doc<Post>).id) : -1;
  const proximo = noCalendario >= 0 ? list[noCalendario + 1] : undefined;

  const doCanal = doMes.filter((p) => p.canal === canal);
  const semanas = weeksOfMonth(mes), hoje = today();

  return (
    <>
      <div className="ct">
      <section className="card ct-topo">
        <div className="ct-linha">
          <div className="ct-mes">
            <button aria-label="Mês anterior" onClick={() => setMes(addMonths(mes, -1))}><ChevronLeft size={20} /></button>
            <select aria-label="Mês do calendário" value={m} onChange={(e) => setMes(`${y}-${String(e.target.value).padStart(2, "0")}`)}>{MESES.map((n, i) => <option key={n} value={i + 1}>{n[0].toUpperCase() + n.slice(1)}</option>)}</select>
            <select aria-label="Ano do calendário" value={y} onChange={(e) => setMes(`${e.target.value}-${String(m).padStart(2, "0")}`)}>{Array.from({ length: 19 }, (_, i) => 2024 + i).map((a) => <option key={a}>{a}</option>)}</select>
            <button aria-label="Próximo mês" onClick={() => setMes(addMonths(mes, 1))}><ChevronRight size={20} /></button>
          </div>
          <button className="btn ct-hoje" onClick={() => setMes(thisMonth())}>Hoje</button>
          <div className="ct-acoes">
            <button className="btn suave" onClick={() => setGerar(true)} title={falta || undefined}><Sparkles size={16} />Gerar calendário com IA</button>
            <button className="btn primary" onClick={() => novo()}><Plus size={17} />Novo conteúdo</button>
          </div>
        </div>
        <div className="ct-sits" role="group" aria-label="Filtrar por situação">
          {SITS.map((s) => { const I = SINAL[s], n = doCanal.filter((p) => sitDe(p) === s).length; return (
            <button key={s} data-sit={s} data-zero={!n} aria-pressed={status === s} onClick={() => setStatus(status === s ? "" : s)}><i><I size={17} aria-hidden="true" /></i><b>{n}</b><span>{ROTULO[s]}</span></button>); })}
        </div>
        <div className="ct-progresso"><span>Mês aprovado</span><Bar pct={doMes.length ? (aprovadosMes / doMes.length) * 100 : 0} color="var(--ok)" /><b>{aprovadosMes} de {doMes.length}</b></div>
      </section>

      {!!cartoes.length && <div className="ct-aviso"><i><Inbox size={18} aria-hidden="true" /></i><span>{cartoes.length === 1 ? "1 post deste cliente espera" : `${cartoes.length} posts deste cliente esperam`} sua decisão{cartoes.some((x) => !x.postId) ? ", incluindo posts novos que ainda não estão no calendário" : ""}.</span><Link className="btn amber" to={`/aprovacoes?cliente=${c.id}`}>Abrir em Aprovações<ChevronRight size={16} /></Link></div>}

      {!!semMaterial.length && view !== "material" && <div className="ct-aviso"><i><Images size={18} aria-hidden="true" /></i><span>{semFoto ? `${semFoto === 1 ? "1 post espera" : `${semFoto} posts esperam`} fotos para a arte começar.` : ""}{procurando ? `${semFoto ? " " : ""}Escolhendo as fotos de ${plural(procurando, "post", "posts")} no banco do cliente.` : ""}</span><button className="btn sm" onClick={() => setView("material")}>Ver material</button></div>}

      <section className="card ct-barra">
        <div className="ct-linha">
          <div className="ct-visoes"><Seg label="Visualização" value={view} onChange={setView} options={VISOES.map(([k, n, I]) => ({ k, n: <><I size={16} aria-hidden="true" />{n}</> }))} /></div>
          <Seg label="Canal" value={canal} onChange={setCanal} options={(["Feed", "Stories"] as const).map((k) => ({ k, n: <>{k} <i>{doMes.filter((p) => p.canal === k).length}</i></> }))} />
        </div>
        <div className="ct-filtros">
          <label className="ct-busca"><Search size={16} aria-hidden="true" /><input className="in" aria-label="Buscar conteúdo" placeholder="Buscar tema ou roteiro…" value={q} onChange={(e) => setQ(e.target.value)} /></label>
          <select className={`sel ${fmt ? "on" : ""}`} aria-label="Filtrar formato" value={fmt} onChange={(e) => setFmt(e.target.value)}><option value="">Todos os formatos</option><option>Estático</option><option>Carrossel</option><option>Reels</option></select>
          <select className={`sel ${rede ? "on" : ""}`} aria-label="Filtrar rede social" value={rede} onChange={(e) => setRede(e.target.value)}><option value="">Todas as redes</option>{REDES_POST.map((r) => <option key={r}>{r}</option>)}</select>
          <select className={`sel ${tag ? "on" : ""}`} aria-label="Filtrar tag" value={tag} onChange={(e) => setTag(e.target.value)}><option value="">Todas as tags</option>{tags.map((t) => <option key={t}>{t}</option>)}</select>
          <button className="btn" onClick={exportar}><Download size={16} />Exportar calendário</button>
        </div>
      </section>

      {view === "semanal" && <section className="ct-semanas" style={{ "--min": semanas.length > 5 ? "172px" : "200px" } as React.CSSProperties}>
        {semanas.map((w, i) => {
          const daSemana = list.filter((p) => (p.data ?? "") >= w.ini && (p.data ?? "") <= w.fim), atual = hoje >= w.ini && hoje <= w.fim;
          return <div key={w.ini} className="ct-semana" data-atual={atual}>
            <header><div><h3>Semana {i + 1}</h3><span>{w.ini.slice(8)} a {fmtDay(w.fim)}</span></div>{atual && <span className="pill violet">Agora</span>}</header>
            {daSemana.map((p) => <PostCard key={p.id} p={p} capa={capaDe(p)} sit={sits.get(p.id)!} cli={cliDe(p)} onOpen={() => setEdit(p)} />)}
            <button onClick={() => novo(w.ini)} className="ct-add" aria-label={`Adicionar conteúdo à semana ${i + 1}`}>{!daSemana.length && <span>Uma ideia cabe aqui.</span>}<b><Plus size={15} aria-hidden="true" />Adicionar conteúdo</b></button>
          </div>; })}
      </section>}

      {view === "mensal" && <section className="card ct-mensal">
          {DIAS.map((d) => <span key={d} className="ct-dow">{d.slice(0, 3)}</span>)}
          {Array.from({ length: offset }, (_, i) => <span key={`v${i}`} className="ct-vago" />)}
          {Array.from({ length: diasMes }, (_, i) => {
            const d = `${mes}-${String(i + 1).padStart(2, "0")}`;
            return <div key={d} className="ct-dia" data-hoje={d === hoje}>
              <header><b>{i + 1}</b><small>{diaSemana(d)}</small><button aria-label={`Novo conteúdo em ${i + 1}`} onClick={() => novo(d)}><Plus size={15} /></button></header>
              {list.filter((p) => p.data === d).map((p) => <button key={p.id} data-sit={sitDe(p)} onClick={() => setEdit(p)} title={`${p.titulo || "Sem título"} · ${sitDe(p)}`}><small>{p.hora}</small><span>{p.titulo || "Sem título"}</span></button>)}
            </div>;
          })}
      </section>}

      {view === "feed" && <section className="card ct-feed">
        <header><Avatar name={c.nome} color={c.cor} photo={c.fotoId} size={56} /><div><b>{c.handle || c.nome}</b><span>Prévia do perfil como o seguidor verá.</span></div></header>
        <div className="ct-grade">{list.map((p) => {
          const capa = p.etapas.midia.capaId ?? p.etapas.midia.itens[0]?.id;
          return <button key={p.id} onClick={() => setEdit(p)} aria-label={p.titulo} style={capa ? { backgroundImage: `url(${blobUrl(capa)})` } : undefined}>
            {!capa && <span>{p.titulo || "Sem título"}</span>}<Selo s={sitDe(p)} /></button>;
        })}</div>
        {!list.length && <Empty title="Nenhum conteúdo por aqui.">Mude o mês ou os filtros, ou crie um conteúdo novo.</Empty>}
      </section>}

      {view === "gravacao" && <ListaGravacao posts={posts} arquivos={arquivos} onAbrir={setEdit} />}

      {view === "material" && <ListaMaterial clienteId={c.id} posts={semMaterial} arquivos={arquivos} demandas={demandas} onAbrir={setEdit} />}

      {view === "lote" && <section className="card ct-lote">
        <div className="ct-lote-topo" data-on={!!sel.length}><label><input type="checkbox" checked={sel.length === list.length && !!list.length} onChange={(e) => setSel(e.target.checked ? list.map((p) => p.id) : [])} />Selecionar todos ({list.length})</label>
          <span><b>{plural(sel.length, "selecionado", "selecionados")}</b> · A decisão acontece na aba Aprovações.</span>
          <button className="btn primary" disabled={!sel.length} onClick={enviarLote}><Inbox size={16} />Enviar para aprovação</button></div>
        {list.map((p) => <div key={p.id} className="ct-lote-item"><label><input type="checkbox" aria-label={`Selecionar ${p.titulo || "conteúdo sem título"}`} checked={sel.includes(p.id)} onChange={(e) => setSel(e.target.checked ? [...sel, p.id] : sel.filter((x) => x !== p.id))} /></label><PostCard p={p} capa={capaDe(p)} sit={sits.get(p.id)!} cli={cliDe(p)} linha onOpen={() => setEdit(p)} /></div>)}
        {!list.length && <Empty title="Nenhum conteúdo por aqui.">Mude o mês ou os filtros, ou crie um conteúdo novo.</Empty>}
      </section>}

      <div className="row small muted" style={{ justifyContent: "space-between" }}><span><b style={{ color: "var(--text)" }}>{plural(list.length, "conteúdo", "conteúdos")}</b> · {canal} · {MESES[m - 1]} de {y}</span><span>Horários em Brasília · GMT−3</span></div>
      </div>

      {edit && <PostEditor key={(edit as Doc<Post>).id ?? "novo"} post={edit} onClose={() => setEdit(null)} onNext={proximo && (() => setEdit(proximo))} />}
      {gerar && (
        <Modal eyebrow="IA + CONTEXTO DA MARCA" title="Dar vida ao próximo calendário." onClose={() => setGerar(false)}
          footer={<><span className="grow" /><button className="btn" onClick={() => setGerar(false)}>Cancelar</button>
            <AgentButton agente="estrategista" acao="gerar_calendario" clienteId={c.id} disabled={!!falta} onDone={() => setGerar(false)}
              entrada={() => ({ periodo: { inicio: g.inicio, fim: g.fim }, canal: g.canal, quantidade: g.qtd, direcionamento: g.dir, instrucao: "Devolva cada post em 'posts', com data, hora, formato, tema e direção. O roteiro e a legenda são do Redator, que escreve logo depois do seu plano." })}>Gerar conteúdos</AgentButton></>}>
          <p className="muted" style={{ margin: 0 }}>Considera cadastro, briefing, cérebro da marca, escopos, tarefas, análise aprovada, ideias e datas. O Estrategista planeja, o Redator escreve e o Revisor confere. Os posts chegam em Aprovações juntos, já com tema, direção, roteiro e legenda.</p>
          {falta && <div className="faixa warn" style={{ borderRadius: 14, padding: "12px 14px" }}><Lock size={16} aria-hidden="true" /><span className="grow">{falta}</span></div>}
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
