import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { Copy, ExternalLink, RefreshCw, Unplug } from "lucide-react";
import { patchDoc } from "@/lib/db";
import { sb } from "@/lib/supabase";
import { atualizarNumeros, conectarMeta, desconectarMeta, EVENTO_META, useMetaConexoes, useMetaNumeros, type MetaConexao, type MetaDia, type ViaMeta } from "@/lib/meta";
import MetaEscolha from "@/components/MetaEscolha";
import { Facebook, Instagram } from "@/components/RedeIcone";
import { useExecucoes } from "@/lib/hooks";
import { fmtDateTime, fmtNum } from "@/lib/format";
import type { Cliente, Rede } from "@/lib/types";
import AgentButton from "@/components/AgentButton";
import { Avatar, Confirm, Empty, Field, Modal, errMsg, useToast } from "@/components/ui";
import { useCliente } from "./ClientLayout";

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
    <>
      <div className="grid g2">
        <ContasMeta clienteId={c.id} />
        <section className="card">
          <p className="eb">META INSIGHTS · MÉTRICAS E RELATÓRIOS</p><h2 className="h2">Relatórios do Analista</h2>
          <span className="small muted">O Analista compara períodos completos com a meta do contrato e recomenda ajustes. {temConta ? "Ele recebe os números das contas conectadas (alcance, interações, seguidores e os posts do período)." : "Sem contas conectadas, ele trabalha com o que estiver registrado no projeto."}</span>
          <div className="row nowrap"><select className="sel" aria-label="Período" value={periodo} onChange={(e) => setPeriodo(e.target.value)}><option value="7">Últimos 7 dias completos</option><option value="14">Últimos 14 dias completos</option><option value="28">Últimos 28 dias completos</option></select>
            <AgentButton agente="analista" acao="analisar_resultados" clienteId={c.id} entrada={() => ({ periodo_dias: Number(periodo), meta_leads_mes: c.meta?.metaLeadsMes, ...(temConta ? {} : { aviso: "Sem métricas conectadas: diga claramente o que falta medir." }) })}>Gerar relatório</AgentButton></div>
          {relatorios.map((e) => <button key={e.id} className="list-row" style={{ border: 0, borderTop: "1px solid var(--line-2)", background: "none", textAlign: "left", cursor: "pointer" }} onClick={() => setAberto(String((e.saida as { resultado?: string }).resultado ?? ""))}><b className="grow">{String((e.saida as { titulo?: string }).titulo ?? "Relatório")}</b><span className="small muted">{fmtDateTime(e.criado_em)}</span></button>)}
          {!relatorios.length && <Empty title="Os relatórios gerados para este cliente aparecem aqui." />}
        </section>
      </div>
      {temConta && <NumerosMeta clienteId={c.id} conexoes={conexoes.filter((m) => m.status !== "desconectada")} />}
      <section className="card">
        <div className="row"><div className="grow"><p className="eb">ONDE A MARCA ENCONTRA O MUNDO</p><h2 className="h2">Redes sociais.</h2><span className="small muted">Mantenha os links de perfil usados pela equipe e pelos agentes.</span></div><button className="btn dark" onClick={salvar}>Salvar perfis</button></div>
        <div className="grid g5">{REDES.map(([k, n, ph]) => <Field key={k} label={n} hint="Perfil cadastrado manualmente"><input className="in" value={r[k] ?? ""} onChange={(e) => setR({ ...r, [k]: e.target.value })} placeholder={ph} /></Field>)}</div>
        <span className="small muted">Estes links são só referência. Conta conectada é a de cima; a publicação automática chega numa próxima etapa, por enquanto organize as datas com programação manual.</span>
      </section>
      {aberto !== null && <Modal size="mid" title="Relatório do Analista" onClose={() => setAberto(null)}><div className="md">{aberto}</div></Modal>}
    </>
  );
}

const fmtVence = (iso?: string) => {
  if (!iso) return "";
  const dias = Math.ceil((new Date(iso).getTime() - Date.now()) / 864e5);
  return dias <= 0 ? " · venceu" : dias <= 10 ? ` · vence em ${dias} dia${dias === 1 ? "" : "s"}` : "";
};

