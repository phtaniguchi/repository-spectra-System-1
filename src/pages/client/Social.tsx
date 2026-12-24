import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { ArrowDownRight, ArrowUpRight, ChartNoAxesColumn, ChevronDown, ChevronRight, FileText, Heart, History, Image, Link2, MessageCircle, RefreshCw, Share2, TriangleAlert, Unplug } from "lucide-react";
import { patchDoc } from "@/lib/db";
import { sb } from "@/lib/supabase";
import { atualizarNumeros, conectarMeta, desconectarMeta, EVENTO_META, useMetaConexoes, useMetaNumeros, type MetaConexao, type MetaDia, type ViaMeta } from "@/lib/meta";
import MetaEscolha from "@/components/MetaEscolha";
import { Facebook, Instagram, REDE_ICONE } from "@/components/RedeIcone";
import { useExecucoes } from "@/lib/hooks";
import { fmtDateTime, fmtNum } from "@/lib/format";
import type { Cliente, Rede } from "@/lib/types";
import AgentButton from "@/components/AgentButton";
import { Avatar, Confirm, Empty, Modal, errMsg, useToast } from "@/components/ui";
import { useCliente } from "./ClientLayout";

/** A cor de cada rede vem de `data-rede` no app.css. */
const REDES: [Rede, string, string][] = [["instagram", "Instagram", "@nomedamarca"], ["facebook", "Facebook", "https://…"], ["tiktok", "TikTok", "@nomedamarca"], ["youtube", "YouTube", "https://…"], ["linkedin", "LinkedIn", "https://…"]];

export default function Social() {
  const { cliente: c } = useCliente();
  const toast = useToast();
  const [r, setR] = useState<Partial<Record<Rede, string>>>(c.redes ?? {});
  const [periodo, setPeriodo] = useState("7");
  const [aberto, setAberto] = useState<string | null>(null);
  const { rows } = useExecucoes(500);
  const { conexoes } = useMetaConexoes(c.id);
  const temConta = conexoes.some((m) => m.status === "ativa");
  const relatorios = rows.filter((e) => e.cliente_id === c.id && e.acao === "analisar_resultados" && e.saida);
  const salvar = async () => { try { await patchDoc<Cliente>("clientes", c.id, { redes: r }); toast("Perfis salvos."); } catch (e) { toast(errMsg(e)); } };
  return (
    <div className="ct">
      <ContasMeta clienteId={c.id} nome={c.nome} />
      {temConta && <NumerosMeta clienteId={c.id} conexoes={conexoes.filter((m) => m.status !== "desconectada")} />}
      <section className="card tk-caixa rs-caixa">
        <header><i><FileText size={22} aria-hidden="true" /></i>
          <div><h3>Relatórios do Analista</h3><p>Compara períodos completos com a meta do contrato e recomenda ajustes. {temConta ? "Usa os números das contas conectadas: alcance, interações, seguidores e posts." : "Sem contas conectadas, ele trabalha com o que estiver registrado no projeto."}</p></div></header>
        <div className="rs-pedir">
          <div className="seg" role="group" aria-label="Período do relatório">{["7", "14", "28"].map((d) => <button key={d} aria-pressed={periodo === d} onClick={() => setPeriodo(d)}>{d} dias</button>)}</div>
          <span>Últimos {periodo} dias completos</span>
          <AgentButton agente="analista" acao="analisar_resultados" clienteId={c.id} entrada={() => ({ periodo_dias: Number(periodo), meta_leads_mes: c.meta?.metaLeadsMes, ...(temConta ? {} : { aviso: "Sem métricas conectadas: diga claramente o que falta medir." }) })}>Gerar relatório</AgentButton></div>
        {relatorios.length ? <ul>{relatorios.map((e) => <li key={e.id}><button onClick={() => setAberto(String((e.saida as { resultado?: string }).resultado ?? ""))}><FileText size={18} aria-hidden="true" /><span><b>{String((e.saida as { titulo?: string }).titulo ?? "Relatório")}</b><small>{fmtDateTime(e.criado_em)}</small></span><ChevronRight size={18} aria-hidden="true" /></button></li>)}</ul>
          : <Empty title="Nenhum relatório ainda">Os relatórios gerados para este cliente aparecem aqui.</Empty>}
      </section>
      <section className="card tk-caixa rs-caixa">
        <header><i><Link2 size={22} aria-hidden="true" /></i>
          <div><h3>Perfis da marca</h3><p>Links de referência para a equipe e os agentes. Os números e a publicação vêm das contas conectadas.</p></div>
          <button className="btn primary" onClick={salvar}>Salvar perfis</button></header>
        <div className="rs-perfis">{REDES.map(([k, n, ph]) => { const Ic = REDE_ICONE[k]; return (
          <label key={k} data-rede={k}><i><Ic size={20} /></i><span>{n}<input className="in" value={r[k] ?? ""} onChange={(e) => setR({ ...r, [k]: e.target.value })} placeholder={ph} /></span></label>); })}</div>
      </section>
      {aberto !== null && <Modal size="mid" title="Relatório do Analista" onClose={() => setAberto(null)}><div className="md">{aberto}</div></Modal>}
    </div>
  );
}

