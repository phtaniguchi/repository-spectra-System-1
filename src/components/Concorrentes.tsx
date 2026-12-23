import { useState } from "react";
import { Link } from "react-router-dom";
import { Check, ExternalLink, Plus, Search } from "lucide-react";
import { patchDoc, recarregar, useDocs } from "@/lib/db";
import { useAprovacoes } from "@/lib/hooks";
import { MAX_CONCORRENTES } from "@/lib/agents";
import { pedirAoEspecialista, STATUS_DEMANDA, useDemandas, useMacs } from "@/lib/especialistas";
import { fmtDateTime } from "@/lib/format";
import { baseDosPosts, CAMPOS_CONCORRENTE as CAMPOS, dadosDoPost, linkSeguro, nomeDoLink, numerosDoPost, vezesDoPost } from "@/lib/estrategia";
import type { Concorrencia, Concorrente, PostDestaque, Promessa } from "@/lib/types";
import { Empty, errMsg, useToast } from "./ui";

function Fonte({ url, children }: { url?: string; children?: string }) {
  const u = linkSeguro(url);
  return u ? <a className="small" href={u} target="_blank" rel="noreferrer noopener" style={{ whiteSpace: "nowrap" }}>{children ?? nomeDoLink(u)} <ExternalLink size={11} aria-hidden="true" /></a> : null;
}
/** "@nome", "nome" ou o link do perfil viram "@nome". Outra coisa não é um perfil. */
const lerInstagram = (v: string) => { const u = v.trim().match(/^(?:https?:\/\/)?(?:www\.)?(?:instagram\.com\/)?@?([\w.]{1,30})\/?(?:\?.*)?$/i)?.[1]; return u ? `@${u.toLowerCase()}` : undefined; };
const comInstagram = (c: Concorrente, v: string): Concorrente => { const { instagram: _antes, ...resto } = c, ig = lerInstagram(v); return ig ? { ...resto, instagram: ig } : resto; };
function CampoInstagram({ nome, valor, onChange }: { nome: string; valor: string; onChange: (v: string) => void }) {
  const ruim = !!valor.trim() && !lerInstagram(valor);
  return <label className="row small" style={{ gap: 6 }}><span className="muted">Instagram</span>
    <input className="in" style={{ width: 220 }} value={valor} onChange={(e) => onChange(e.target.value)} placeholder="@perfil" aria-label={`Instagram de ${nome}`} aria-invalid={ruim} />
    {ruim ? <span style={{ color: "var(--danger)" }}>Use só o @ ou o link do perfil.</span> : !valor.trim() && <span className="muted">Sem o @, o Espião tenta achar sozinho.</span>}</label>;
}
const perfil = (ig?: string) => (ig ? `https://www.instagram.com/${ig.replace(/^@/, "")}/` : undefined);

