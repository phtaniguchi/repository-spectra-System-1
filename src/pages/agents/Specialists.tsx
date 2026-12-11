import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { Copy, KeyRound, Laptop, RotateCcw, Send, X } from "lucide-react";
import { sb } from "@/lib/supabase";
import { useAuth } from "@/lib/auth";
import { useAgentes, useClientes } from "@/lib/hooks";
import { ACOES } from "@/lib/agents";
import { ESPECIALISTAS, STATUS_DEMANDA, mudarDemanda, useDemandas, useMacs } from "@/lib/especialistas";
import { fmtDateTime } from "@/lib/format";
import type { Demanda, StatusDemanda } from "@/lib/types";
import SpecialistRequest from "@/components/SpecialistRequest";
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
      <p className="small muted" style={{ margin: 0 }}>O Mac usa uma chave secreta para pegar pedidos e entregar resultados. Ela só consegue isso: não lê a equipe, o CRM nem outros clientes.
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

function Linha({ d }: { d: Demanda }) {
  const toast = useToast();
  const { rows: agentes } = useAgentes();
  const { ativos: clientes } = useClientes();
  const ag = agentes.find((a) => a.id === d.agente_id);
  const cli = clientes.find((c) => c.id === d.cliente_id);
  const [rot, cor] = STATUS_DEMANDA[d.status];
  const mudar = async (s: StatusDemanda, msg: string) => { try { await mudarDemanda(d.id, s); toast(msg); } catch (e) { toast(errMsg(e)); } };
  return (
    <article className="card" style={{ gap: 8 }}>
      <div className="row nowrap" style={{ alignItems: "flex-start" }}>
        <Avatar name={ag?.nome} color={ag?.cor} size={36} square />
        <div className="grow">
          <div className="row small muted" style={{ gap: 6 }}><b style={{ color: "var(--text)" }}>{ag?.nome ?? d.agente_id}</b>· {ACOES[d.tipo] ?? d.tipo} · {cli ? <Link to={`/clientes/${cli.id}`}>{cli.nome}</Link> : "Geral"} · pedido {fmtDateTime(d.criado_em)}</div>
          <b style={{ fontSize: 16 }}>{d.titulo}</b>
          <p className="small muted" style={{ margin: "2px 0 0", whiteSpace: "pre-wrap" }}>{d.instrucoes.length > 220 ? d.instrucoes.slice(0, 220) + "…" : d.instrucoes}</p>
        </div>
        {d.prioridade === "alta" && <span className="pill bad">Alta</span>}
        <span className={`pill ${cor}`}>{rot}</span>
      </div>
      <div className="row small muted">
        {d.status === "em_producao" && <span>Com {d.pego_por ?? "o Mac"} desde {fmtDateTime(d.pego_em)} · tentativa {d.tentativas}</span>}
        {d.status === "entregue" && <span>Entregue {fmtDateTime(d.entregue_em)} · <Link to="/aprovacoes">ver na fila de aprovação</Link></span>}
        {d.status === "aguardando_cota" && <span>A assinatura do Claude chegou ao limite. Tenta de novo sozinho em 1 hora; nada é trocado para API paga.</span>}
        {d.status === "erro" && <span style={{ color: "var(--danger)" }}>{d.erro ?? "Deu erro."}</span>}
        <span className="grow" />
        {(d.status === "erro" || d.status === "aguardando_cota") && <button className="btn sm" onClick={() => mudar("na_fila", "Pedido de volta na fila.")}><RotateCcw size={14} />Tentar de novo</button>}
        {(d.status === "na_fila" || d.status === "aguardando_cota" || d.status === "erro") && <button className="btn sm ghost" onClick={() => mudar("cancelada", "Pedido cancelado.")}><X size={14} />Cancelar</button>}
      </div>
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
  const list = rows.filter((d) => !st || d.status === st).filter((d) => !cl || d.cliente_id === cl);
  const conta = (s: StatusDemanda) => rows.filter((d) => d.status === s).length;

  return (
    <main className="main">
      <section className="page-head">
        <div className="grow"><p className="eb">ESPECIALISTAS NO MAC DO PEDRO</p><h1 className="h1">Pedidos aos especialistas.</h1>
          <p className="muted" style={{ margin: 0 }}>Os especialistas rodam com a assinatura do Claude no Mac do Pedro e conferem a fila a cada 5 minutos. Toda entrega passa pela fila de aprovação.</p></div>
        <div className="card row nowrap" style={{ padding: "12px 16px" }}>
          <span className="dot" style={{ background: online.length ? "var(--ok)" : "var(--muted)" }} />
          <div><div className="eb">MAC DO PEDRO</div><b>{online.length ? "Online" : "Desligado"}</b><div className="small muted">{ultimo ? `último sinal ${fmtDateTime(ultimo)}` : "ainda não conectou"}</div></div>
        </div>
        <button className="btn primary" onClick={() => setPedir(true)}><Send size={16} />Pedir ao especialista</button>
      </section>

      <section className="grid g3">
        {ESPECIALISTAS.map((id) => {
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

      {loading ? <div className="loading">Carregando…</div> : list.length ? list.map((d) => <Linha key={d.id} d={d} />) :
        <Empty title="Nenhum pedido por aqui." action={<button className="btn primary" onClick={() => setPedir(true)}>Pedir ao especialista</button>}>
          Os pedidos feitos aos especialistas aparecem aqui, com a situação de cada um.
        </Empty>}

      <SkillProposals />
      {isAdmin && <ChavesMac />}
      {pedir && <SpecialistRequest clienteId={cl || undefined} onClose={() => setPedir(false)} />}
    </main>
  );
}