const fmtVence = (iso?: string) => {
  if (!iso) return "";
  const dias = Math.ceil((new Date(iso).getTime() - Date.now()) / 864e5);
  return dias <= 0 ? " · venceu" : dias <= 10 ? ` · vence em ${dias} dia${dias === 1 ? "" : "s"}` : "";
};

export function ContasMeta({ clienteId, nome, demo }: { clienteId: string; nome: string; /** Acesso de demonstração: sem link do portal. */ demo?: boolean }) {
  const toast = useToast();
  const [params] = useSearchParams();
  const [estado, setEstado] = useState<string | null>(params.get("meta"));
  const { conexoes, historico, carregando, load } = useMetaConexoes(clienteId);
  const [indo, setIndo] = useState<ViaMeta | null>(null);
  const [sair, setSair] = useState<MetaConexao | null>(null);
  const [portal, setPortal] = useState<string | null | undefined>(undefined);
  const [verHist, setVerHist] = useState(false);
  useEffect(() => { if (demo) return; sb.from("portal_acessos").select("token,ativo").eq("cliente_id", clienteId).maybeSingle().then(({ data }) => setPortal(data?.ativo ? data.token : null)); }, [clienteId, demo]);
  const ativas = conexoes.filter((m) => m.status !== "desconectada");
  const ir = async (via: ViaMeta) => {
    setIndo(via);
    try { await conectarMeta(clienteId, via, demo ? "/redes" : `/clientes/${clienteId}/redes`); }
    catch (e) { toast(errMsg(e).includes("sem_permissao") ? "Você precisa poder editar clientes para conectar contas." : errMsg(e)); setIndo(null); }
  };
  const copiarLink = async () => {
    if (!portal) { toast("Ative o portal do cliente primeiro (botão Portal no topo do cliente)."); return; }
    const link = `${location.origin}/conectar/${portal}`;
    try { await navigator.clipboard.writeText(link); toast("Link copiado. Envie ao cliente para ele conectar as contas."); } catch { toast(link); }
  };
  return (
    <section className="card ct-topo">
      <div className="mu-hero"><span className="et-ic"><Share2 size={28} aria-hidden="true" /></span>
        <div><p className="eb">ONDE A MARCA ENCONTRA O MUNDO</p><h2>Redes sociais de {nome}</h2><p>As contas conectadas trazem os números reais para o Analista e publicam os posts aprovados.</p></div></div>
      {!!ativas.length && <div className="rs-contas">{ativas.map((m) => {
        const Ic = REDE_ICONE[m.rede], ok = m.status === "ativa", vence = ok ? fmtVence(m.token_expira_em) : "";
        return (
          <article key={m.id} data-rede={m.rede} data-ok={ok}>
            <span className="rs-foto"><Avatar name={m.usuario || m.nome} photo={m.foto_url} size={52} color="var(--c)" /><i><Ic size={14} /></i></span>
            <div><b>{m.usuario ? `@${m.usuario}` : m.nome}</b>
              <span className="rs-sit">{ok ? <i /> : <TriangleAlert size={14} aria-hidden="true" />}{ok ? `Conectada${vence}` : m.status === "expirada" ? "Conexão venceu: conecte de novo" : "Com erro: conecte de novo"}</span>
              <small>via {m.via === "facebook" ? "Facebook" : "Instagram"}{m.pelo_cliente ? ", pelo cliente" : ""}</small></div>
            <button className="cerebro-lixo" title="Desconectar" aria-label={`Desconectar ${m.usuario ? "@" + m.usuario : m.nome}`} onClick={() => setSair(m)}><Unplug size={17} /></button>
          </article>);
      })}</div>}
      {!ativas.length && (carregando ? <span className="small muted">Carregando as contas…</span> : <div className="ct-aviso"><i><TriangleAlert size={20} aria-hidden="true" /></i><span>Nenhuma conta conectada. Por enquanto a publicação é manual e os relatórios saem sem números reais.</span></div>)}
      <div className="mu-criar rs-ligar" role="group" aria-label="Conectar contas">
        <button data-rede="facebook" disabled={!!indo} onClick={() => ir("facebook")}><i><Facebook size={20} /></i><span><b>{indo === "facebook" ? "Abrindo…" : "Conectar pelo Facebook"}</b><small>Traz a página e o Instagram ligado a ela</small></span></button>
        {!demo && <button data-rede="link" disabled={portal === undefined} onClick={copiarLink}><i><Link2 size={20} aria-hidden="true" /></i><span><b>Copiar link para o cliente</b><small>Ele mesmo conecta as contas dele</small></span></button>}
        <button data-rede="breve" disabled title="A Meta mudou o login só pelo Instagram para apps novos; estamos adaptando."><i><Instagram size={20} /></i><span><b>Conectar pelo Instagram</b><small>Em breve, para perfis sem página</small></span></button>
      </div>
      <div className="rs-pe"><span>Pelo Facebook, entra quem administra a página. Enquanto a Meta não aprova o app, só funciona com contas de quem tem papel no app da Spectra.</span>
        <button className="btn sm" aria-expanded={verHist} onClick={() => setVerHist((v) => !v)}><History size={15} aria-hidden="true" />Histórico de conexões ({historico.length})<ChevronDown size={15} aria-hidden="true" /></button></div>
      {verHist && (historico.length ? <ul className="rs-hist">{historico.map((h) => (
        <li key={h.id}><b>{EVENTO_META[h.evento] ?? h.evento}</b><span>{[h.rede === "instagram" ? "Instagram" : h.rede === "facebook" ? "Facebook" : "", h.conta ? `${h.rede === "instagram" ? "@" : ""}${h.conta}` : "", h.detalhe, h.pelo_cliente ? "pelo cliente" : ""].filter(Boolean).join(" · ")}</span><time>{fmtDateTime(h.em)}</time></li>))}</ul> : <Empty title="Nenhum registro ainda." />)}
      {estado && <MetaEscolha estado={estado} onFim={() => { setEstado(null); setIndo(null); load(); }} />}
      {sair && <Confirm danger yes="Desconectar" text={`Desconectar ${sair.usuario ? "@" + sair.usuario : sair.nome}? A chave de acesso é apagada na hora; para voltar, conecte de novo.`}
        onNo={() => setSair(null)} onYes={async () => { try { await desconectarMeta(sair.id); toast("Conta desconectada."); } catch (e) { toast(errMsg(e)); } setSair(null); }} />}
    </section>
  );
}

