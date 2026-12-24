import { useState } from "react";
import { Link } from "react-router-dom";
import { CalendarDays, ChevronLeft, ChevronRight, Columns3, Send, type LucideIcon } from "lucide-react";
import { blobUrl } from "@/lib/supabase";
import { useClientes, useFila } from "@/lib/hooks";
import { situacaoGeral, situacoes, type Situacao } from "@/lib/fila";
import { addDays, DIAS, fmtDay, MESES, parseDay, plural, today } from "@/lib/format";
import { ETAPAS_POST, type Cliente, type Doc, type EtapaKey, type Post } from "@/lib/types";
import { capaDoPost, ICONE_ETAPA, SINAL } from "@/components/PostVisual";
import { Avatar, Bar, Empty, Seg } from "@/components/ui";

type Status = Situacao | "Publicado";
const STATUS: [Status, string, LucideIcon][] = [["A fazer", "A fazer", SINAL["A fazer"]], ["Em produção", "Em produção", SINAL["Em produção"]], ["Em aprovação", "Em aprovação", SINAL["Em aprovação"]], ["Em ajuste", "Em ajuste", SINAL["Em ajuste"]], ["Aprovado", "Aprovados", SINAL.Aprovado], ["Publicado", "Publicados", Send]];
const ICONE = Object.fromEntries(STATUS.map(([k, , I]) => [k, I])) as Record<Status, LucideIcon>;

/** "20 a 26 de dezembro" ou, na virada do mês, "27 de dez. a 02 de jan." */
const periodo = (ini: string, fim: string) => {
  const mes = MESES[parseDay(ini).getMonth()];
  if (ini === fim) return `${DIAS[parseDay(ini).getDay()]}, ${ini.slice(8)} de ${mes}`;
  return ini.slice(0, 7) === fim.slice(0, 7) ? `${ini.slice(8)} a ${fim.slice(8)} de ${mes}` : `${fmtDay(ini)} a ${fmtDay(fim)}`;
};

/** Cartão do post com o cliente em destaque; abre o post no calendário do cliente. As cores vêm de `data-sit` no app.css. */
function PostDoDia({ p, c, sit }: { p: Doc<Post>; c?: Doc<Cliente>; sit: Record<EtapaKey, Situacao> }) {
  const st: Status = p.publicacao === "Publicado" ? "Publicado" : situacaoGeral(sit), Sinal = ICONE[st];
  const capa = capaDoPost(p);
  return (
    <Link to={`/clientes/${p.clienteId}/conteudo?post=${p.id}`} className="semana-post" data-sit={st}>
      {capa && <img className="sp-capa" src={blobUrl(capa)} alt="" loading="lazy" />}
      <span className="sp-corpo">
        <span className="cd-cli"><Avatar name={c?.nome} color={c?.cor} photo={c?.fotoId} size={24} square /><span>{c?.nome ?? "Cliente"}</span></span>
        <span className="sp-texto"><b className="sp-tit">{p.titulo || "Sem título"}</b>
          <span className="sp-meta cd-meta"><b>{p.hora}</b><span>{p.formato} · {p.canal}</span></span></span>
        <span className="sp-etapas" aria-hidden="true">{ETAPAS_POST.map((e) => <i key={e.k} data-sit={sit[e.k]} />)}</span>
      </span>
      <span className="sp-pe"><Sinal size={13} aria-hidden="true" />{st}</span>
      <span className="espia">{ETAPAS_POST.map((e) => { const I = ICONE_ETAPA[e.k]; return <span key={e.k} data-sit={sit[e.k]}><i><I size={13} aria-hidden="true" /></i><b>{e.n}</b><small>{sit[e.k]}</small></span>; })}</span>
    </Link>
  );
}