/** Em Aprovações: a equipe confirma até três concorrentes (e pode acrescentar um que faltou). */
export function EscolherConcorrentes({ lista, valor, onChange, pendente }: { lista: Concorrente[]; valor: Concorrente[]; onChange: (v: Concorrente[]) => void; pendente: boolean }) {
  const [extras, setExtras] = useState<Concorrente[]>([]);
  const [nome, setNome] = useState(""), [onde, setOnde] = useState("");
  const [igs, setIgs] = useState<Record<string, string>>({}); // o @ corrigido pela equipe
  const igDe = (c: Concorrente) => igs[c.nome] ?? c.instagram ?? "";
  const mudarIg = (c: Concorrente, v: string) => { setIgs({ ...igs, [c.nome]: v }); onChange(valor.map((x) => (x.nome === c.nome ? comInstagram(x, v) : x))); };
  const toast = useToast();
  const marcado = (c: Concorrente) => valor.some((x) => x.nome === c.nome);
  const mudar = (c: Concorrente) => {
    if (marcado(c)) onChange(valor.filter((x) => x.nome !== c.nome));
    else if (valor.length >= MAX_CONCORRENTES) toast(`São até ${MAX_CONCORRENTES}. Desmarque um para trocar.`);
    else onChange([...valor, comInstagram(c, igDe(c))]);
  };
  const incluir = () => {
    const n = nome.trim(), o = onde.trim();
    if (!n) return;
    if ([...lista, ...extras].some((x) => x.nome.toLowerCase() === n.toLowerCase())) { toast("Esse nome já está na lista."); return; }
    const ig = o.match(/^(?:(?:https?:\/\/)?(?:www\.)?instagram\.com\/|@)([\w.]{1,30})/i)?.[1];
    const c: Concorrente = { nome: n, ...(ig ? { instagram: `@${ig}` } : o ? { site: /^https?:\/\//i.test(o) ? o : `https://${o}` } : {}) };
    setExtras([...extras, c]); setNome(""); setOnde("");
    if (valor.length < MAX_CONCORRENTES) onChange([...valor, c]);
  };
  return (
    <div className="col" style={{ gap: 8 }}>
      {pendente && <b>Confirme até {MAX_CONCORRENTES} concorrentes para o estudo <span className="muted">({valor.length} de {MAX_CONCORRENTES})</span></b>}
      {[...lista, ...extras].map((c) => (
        <div key={c.nome} className="row nowrap" style={{ background: "#fff", border: `1px solid ${pendente && marcado(c) ? "var(--violet)" : "var(--line)"}`, borderRadius: 12, padding: 12, alignItems: "flex-start" }}>
          {pendente && <input type="checkbox" checked={marcado(c)} onChange={() => mudar(c)} aria-label={`Confirmar ${c.nome}`} style={{ marginTop: 4 }} />}
          <div className="grow col" style={{ gap: 4 }}>
            <div className="row" style={{ gap: 6 }}><b>{c.nome}</b>{c.cidade && <span className="small muted">{c.cidade}</span>}{c.citado && <span className="pill violet">Citado no briefing</span>}</div>
            {c.por_que && <span className="small">{c.por_que}</span>}
            {pendente && <CampoInstagram nome={c.nome} valor={igDe(c)} onChange={(v) => mudarIg(c, v)} />}
            <div className="row" style={{ gap: 12 }}><Fonte url={perfil(pendente ? lerInstagram(igDe(c)) : c.instagram)}>{pendente ? "Abrir perfil" : c.instagram}</Fonte><Fonte url={c.site}>Site</Fonte><Fonte url={c.fonte}>Onde foi visto</Fonte></div>
          </div>
        </div>))}
      {pendente && <div className="row">
        <input className="in" style={{ width: 200 }} value={nome} onChange={(e) => setNome(e.target.value)} placeholder="Faltou alguém? Nome" aria-label="Nome do concorrente" />
        <input className="in" style={{ width: 230 }} value={onde} onChange={(e) => setOnde(e.target.value)} placeholder="@instagram ou site" aria-label="Instagram ou site do concorrente" />
        <button className="btn sm" disabled={!nome.trim()} onClick={incluir}><Plus size={14} />Incluir</button>
      </div>}
    </div>
  );
}

/** Em Aprovações: uma das três promessas passa a guiar os conteúdos. */
export function EscolherPromessa({ id, lista, valor, onChange, pendente }: { id: string; lista: Promessa[]; valor: string; onChange: (v: string) => void; pendente: boolean }) {
  return (
    <fieldset className="col" style={{ gap: 8, border: 0, padding: 0, margin: 0 }}>
      <legend style={{ fontWeight: 700, marginBottom: 8 }}>{pendente ? "Escolha a promessa que vai guiar os conteúdos" : "Promessas propostas"}</legend>
      {lista.map((p) => (
        <label key={p.texto} className="row nowrap" style={{ background: "#fff", border: `1px solid ${valor === p.texto ? "var(--violet)" : "var(--line)"}`, borderRadius: 12, padding: 12, alignItems: "flex-start", cursor: pendente ? "pointer" : undefined }}>
          {pendente && <input type="radio" name={`promessa-${id}`} checked={valor === p.texto} onChange={() => onChange(p.texto)} style={{ marginTop: 4 }} />}
          <span className="col" style={{ gap: 4 }}><b>{p.texto}</b>{p.por_que && <span className="small muted">{p.por_que}</span>}</span>
        </label>))}
    </fieldset>
  );
}

function CartaoPost({ x }: { x: PostDestaque }) {
  return (
    <div className="card soft col" style={{ padding: 14, gap: 6 }}>
      <div className="row small muted" style={{ gap: 6 }}>{dadosDoPost(x)}{x.vezes && <span className="pill ok">{vezesDoPost(x)}</span>}</div>
      <b>{x.tema}</b>
      {x.gancho && <span className="small"><b>Gancho:</b> {x.gancho}</span>}
      {x.por_que && <span className="small"><b>Por que deve ter funcionado:</b> {x.por_que}</span>}
      {x.ideia && <span className="small"><b>Ideia para o cliente:</b> {x.ideia}</span>}
      <div className="row small muted" style={{ gap: 8 }}><span>{numerosDoPost(x)}</span><Fonte url={x.link}>Abrir</Fonte></div>
    </div>);
}
const ABERTAS = ["na_fila", "em_producao", "aguardando_cota"];

/** No Onboarding, parte 1 da etapa 04: em que pé está a pesquisa e o estudo pronto, com a fonte de cada conclusão. */
export default function Concorrentes({ clienteId }: { clienteId: string }) {
  const { items: docs } = useDocs<Concorrencia>("analises", [["clienteId", clienteId]]);
  const { rows: demandas } = useDemandas(clienteId);
  const { rows: aprovs } = useAprovacoes();
  const { online } = useMacs();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const d = docs.find((x) => x.concorrencia), e = d?.estudo;
  const pesquisas = demandas.filter((x) => x.agente_id === "espiao" && x.status !== "cancelada");
  const ultima = pesquisas[0], andando = pesquisas.find((x) => ABERTAS.includes(x.status));
  const confirmar = aprovs.some((a) => a.tipo === "sugerir_concorrentes" && a.status === "pendente" && a.cliente_id === clienteId);
  const [igs, setIgs] = useState<string[] | null>(null); // corrigindo o @ dos confirmados
  // Gravar com data nova já pede o estudo de novo: quem pede é o banco.
  const salvarIgs = async () => {
    if (!d?.confirmados || !igs) return;
    setBusy(true);
    try {
      await patchDoc("analises", `${clienteId}-concorrentes`, { confirmados: d.confirmados.map((c, i) => comInstagram(c, igs[i] ?? "")), confirmadosEm: new Date().toISOString() });
      setIgs(null); toast("Instagram salvo. O estudo vai ser refeito.");
    } catch (x) { toast(errMsg(x)); } finally { setBusy(false); recarregar("analises", "demandas"); }
  };
  const pedir = async (tipo: "sugerir_concorrentes" | "estudar_concorrentes") => {
    setBusy(true);
    try {
      await pedirAoEspecialista({ agente_id: "espiao", cliente_id: clienteId, tipo, prioridade: "normal", titulo: tipo === "sugerir_concorrentes" ? "Concorrentes para confirmar" : "Estudo dos concorrentes",
        instrucoes: tipo === "sugerir_concorrentes" ? "Encontre os concorrentes citados no briefing e sugira outros do mesmo segmento e região." : "Estude de novo os concorrentes confirmados e mostre o que mudou." });
      toast(online.length ? "Pesquisa pedida. Começa em alguns minutos." : "Pesquisa na fila. Começa quando o Mac do Pedro ligar.");
    } catch (x) { toast(errMsg(x)); } finally { setBusy(false); }
  };
  return (
    <div className="col" style={{ gap: 14 }} id="concorrentes">
      <div className="row"><div className="grow" style={{ flex: "1 1 260px" }}><h3 className="h2">Pesquisa: concorrentes, mercado e nicho</h3>
        <p className="small muted" style={{ margin: 0 }}>O que os concorrentes fazem, o que deu certo para eles, o que ninguém faz e para onde o mercado vai. É interno: o cliente não vê.</p></div>
        {!andando && !confirmar && <button className="btn" disabled={busy} onClick={() => pedir("sugerir_concorrentes")}><Search size={16} />{d?.confirmados?.length ? "Trocar concorrentes" : "Procurar concorrentes"}</button>}
        {!andando && !!d?.confirmados?.length && <button className="btn" disabled={busy} onClick={() => pedir("estudar_concorrentes")}>{e ? "Atualizar estudo" : "Estudar agora"}</button>}
      </div>
      {confirmar && <div className="row" style={{ background: "#fff8e8", borderRadius: 12, padding: 12 }}><span className="grow small"><b>Falta confirmar os concorrentes.</b> O estudo começa depois disso.</span><Link className="btn sm primary" to={`/aprovacoes?cliente=${clienteId}`}>Confirmar em Aprovações</Link></div>}
      {andando && <div className="row small" style={{ background: "var(--violet-soft)", borderRadius: 12, padding: 12, color: "var(--violet-dark)" }}><b>{andando.tipo === "sugerir_concorrentes" ? "Procurando concorrentes" : "Estudando os concorrentes"}</b><span className="pill">{STATUS_DEMANDA[andando.status][0]}</span></div>}
      {!andando && ultima?.status === "erro" && <div className="small" style={{ background: "var(--danger-soft)", borderRadius: 12, padding: 12 }}><b>A última pesquisa não deu certo.</b> {ultima.erro} Você pode pedir de novo.</div>}
      {!!d?.confirmados?.length && (igs ? <div className="col" style={{ background: "var(--soft)", borderRadius: 12, padding: 12, gap: 10 }}>
        {d.confirmados.map((c, i) => <div key={c.nome} className="col" style={{ gap: 4 }}><b className="small">{c.nome}</b><CampoInstagram nome={c.nome} valor={igs[i]} onChange={(v) => setIgs(igs.map((x, n) => (n === i ? v : x)))} /></div>)}
        <div className="row"><button className="btn sm primary" disabled={busy || igs.some((v) => v.trim() && !lerInstagram(v))} onClick={salvarIgs}>Salvar e estudar de novo</button><button className="btn sm" onClick={() => setIgs(null)}>Cancelar</button></div>
      </div> : <div className="row small"><b>Confirmados</b>{d.confirmados.map((c) => <span key={c.nome} className="pill"><Check size={11} />{c.nome} · {c.instagram ?? "sem Instagram"}</span>)}
        {!andando && <button className="btn sm ghost" onClick={() => setIgs(d.confirmados!.map((c) => c.instagram ?? e?.concorrentes.find((x) => x.nome === c.nome)?.instagram ?? ""))}>Corrigir Instagram</button>}</div>)}
      {e ? <>
        {d.alerta && <div className="small" style={{ background: "var(--danger-soft)", borderRadius: 12, padding: 12 }}><b>O Revisor pediu atenção neste estudo.</b> {d.checagens?.filter((x) => !x.ok).map((x) => x.nota ?? x.regra).join(" ")} A análise não começou sozinha: confira e gere abaixo se estiver tudo certo.</div>}
        {e.resumo && <p style={{ margin: 0 }}>{e.resumo}</p>}
        {!!e.espaco_livre.length && <div className="col" style={{ background: "#eef7f2", borderRadius: 16, padding: 14, gap: 10 }}><b>O que nenhum deles está fazendo</b>
          {e.espaco_livre.map((x) => <div key={x.texto}><b className="small">{x.texto}</b>{x.base && <div className="small muted">{x.base}</div>}<div className="row" style={{ gap: 10 }}>{x.fontes.map((f) => <Fonte key={f} url={f} />)}</div></div>)}</div>}
        {!!e.mudou.length && <div className="col" style={{ gap: 4 }}><b>O que mudou desde o estudo anterior</b>{e.mudou.map((x) => <span key={x.texto} className="small">{x.texto} <Fonte url={x.fonte} /></span>)}</div>}
        {([["Mercado e público", e.mercado], ["Tendências", e.tendencias]] as const).some(([, v]) => v?.length) && <div className="grid g2" style={{ alignItems: "start" }}>
          {([["Mercado e público", e.mercado], ["Tendências", e.tendencias]] as const).map(([t, v]) => !!v?.length && <div key={t} className="card soft col" style={{ padding: 14, gap: 8 }}><b>{t}</b>{v.map((x) => <span key={x.texto} className="small">{x.texto} <Fonte url={x.fonte} /></span>)}</div>)}</div>}
        <div className="col" style={{ gap: 12 }} id="posts-concorrentes">
          <div><b>Posts dos concorrentes que mais deram certo</b><div className="small muted">Pelos números públicos do Instagram. Mostram o que o público da região já responde, não o que copiar.</div></div>
          {e.concorrentes.some((c) => c.posts_lidos != null) ? e.concorrentes.map((c) => <div key={c.nome} className="col" style={{ gap: 8 }}>
            <div className="small"><b>{c.nome}</b> <span className="muted">{c.posts?.length ? baseDosPosts(c) : "Não consegui ler os posts deste Instagram."}</span></div>
            {!!c.posts?.length && <div className="grid g3" style={{ alignItems: "start" }}>{c.posts.map((x) => <CartaoPost key={x.link} x={x} />)}</div>}</div>)
            : <div className="small" style={{ background: "var(--soft)", borderRadius: 12, padding: 12 }}>Este estudo ainda não traz os posts dos concorrentes. Clique em <b>Atualizar estudo</b> para trazer.</div>}
        </div>
        {!!e.conteudos?.length && <div className="col" style={{ gap: 10 }} id="conteudos-nicho">
          <div><b>Melhores conteúdos do nicho</b><div className="small muted">Posts que foram bem acima do normal do próprio perfil. Servem de ponto de partida para o calendário, não para copiar.</div></div>
          <div className="grid g3" style={{ alignItems: "start" }}>{e.conteudos.map((x) => <CartaoPost key={x.link} x={x} />)}</div>
          {!!e.referencias?.length && <span className="small muted">Perfis de referência lidos: {e.referencias.join(", ")}.</span>}
        </div>}
        <div className="grid g3" style={{ alignItems: "start" }}>{e.concorrentes.map((c) => (
          <details key={c.nome} className="card soft" style={{ padding: 14 }}><summary style={{ cursor: "pointer" }}><b>{c.nome}</b></summary>
            <div className="col" style={{ gap: 10, marginTop: 10 }}>
              <div className="row" style={{ gap: 10 }}><Fonte url={perfil(c.instagram)}>{c.instagram}</Fonte><Fonte url={c.site}>Site</Fonte></div>
              {CAMPOS.filter(([k]) => c[k].length).map(([k, n]) => <div key={k}><b className="small">{n}</b>{c[k].map((x) => <div key={x.texto} className="small" style={{ marginTop: 4 }}>{x.texto} <Fonte url={x.fonte} /></div>)}</div>)}
              {!!c.nao_encontrado.length && <div className="small muted"><b>Não encontrado:</b> {c.nao_encontrado.join("; ")}</div>}
            </div></details>))}</div>
        <span className="small muted">Pesquisado em {fmtDateTime(d.estudoEm)}.{e.avisos?.length ? ` ${e.avisos.join(" ")}` : ""}</span>
      </> : !d?.confirmados?.length && !andando && !confirmar && <Empty title="Nenhum concorrente pesquisado ainda.">Quando o briefing é respondido, a pesquisa começa sozinha. Você também pode pedir agora.</Empty>}
    </div>
  );
}