// ---------- Números das contas conectadas ----------
const soma = (xs: MetaDia[], k: keyof MetaDia) => { const v = xs.map((x) => x[k]).filter((x): x is number => typeof x === "number"); return v.length ? v.reduce((a, b) => a + b, 0) : null; };
const dataISO = (diasAtras: number) => new Date(Date.now() - 3 * 3600e3 - diasAtras * 864e5).toISOString().slice(0, 10);
const variacao = (agora: number | null, antes: number | null) => agora == null || !antes ? null : Math.round(((agora - antes) / antes) * 100);
const fmtN = (v: number | null | undefined) => v == null ? "—" : fmtNum(v);

function Numero({ titulo, valor, delta, nota }: { titulo: string; valor: number | null; delta?: number | null; nota?: string }) {
  const Seta = (delta ?? 0) >= 0 ? ArrowUpRight : ArrowDownRight;
  return (
    <div className="rs-num"><span>{titulo}</span><b>{fmtN(valor)}</b>
      {delta == null ? <small>{nota ?? "sem comparação ainda"}</small>
        : <small><em data-sobe={delta >= 0}><Seta size={14} aria-hidden="true" />{delta >= 0 ? "+" : ""}{delta}%</em> vs. 7 dias antes</small>}
    </div>
  );
}