function ContasMeta({ clienteId }: { clienteId: string }) {
  const toast = useToast();
  const [params] = useSearchParams();
  const [estado, setEstado] = useState<string | null>(params.get("meta"));
  const { conexoes, historico, load } = useMetaConexoes(clienteId);
  const [indo, setIndo] = useState<ViaMeta | null>(null);
  const [sair, setSair] = useState<MetaConexao | null>(null);
  const [portal, setPortal] = useState<string | null | undefined>(undefined);
  const [verHist, setVerHist] = useState(false);
  useEffect(() => { sb.from("portal_acessos").select("token,ativo").eq("cliente_id", clienteId).maybeSingle().then(({ data }) => setPortal(data?.ativo ? data.token : null)); }, [clienteId]);
  const ativas = conexoes.filter((m) => m.status !== "desconectada");
  const ir = async (via: ViaMeta) => {
    setIndo(via);
    try { await conectarMeta(clienteId, via, `/clientes/${clienteId}/redes`); }
    catch (e) { toast(errMsg(e).includes("sem_permissao") ? "Você precisa poder editar clientes para conectar contas." : errMsg(e)); setIndo(null); }
  };
  const copiarLink = async () => {
    if (!portal) { toast("Ative o portal do cliente primeiro (botão Portal no topo do cliente)."); return; }
    const link = `${location.origin}/conectar/${portal}`;
    try { await navigator.clipboard.writeText(link); toast("Link copiado. Envie ao cliente para ele conectar as contas."); } catch { toast(link); }
  };
  return (
    <section className="card">
      <p className="eb">META · INTEGRAÇÕES</p><h2 className="h2">Contas conectadas</h2>
      <span className="small muted">Conecte a página do Facebook e o Instagram deste cliente. É o que libera métricas reais para o Analista e, depois, a publicação dos posts aprovados.</span>
      {ativas.map((m) => (
        <div key={m.id} className="row nowrap" style={{ background: m.status === "ativa" ? "var(--soft)" : "#fff8e8", borderRadius: 12, padding: 10 }}>
          <Avatar name={m.usuario || m.nome} photo={m.foto_url} size={32} />
          <div className="grow"><b>{m.rede === "instagram" ? <Instagram size={14} /> : <Facebook size={14} />} {m.usuario ? `@${m.usuario}` : m.nome}</b>
            <div className="small muted">{m.status === "ativa" ? "Conectada" : m.status === "expirada" ? "Conexão venceu: conecte de novo" : "Com erro: conecte de novo"} · via {m.via === "facebook" ? "Facebook" : "Instagram"}{m.pelo_cliente ? " pelo cliente" : ""}{m.status === "ativa" ? fmtVence(m.token_expira_em) : ""}</div></div>
          <button className="btn sm" title="Desconectar" onClick={() => setSair(m)}><Unplug size={14} /></button>
        </div>
      ))}
      {!ativas.length && <div className="row" style={{ background: "#fff8e8", borderRadius: 12, padding: 10 }}><b className="grow">Nenhuma conta conectada <span className="small" style={{ fontWeight: 400, color: "var(--amber-ink)" }}>· publicação manual e relatórios sem números reais</span></b></div>}
      <div className="row">
        <button className="btn sm" disabled={!!indo} onClick={() => ir("facebook")}><Facebook size={14} />{indo === "facebook" ? "Abrindo…" : "Via Facebook"}</button>
        <button className="btn sm" disabled title="A Meta mudou o login só pelo Instagram para apps novos; estamos adaptando."><Instagram size={14} />Via Instagram · em breve</button>
        <span className="grow" />
        <button className="btn sm" disabled={portal === undefined} onClick={copiarLink}><Copy size={14} />Link para o cliente conectar</button>
      </div>
      <span className="small muted"><b>Via Facebook</b>: entra quem administra a página (traz a página e o Instagram ligado a ela). <b>Via Instagram</b> (em breve): para contas profissionais sem página. Enquanto a Meta não aprova o app, só funciona com contas de quem tem papel no app da Spectra.</span>
      <button className="btn sm" style={{ alignSelf: "flex-start" }} onClick={() => setVerHist((v) => !v)}>{verHist ? "Esconder histórico" : `Histórico de conexões (${historico.length})`}</button>
      {verHist && (historico.length ? historico.map((h) => (
        <div key={h.id} className="row small" style={{ borderTop: "1px solid var(--line-2)", paddingTop: 6 }}>
          <b>{EVENTO_META[h.evento] ?? h.evento}</b><span className="grow">{h.rede === "instagram" ? "Instagram" : h.rede === "facebook" ? "Facebook" : ""} {h.conta ? `· ${h.rede === "instagram" ? "@" : ""}${h.conta}` : ""}{h.detalhe ? ` · ${h.detalhe}` : ""}{h.pelo_cliente ? " · pelo cliente" : ""}</span>
          <span className="muted">{fmtDateTime(h.em)}</span>
        </div>)) : <Empty title="Nenhum registro ainda." />)}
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
  return (
    <div style={{ background: "var(--soft)", borderRadius: 12, padding: "10px 12px", display: "flex", flexDirection: "column", gap: 2 }}>
      <span className="eb" style={{ fontSize: 10 }}>{titulo}</span>
      <b style={{ fontSize: 22 }}>{fmtN(valor)}</b>
      <span className="small" style={{ color: delta == null ? "var(--muted)" : delta >= 0 ? "var(--ok, #2f7d5b)" : "var(--danger, #b4382f)" }}>
        {delta == null ? (nota ?? "sem comparação ainda") : `${delta >= 0 ? "+" : ""}${delta}% ${nota ?? "vs. 7 dias antes"}`}</span>
    </div>
  );
}

function NumerosMeta({ clienteId, conexoes }: { clienteId: string; conexoes: MetaConexao[] }) {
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
    <section className="card">
      <div className="row"><div className="grow"><p className="eb">META · NÚMEROS DAS CONTAS</p><h2 className="h2">Como as redes estão indo</h2>
        <span className="small muted">Lidos da Meta todo dia às 6h. {ultima ? `Última leitura: ${fmtDateTime(ultima)}.` : "Ainda não houve leitura: clique em Atualizar."} Os números de ontem podem mudar um pouco até a Meta fechar o dia.</span></div>
        <button className="btn sm" disabled={lendo} onClick={atualizar}><RefreshCw size={14} />{lendo ? "Lendo…" : "Atualizar números"}</button></div>
      {conexoes.map((m) => {
        const meus = dias.filter((d) => d.conexao_id === m.id);
        const sem7 = meus.filter((d) => d.dia > d7 && d.dia <= ontem), ant7 = meus.filter((d) => d.dia > d14 && d.dia <= d7);
        const seg = [...meus].reverse().find((d) => d.seguidores != null)?.seguidores ?? null;
        const ult30 = meus.filter((d) => d.dia > dataISO(31));
        const maxAlc = Math.max(1, ...ult30.map((d) => d.alcance ?? 0));
        const minhas = pubs.filter((p) => p.conexao_id === m.id).sort((a, b) => (b.alcance ?? b.curtidas ?? 0) - (a.alcance ?? a.curtidas ?? 0)).slice(0, 5);
        return (
          <div key={m.id} className="col" style={{ gap: 10, borderTop: "1px solid var(--line-2)", paddingTop: 12 }}>
            <div className="row nowrap"><Avatar name={m.usuario || m.nome} photo={m.foto_url} size={28} />
              <b className="grow">{m.rede === "instagram" ? <Instagram size={14} /> : <Facebook size={14} />} {m.usuario ? `@${m.usuario}` : m.nome}</b>
              {m.metricas_erro && (m.metricas_erro.startsWith("Posts não lidos")
                ? <span className="small" style={{ color: "var(--amber-ink)" }} title={m.metricas_erro}>números ok · posts ainda não liberados pela Meta</span>
                : <span className="small" style={{ color: "var(--danger, #b4382f)" }} title={m.metricas_erro}>última leitura com erro</span>)}
              {m.status === "expirada" && <span className="small" style={{ color: "var(--amber-ink)" }}>conexão venceu: conecte de novo</span>}</div>
            {!meus.length ? <span className="small muted">Sem números ainda para esta conta.</span> : <>
              <div className="grid g4" style={{ gap: 8 }}>
                <Numero titulo="Seguidores" valor={seg} nota="total hoje" />
                <Numero titulo="Alcance · 7 dias" valor={soma(sem7, "alcance")} delta={variacao(soma(sem7, "alcance"), soma(ant7, "alcance"))} />
                <Numero titulo="Interações · 7 dias" valor={soma(sem7, "interacoes")} delta={variacao(soma(sem7, "interacoes"), soma(ant7, "interacoes"))} />
                <Numero titulo={m.rede === "instagram" ? "Visitas ao perfil · 7 dias" : "Visitas à página · 7 dias"} valor={soma(sem7, "visitas_perfil")} delta={variacao(soma(sem7, "visitas_perfil"), soma(ant7, "visitas_perfil"))} />
              </div>
              {ult30.some((d) => d.alcance) && <div>
                <span className="small muted">Alcance por dia · últimos 30 dias</span>
                <div className="row nowrap" style={{ alignItems: "flex-end", gap: 2, height: 56, marginTop: 4 }} role="img" aria-label="Alcance por dia nos últimos 30 dias">
                  {ult30.map((d) => <div key={d.dia} title={`${d.dia.split("-").reverse().join("/")}: ${fmtN(d.alcance)}`} style={{ flex: 1, minWidth: 3, height: `${Math.max(3, ((d.alcance ?? 0) / maxAlc) * 100)}%`, background: "var(--violet)", opacity: d.dia === ontem ? 0.55 : 1, borderRadius: 2 }} />)}
                </div></div>}
              {minhas.length > 0 && <div className="col" style={{ gap: 4 }}>
                <span className="small muted">Posts dos últimos 30 dias que mais renderam</span>
                {minhas.map((p) => (
                  <a key={p.id} href={p.link} target="_blank" rel="noreferrer" className="row nowrap small" style={{ color: "var(--text)", textDecoration: "none", borderRadius: 8, padding: "4px 0" }}>
                    {p.miniatura ? <img src={p.miniatura} alt="" style={{ width: 34, height: 34, objectFit: "cover", borderRadius: 6 }} /> : <span style={{ width: 34, height: 34, borderRadius: 6, background: "var(--soft)" }} />}
                    <span className="grow" style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{fmtDateTime(p.publicado_em).split(",")[0]} · {p.legenda?.split("\n")[0] || p.tipo || "Publicação"}</span>
                    <span className="muted" style={{ whiteSpace: "nowrap" }}>{p.alcance != null ? `${fmtN(p.alcance)} alcance · ` : ""}{fmtN(p.curtidas)} curtidas · {fmtN(p.comentarios)} coment.</span>
                    <ExternalLink size={12} />
                  </a>))}
              </div>}
            </>}
          </div>
        );
      })}
    </section>
  );
}
