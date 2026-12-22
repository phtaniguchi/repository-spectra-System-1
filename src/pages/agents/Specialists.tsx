import { useEffect, useState } from "react";
import Anexos from "@/components/Anexos";
import { anexosDe } from "@/lib/anexos";
import { Link, useSearchParams } from "react-router-dom";
import { Copy, KeyRound, Laptop, RotateCcw, Send, X } from "lucide-react";
import { sb } from "@/lib/supabase";
import { useAuth } from "@/lib/auth";
import { useAgentes, useClientes } from "@/lib/hooks";
import { ACOES } from "@/lib/agents";
import { ESPECIALISTAS, STATUS_DEMANDA, mudarDemanda, useDemandas, useMacs } from "@/lib/especialistas";
import { recarregar } from "@/lib/db";
import { DIRETOR, cancelavel, corrigirDiretor, respostasDe, responderAoDiretor, saidaDoDiretor } from "@/lib/diretor";
import { nomeAgente } from "@/lib/fila";
import { fmtDateTime, plural } from "@/lib/format";
import type { Demanda, StatusDemanda } from "@/lib/types";
import DirectorRequest from "@/components/DirectorRequest";
import SkillProposals from "./SkillProposals";
import { Avatar, Confirm, Empty, Field, Modal, errMsg, useToast } from "@/components/ui";

type Chave = { id: string; nome: string; ativo: boolean; criado_em: string };

/** Só o administrador: gera a chave do Mac (mostrada uma única vez) e desativa chaves antigas. */
function ChavesMac() {
  const toast = useToast();
  const { macs } = useMacs();
  const [chaves, setChaves] = useState<Chave[]>([]);
  const [nome, setNome] = useState("Mac do Pedro");
  const [nova, setNova] = useState<string | null>(null);
  const [off, setOff] = useState<Chave | null>(null);
  const carregar = () => sb.from("especialistas_chaves").select("id,nome,ativo,criado_em").order("criado_em", { ascending: false })
    .then(({ data }) => setChaves((data ?? []) as Chave[]));
  useEffect(() => { carregar(); }, []);
  const gerar = async () => {
    const { data, error } = await sb.rpc("gerar_chave_especialista", { p_nome: nome });
    if (error) toast(errMsg(error)); else { setNova(data as string); carregar(); }
  };
  const desativar = async (k: Chave) => {
    const { error } = await sb.from("especialistas_chaves").update({ ativo: false }).eq("id", k.id);
    if (error) toast(errMsg(error)); else { toast("Chave desativada. Esse Mac para de pegar pedidos."); carregar(); }
    setOff(null);
  };
  return (
    <section className="card">
      <div className="row nowrap"><KeyRound size={18} color="var(--violet)" /><b className="grow">Chave do Mac</b><span className="pill">só administração</span></div>
      <p className="small muted" style={{ margin: 0 }}>O Mac usa uma chave secreta para pegar pedidos e entregar resultados. Para o Diretor distribuir, ela também lê os nomes dos clientes e a situação dos posts. Não lê a equipe nem o CRM.
        A chave aparece uma única vez; guarde no Keychain do Mac.</p>
      <div className="row"><input className="in" style={{ maxWidth: 260 }} aria-label="Nome do Mac" value={nome} onChange={(e) => setNome(e.target.value)} />
        <button className="btn primary" onClick={gerar}><KeyRound size={16} />Gerar chave</button></div>
      {chaves.length ? chaves.map((k) => {
        const b = macs.find((m) => m.chave_id === k.id);
        return (
          <div key={k.id} className="row nowrap small" style={{ borderTop: "1px solid var(--line-2)", paddingTop: 8 }}>
            <Laptop size={15} /><b className="grow">{k.nome}</b>
            <span className="muted">criada {fmtDateTime(k.criado_em)}{b ? ` · último sinal ${fmtDateTime(b.visto_em)}` : " · nunca conectou"}</span>
            {k.ativo ? <button className="btn sm danger" onClick={() => setOff(k)}>Desativar</button> : <span className="pill">desativada</span>}
          </div>);
      }) : <span className="small muted">Nenhuma chave criada.</span>}
      {nova && (
        <Modal eyebrow="CHAVE DO MAC" title="Guarde esta chave agora." onClose={() => setNova(null)}
          footer={<><span className="grow" /><button className="btn primary" onClick={() => setNova(null)}>Já guardei</button></>}>
          <p className="muted" style={{ margin: 0 }}>Ela não aparece de novo. Se perder, gere outra e desative esta.</p>
          <Field label="Chave secreta"><input className="in" readOnly value={nova} onFocus={(e) => e.target.select()} style={{ fontFamily: "monospace" }} /></Field>
          <button className="btn" style={{ alignSelf: "flex-start" }} onClick={async () => { try { await navigator.clipboard.writeText(nova); toast("Chave copiada."); } catch { toast("Selecione a chave e copie com Cmd+C."); } }}><Copy size={16} />Copiar</button>
        </Modal>
      )}
      {off && <Confirm danger text={`Desativar a chave "${off.nome}"? Esse Mac para de pegar pedidos.`} yes="Desativar" onNo={() => setOff(null)} onYes={() => desativar(off)} />}
    </section>
  );
}