export default function Daily() {
  const [view, setView] = useState<"dia" | "semana">("semana");
  const [data, setData] = useState(today());
  const [cliente, setCliente] = useState("");
  const [tipo, setTipo] = useState<"" | "Feed" | "Stories">("");
  const [status, setStatus] = useState<Status | "">("");
  const { ativos: clientes } = useClientes();
  const { posts, cartoes, demandas, loading } = useFila();
  const sit = (p: Doc<Post>) => situacoes(p, p.id, cartoes, demandas);
  const geral = (p: Doc<Post>) => situacaoGeral(sit(p));
  const tem = (p: Doc<Post>, s: Status) => (s === "Publicado" ? p.publicacao === "Publicado" : geral(p) === s);

  const hoje = today(), dia = view === "dia";
  const domingo = addDays(data, -parseDay(data).getDay());
  const semana = Array.from({ length: 7 }, (_, i) => addDays(domingo, i));
  const dias = dia ? [data] : semana;
  const ini = dias[0], fim = dias[dias.length - 1];

  const daSemana = posts.filter((p) => p.data && p.data >= semana[0] && p.data <= semana[6]).filter((p) => !cliente || p.clienteId === cliente);
  const semTipo = daSemana.filter((p) => dias.includes(p.data ?? ""));
  const noPeriodo = semTipo.filter((p) => !tipo || p.canal === tipo);
  const list = noPeriodo.filter((p) => !status || tem(p, status)).sort((a, b) => `${a.data}${a.hora}`.localeCompare(`${b.data}${b.hora}`));
  // A meta é sempre da semana inteira: não muda ao abrir um dia ou filtrar por situação.
  const doTipo = daSemana.filter((p) => !tipo || p.canal === tipo);
  const aprovados = doTipo.filter((p) => geral(p) === "Aprovado").length;
  const meta = Math.max(3, Math.ceil(doTipo.length * 0.8));

  const filtrando = !!(cliente || tipo || status);
  const limpar = () => { setCliente(""); setTipo(""); setStatus(""); };
  const anos = ini.slice(0, 4) === fim.slice(0, 4) ? ini.slice(0, 4) : `${ini.slice(0, 4)}/${fim.slice(0, 4)}`;
  const cartao = (p: Doc<Post>) => <PostDoDia key={p.id} p={p} c={clientes.find((x) => x.id === p.clienteId)} sit={sit(p)} />;

  return (
    <main className="main">
      <section className="page-head">
        <div className="grow"><p className="eb">PALCO DA SEMANA</p><h1 className="h1">Conteúdo diário.</h1><p className="muted" style={{ margin: 0 }}>Calendário de Feed e Stories de todos os clientes da Spectra.</p></div>
      </section>

      <div className="ct">
      <section className="card ct-topo">
        <div className="ct-linha">
          <div className="ct-mes cd-periodo">
            <button aria-label={dia ? "Dia anterior" : "Semana anterior"} onClick={() => setData(addDays(data, dia ? -1 : -7))}><ChevronLeft size={20} /></button>
            <h2 aria-live="polite">{periodo(ini, fim)} <span>{anos}</span></h2>
            <button aria-label={dia ? "Próximo dia" : "Próxima semana"} onClick={() => setData(addDays(data, dia ? 1 : 7))}><ChevronRight size={20} /></button>
          </div>
          <button className="btn ct-hoje" onClick={() => setData(hoje)}>Hoje</button>
        </div>
        <div className="ct-sits cd-sits" role="group" aria-label="Filtrar por situação">
          {STATUS.map(([s, nome, I]) => { const n = noPeriodo.filter((p) => tem(p, s)).length; return (
            <button key={s} data-sit={s} data-zero={!n} aria-pressed={status === s} onClick={() => setStatus(status === s ? "" : s)}><i><I size={17} aria-hidden="true" /></i><b>{n}</b><span>{nome}</span></button>); })}
        </div>
        <div className="ct-progresso"><span>Meta da semana</span><Bar pct={(aprovados / meta) * 100} color="var(--ok)" /><b>{aprovados} de {meta} aprovados</b></div>
      </section>

      <section className="card ct-barra cd-barra">
        <div className="ct-linha">
          <div className="ct-visoes"><Seg label="Visualização" value={view} onChange={setView} options={[{ k: "dia", n: <><CalendarDays size={16} aria-hidden="true" />Dia</> }, { k: "semana", n: <><Columns3 size={16} aria-hidden="true" />Semana</> }]} /></div>
          <Seg label="Tipo de conteúdo" value={tipo} onChange={setTipo} options={([["", "Tudo"], ["Feed", "Feed"], ["Stories", "Stories"]] as const).map(([k, n]) => ({ k, n: <>{n} <i>{semTipo.filter((p) => !k || p.canal === k).length}</i></> }))} />
          <div className="cd-filtro">
            <select className={`sel ${cliente ? "on" : ""}`} aria-label="Filtrar cliente" value={cliente} onChange={(e) => setCliente(e.target.value)}><option value="">Todos os clientes</option>{clientes.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}</select>
            {filtrando && <button className="btn" onClick={limpar}>Limpar</button>}
          </div>
        </div>
      </section>

      {loading ? <div className="loading">Carregando…</div> : dia ? (list.length ? <section className="cd-dia" aria-label={periodo(ini, fim)}>{list.map(cartao)}</section>
        : <Empty title={filtrando ? "Nada com esses filtros neste dia." : "Sem conteúdo neste dia."} action={filtrando ? <button className="btn" onClick={limpar}>Ver tudo</button> : undefined}>Use as setas para ver outros dias.</Empty>)
      : <section className="cd-semana">
        {dias.map((d) => {
          const doDia = list.filter((p) => p.data === d), nome = DIAS[parseDay(d).getDay()];
          return (
            <div key={d} className="cd-col" data-hoje={d === hoje} data-vazio={!doDia.length}>
              <button className="cd-data" aria-label={`Abrir ${nome}, ${fmtDay(d)}`} onClick={() => { setView("dia"); setData(d); }}>
                <span>{nome}</span><b>{d.slice(8)}</b>{d === hoje ? <em>Hoje</em> : !!doDia.length && <small>{plural(doDia.length, "post", "posts")}</small>}</button>
              {doDia.length ? <div className="cd-posts">{doDia.map(cartao)}</div> : <p>Sem conteúdo</p>}
            </div>);
        })}
      </section>}

      <div className="row small muted" style={{ justifyContent: "space-between" }}><span><b style={{ color: "var(--text)" }}>{plural(list.length, "conteúdo", "conteúdos")}</b> · {periodo(ini, fim)}</span><span>Horários em Brasília · GMT−3</span></div>
      </div>
    </main>
  );
}