const diaMes = (d: string) => d.slice(5).split("-").reverse().join("/");

/** Alcance por dia. O título mostra o melhor dia e, ao passar o mouse ou tocar numa barra, o número daquele dia. */
function Alcance({ dias, ontem }: { dias: MetaDia[]; ontem: string }) {
  const [foco, setFoco] = useState<string | null>(null);
  const melhor = dias.reduce((a, d) => (d.alcance ?? 0) > (a.alcance ?? 0) ? d : a, dias[0]);
  const max = Math.max(1, melhor.alcance ?? 0), d = dias.find((x) => x.dia === foco);
  return (
    <div className="rs-quadro">
      <header><h4>Alcance por dia</h4><span aria-hidden="true">{d ? <>{diaMes(d.dia)}: <b>{fmtN(d.alcance)}</b>{d.dia === ontem && " (pode mudar)"}</> : <>Melhor dia, {diaMes(melhor.dia)}: <b>{fmtN(melhor.alcance)}</b></>}</span></header>
      <div className="rs-barras" role="img" aria-label={`Alcance por dia nos últimos 30 dias. Melhor dia: ${diaMes(melhor.dia)}, com ${fmtN(melhor.alcance)}.`} onMouseLeave={() => setFoco(null)}>
        {dias.map((x) => <div key={x.dia} data-foco={foco === x.dia} data-ontem={x.dia === ontem} onMouseEnter={() => setFoco(x.dia)} onClick={() => setFoco(x.dia)}><i style={{ height: `${Math.max(2, ((x.alcance ?? 0) / max) * 100)}%` }} /></div>)}
      </div>
      <footer><span>{diaMes(dias[0].dia)}</span><span>{diaMes(dias[dias.length - 1].dia)}</span></footer>
    </div>
  );
}