const mudarCom = (toast: (m: string) => void) => async (d: Demanda, s: StatusDemanda, msg: string) => { try { await mudarDemanda(d.id, s); recarregar("demandas"); toast(msg); } catch (e) { toast(errMsg(e)); } };

/** Uma parte do trabalho: quem está com ela, por quê e em que situação. */
function Parte({ d }: { d: Demanda }) {
  const toast = useToast();
  const { rows: agentes } = useAgentes();
  const ag = agentes.find((a) => a.id === d.agente_id);
  const nome = ag?.nome ?? nomeAgente(d.agente_id);
  const [rot, cor] = STATUS_DEMANDA[d.status];
  const [corrigir, setCorrigir] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const mudar = mudarCom(toast);
  const enviar = async () => {
    if (!corrigir?.trim()) return;
    setBusy(true);
    try { await corrigirDiretor(d, nome, corrigir); recarregar("demandas"); toast("O Diretor vai repassar de novo e aprende com a correção."); setCorrigir(null); }
    catch (e) { toast(errMsg(e)); } finally { setBusy(false); }
  };
  return (
    <div className="col" style={{ gap: 6, borderTop: "1px solid var(--line-2)", paddingTop: 10 }}>
      <div className="row nowrap" style={{ alignItems: "flex-start" }}>
        <Avatar name={nome} color={ag?.cor} size={30} square />
        <div className="grow">
          <b>{nome}</b> <span className="small muted">· {ACOES[d.tipo] ?? d.tipo}</span>
          <div className="small">{d.titulo}</div>
          {d.motivo && <div className="small muted">Por quê: {d.motivo}</div>}
          <details className="small muted"><summary style={{ cursor: "pointer" }}>O que foi pedido</summary><p style={{ margin: "4px 0 0", whiteSpace: "pre-wrap" }}>{d.instrucoes}</p></details>
        </div>
        <span className={`pill ${cor}`}>{rot}</span>
      </div>
      <div className="row small muted">
        {d.status === "em_producao" && <span>Trabalhando desde {fmtDateTime(d.pego_em)}{d.tentativas > 1 ? ` · tentativa ${d.tentativas}` : ""}</span>}
        {d.status === "entregue" && <span>Entregue {fmtDateTime(d.entregue_em)} · <Link to="/aprovacoes">ver em Aprovações</Link></span>}
        {d.status === "aguardando_cota" && <span>A assinatura do Claude chegou ao limite. Tenta de novo sozinho em 1 hora; nada é trocado para API paga.</span>}
        {d.status === "erro" && <span style={{ color: "var(--danger)" }}>{d.erro ?? "Deu erro."}</span>}
        <span className="grow" />
        {(d.status === "erro" || d.status === "aguardando_cota") && <button className="btn sm" onClick={() => mudar(d, "na_fila", "De volta na fila.")}><RotateCcw size={14} />Tentar de novo</button>}
        {d.origem_id && corrigir === null && cancelavel(d) && <button className="btn sm ghost" onClick={() => setCorrigir("")}>Mandou para o agente errado</button>}
        {cancelavel(d) && <button className="btn sm ghost" onClick={() => mudar(d, "cancelada", "Cancelado.")}><X size={14} />Cancelar</button>}
      </div>
      {corrigir !== null && <div className="col" style={{ gap: 8 }}>
        <Field label="O que o Diretor deveria ter feito?"><textarea className="ta" style={{ minHeight: 70 }} autoFocus value={corrigir} onChange={(e) => setCorrigir(e.target.value)} placeholder="Ex.: isso é planejamento do mês, não é escrever post." /></Field>
        <div className="row"><button className="btn sm" onClick={() => setCorrigir(null)}>Voltar</button><button className="btn sm primary" disabled={busy || !corrigir.trim()} onClick={enviar}>Devolver ao Diretor</button></div></div>}
    </div>
  );
}

/** Um pedido: o que a equipe disse ao Diretor e as partes que ele repassou. Sem pedido em texto, o repasse foi por regra. */
function Pedido({ d, partes }: { d: Demanda; partes: Demanda[] }) {
  const toast = useToast();
  const { ativos: clientes } = useClientes();
  const [resp, setResp] = useState("");
  const [busy, setBusy] = useState(false);
  const livre = d.agente_id === DIRETOR;
  const cli = clientes.find((c) => c.id === d.cliente_id);
  const s = saidaDoDiretor(d);
  const mudar = mudarCom(toast);
  const responder = async () => {
    setBusy(true);
    try { await responderAoDiretor(d, resp); recarregar("demandas"); toast("Resposta enviada ao Diretor."); setResp(""); }
    catch (e) { toast(errMsg(e)); } finally { setBusy(false); }
  };
  const origem = d.entrada?.playbook ? "Automação" : d.entrada?.automatico ? "Passagem automática" : "Repasse direto do Diretor";
  return (
    <article className="card pedido" style={{ gap: 10 }}>
      <div className="row small muted" style={{ gap: 6 }}><b style={{ color: "var(--text)" }}>{livre ? "Pedido ao Diretor" : origem}</b>· {cli ? <Link to={`/clientes/${cli.id}`}>{cli.nome}</Link> : "Geral"} · {fmtDateTime(d.criado_em)}
        {d.prioridade === "alta" && <span className="pill bad">Alta</span>}</div>
      {livre && <>
        <p style={{ margin: 0, fontSize: 16, whiteSpace: "pre-wrap" }}>{d.instrucoes}</p>
        <Anexos itens={anexosDe(d.entrada)} />
        {respostasDe(d).map((r, i) => <div key={i} className="small muted">{r.pergunta} <b style={{ color: "var(--text)" }}>{r.resposta}</b></div>)}
        {(d.status === "na_fila" || d.status === "em_producao") && <div className="row small muted"><span className="grow">{d.status === "na_fila" ? "O Diretor lê na próxima rodada, em até 5 minutos." : "O Diretor está lendo agora."}</span>
          {d.status === "na_fila" && <button className="btn sm ghost" onClick={() => mudar(d, "cancelada", "Pedido cancelado.")}><X size={14} />Cancelar</button>}</div>}
        {d.status === "aguardando_resposta" && <div className="col" style={{ gap: 8, background: "var(--soft)", borderRadius: 12, padding: 12 }}>
          <b>O Diretor pergunta: {s.pergunta}</b>
          <div className="row nowrap"><input className="in" aria-label="Sua resposta ao Diretor" value={resp} onChange={(e) => setResp(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter" && resp.trim() && !busy) responder(); }} placeholder="Escreva a resposta" />
            <button className="btn primary" disabled={busy || !resp.trim()} onClick={responder}><Send size={15} />Responder</button></div>
          <button className="btn sm ghost" style={{ alignSelf: "flex-start" }} onClick={() => mudar(d, "cancelada", "Pedido cancelado.")}>Cancelar o pedido</button></div>}
        {d.status === "entregue" && s.resumo && <div className="small"><b>Diretor:</b> {s.resumo}</div>}
        {d.status === "entregue" && s.aviso && <div className="small" style={{ color: "var(--amber-ink)" }}>{s.aviso}</div>}
        {d.status === "entregue" && !!s.memorias?.length && <div className="small">{plural(s.memorias.length, "observação registrada", "observações registradas")}. Só entra no cérebro da marca com o seu ok, em <Link to="/aprovacoes">Aprovações</Link>.</div>}
        {(d.status === "erro" || d.status === "aguardando_cota") && <div className="row small"><span className="grow" style={{ color: d.status === "erro" ? "var(--danger)" : undefined }}>{d.status === "erro" ? d.erro ?? "O Diretor não conseguiu distribuir." : "A assinatura do Claude chegou ao limite. O Diretor tenta de novo em 1 hora."}</span>
          <button className="btn sm" onClick={() => mudar(d, "na_fila", "De volta na fila.")}><RotateCcw size={14} />Tentar de novo</button></div>}
        {d.status === "cancelada" && <span className="small muted">Cancelado.</span>}
      </>}
      {partes.map((p) => <Parte key={p.id} d={p} />)}
    </article>
  );
}

export default function Specialists() {
  const { isAdmin } = useAuth();
  const [params] = useSearchParams();
  const { rows, loading } = useDemandas();
  const { rows: agentes } = useAgentes();
  const { ativos: clientes } = useClientes();
  const { online, prontos, ultimo, aprendizados } = useMacs();
  const [st, setSt] = useState<"" | StatusDemanda>("");
  const [cl, setCl] = useState(params.get("cliente") ?? "");
  const [pedir, setPedir] = useState(false);
  // Um cartão por pedido: as partes ficam dentro do pedido ao Diretor de onde saíram.
  const ids = new Set(rows.map((d) => d.id));
  const dentro = (d: Demanda) => !!d.origem_id && ids.has(d.origem_id);
  const list = rows.filter((d) => !dentro(d)).map((d) => ({ d, partes: d.agente_id === DIRETOR ? rows.filter((x) => x.origem_id === d.id).reverse() : [d] }))
    .filter(({ d, partes }) => !st || d.status === st || partes.some((x) => x.status === st)).filter(({ d, partes }) => !cl || d.cliente_id === cl || partes.some((x) => x.cliente_id === cl))
    .sort((x, y) => Number(y.d.status === "aguardando_resposta") - Number(x.d.status === "aguardando_resposta"));
  const conta = (s: StatusDemanda) => rows.filter((d) => d.status === s).length;

  return (
    <main className="main">
      <section className="page-head">
        <div className="grow"><p className="eb">CENTRO DA OPERAÇÃO</p><h1 className="h1">Diretor e pedidos.</h1>
          <p className="muted" style={{ margin: 0 }}>Você fala com o Diretor e ele repassa a quem deve fazer. Aqui você vê com quem está cada parte. Toda entrega passa por Aprovações.</p></div>
        <div className="card row nowrap" style={{ padding: "12px 16px" }}>
          <span className="dot" style={{ background: online.length ? "var(--ok)" : "var(--muted)" }} />
          <div><div className="eb">MAC DO PEDRO</div><b>{online.length ? "Online" : "Desligado"}</b><div className="small muted">{ultimo ? `último sinal ${fmtDateTime(ultimo)}` : "ainda não conectou"}</div></div>
        </div>
      </section>

      <section className="grid g3">
        {[DIRETOR, ...ESPECIALISTAS].map((id) => {
          const a = agentes.find((x) => x.id === id);
          if (!a) return null;
          const pronto = prontos.has(id);
          const ap = aprendizados[id];
          return (
            <div key={id} className="card" style={{ opacity: pronto ? 1 : 0.7, gap: 8 }}>
              <div className="row nowrap">
                <Avatar name={a.nome} color={a.cor} size={40} square />
                <div className="grow"><b>{a.nome}</b><div className="small muted">{a.funcao}</div></div>
                <span className={`pill ${pronto ? (a.ativo ? "ok" : "") : ""}`}>{!pronto ? "Em breve" : a.ativo ? "Pronto" : "Pausado"}</span>
              </div>
              {pronto && (ap?.total ? (
                <details className="small">
                  <summary style={{ cursor: "pointer" }}><b>{ap.total}</b> aprendizado{ap.total === 1 ? "" : "s"} no ofício · ver os últimos</summary>
                  <ul style={{ margin: "6px 0 0", paddingLeft: 18 }}>{ap.ultimos.map((t, i) => <li key={i}>{t}</li>)}</ul>
                </details>
              ) : <span className="small muted">Ainda sem aprendizados.</span>)}
            </div>);
        })}
      </section>

      <section className="row">
        <select className="sel" style={{ width: 220 }} aria-label="Filtrar situação" value={st} onChange={(e) => setSt(e.target.value as StatusDemanda | "")}>
          <option value="">Todas as situações</option>
          {(Object.keys(STATUS_DEMANDA) as StatusDemanda[]).map((s) => <option key={s} value={s}>{STATUS_DEMANDA[s][0]} ({conta(s)})</option>)}
        </select>
        <select className="sel" style={{ width: 220 }} aria-label="Filtrar cliente" value={cl} onChange={(e) => setCl(e.target.value)}>
          <option value="">Todos os clientes</option>{clientes.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}</select>
      </section>

      {loading ? <div className="loading">Carregando…</div> : list.length ? list.map((x) => <Pedido key={x.d.id} {...x} />) :
        <Empty title="Nenhum pedido por aqui." action={<button className="btn primary" onClick={() => setPedir(true)}>Falar com o Diretor</button>}>
          O que você pedir ao Diretor aparece aqui, com quem está fazendo cada parte.
        </Empty>}

      <SkillProposals />
      {isAdmin && <ChavesMac />}
      {pedir && <DirectorRequest clienteId={cl || undefined} onClose={() => setPedir(false)} />}
    </main>
  );
}