export function NumerosMeta({ clienteId, conexoes }: { clienteId: string; conexoes: MetaConexao[] }) {
  const toast = useToast();
  const { dias, pubs, load } = useMetaNumeros(clienteId);
  const [lendo, setLendo] = useState(false);
  const atualizar = async () => {
    setLendo(true);
    try {
      const r = await atualizarNumeros(clienteId);
      const erros = r.contas.filter((x) => x.erro);
      toast(erros.length ? `Não deu para ler ${erros.map((x) => x.conta).join(", ")}: ${erros[0].erro}` : "Números atualizados.");
      await load();
    } catch (e) { toast(errMsg(e)); }
    setLendo(false);
  };
  const ultima = conexoes.map((m) => m.metricas_em).filter(Boolean).sort().pop();
  const ontem = dataISO(1), d7 = dataISO(7), d14 = dataISO(14);
  return (
    <>
      <div className="rs-tit"><i><ChartNoAxesColumn size={22} aria-hidden="true" /></i>
        <div><h3>Como as redes estão indo</h3><p>Lidos da Meta todo dia às 6h. {ultima ? `Última leitura: ${fmtDateTime(ultima)}.` : "Ainda não houve leitura: clique em Atualizar."} Os números de ontem podem mudar um pouco até a Meta fechar o dia.</p></div>
        <button className="btn" disabled={lendo} onClick={atualizar}><RefreshCw size={16} className={lendo ? "spin" : undefined} aria-hidden="true" />{lendo ? "Lendo…" : "Atualizar números"}</button></div>
      {conexoes.map((m) => {
        const meus = dias.filter((d) => d.conexao_id === m.id);
        const sem7 = meus.filter((d) => d.dia > d7 && d.dia <= ontem), ant7 = meus.filter((d) => d.dia > d14 && d.dia <= d7);
        const seg = [...meus].reverse().find((d) => d.seguidores != null)?.seguidores ?? null;
        const ult30 = meus.filter((d) => d.dia > dataISO(31));
        const minhas = pubs.filter((p) => p.conexao_id === m.id).sort((a, b) => (b.alcance ?? b.curtidas ?? 0) - (a.alcance ?? a.curtidas ?? 0)).slice(0, 5);
        const Ic = REDE_ICONE[m.rede];
        return (
          <section key={m.id} className="card rs-conta" data-rede={m.rede}>
            <header><i><Ic size={20} /></i><div><h3>{m.usuario ? `@${m.usuario}` : m.nome}</h3>{!meus.length && <p>Sem números ainda para esta conta.</p>}</div>
              {m.metricas_erro && (m.metricas_erro.startsWith("Posts não lidos")
                ? <span className="pill warn" title={m.metricas_erro}>números ok · posts ainda não liberados pela Meta</span>
                : <span className="pill bad" title={m.metricas_erro}>última leitura com erro</span>)}
              {m.status === "expirada" && <span className="pill warn"><TriangleAlert size={13} aria-hidden="true" />conexão venceu: conecte de novo</span>}</header>
            {!!meus.length && <>
              <div className="rs-nums">
                <Numero titulo="Seguidores" valor={seg} nota="total hoje" />
                <Numero titulo="Alcance em 7 dias" valor={soma(sem7, "alcance")} delta={variacao(soma(sem7, "alcance"), soma(ant7, "alcance"))} />
                <Numero titulo="Interações em 7 dias" valor={soma(sem7, "interacoes")} delta={variacao(soma(sem7, "interacoes"), soma(ant7, "interacoes"))} />
                <Numero titulo={m.rede === "instagram" ? "Visitas ao perfil em 7 dias" : "Visitas à página em 7 dias"} valor={soma(sem7, "visitas_perfil")} delta={variacao(soma(sem7, "visitas_perfil"), soma(ant7, "visitas_perfil"))} />
              </div>
              {ult30.some((d) => d.alcance) && <Alcance dias={ult30} ontem={ontem} />}
              {minhas.length > 0 && <div className="rs-quadro">
                <header><h4>Posts que mais renderam</h4><span>últimos 30 dias</span></header>
                <ol className="rs-posts">{minhas.map((p) => (
                  <li key={p.id}><a href={p.link} target="_blank" rel="noreferrer">
                    {p.miniatura ? <img src={p.miniatura} alt="" loading="lazy" /> : <span className="rs-sem"><Image size={20} aria-hidden="true" /></span>}
                    <span className="rs-leg"><b>{p.legenda?.split("\n")[0] || p.tipo || "Publicação"}</b><small>{fmtDateTime(p.publicado_em).split(",")[0]}</small></span>
                    {p.alcance != null && <span className="rs-alc"><b>{fmtN(p.alcance)}</b><small>alcance</small></span>}
                    <span className="rs-reacoes"><span title="Curtidas"><Heart size={14} aria-hidden="true" />{fmtN(p.curtidas)}<span className="sr"> curtidas</span></span><span title="Comentários"><MessageCircle size={14} aria-hidden="true" />{fmtN(p.comentarios)}<span className="sr"> comentários</span></span></span>
                    <ArrowUpRight className="rs-ir" size={16} aria-hidden="true" />
                  </a></li>))}</ol>
              </div>}
            </>}
          </section>
        );
      })}
    </>
  );
}
