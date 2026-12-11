import { useState } from "react";
import { patchDoc } from "@/lib/db";
import { useExecucoes } from "@/lib/hooks";
import { fmtDateTime } from "@/lib/format";
import type { Cliente, Rede } from "@/lib/types";
import AgentButton from "@/components/AgentButton";
import { Empty, Field, Modal, errMsg, useToast } from "@/components/ui";
import { useCliente } from "./ClientLayout";

const REDES: [Rede, string, string][] = [["instagram", "Instagram", "@nomedamarca"], ["facebook", "Facebook", "https://…"], ["tiktok", "TikTok", "@nomedamarca"], ["youtube", "YouTube", "https://…"], ["linkedin", "LinkedIn", "https://…"]];

export default function Social() {
  const { cliente: c } = useCliente();
  const toast = useToast();
  const [r, setR] = useState<Partial<Record<Rede, string>>>(c.redes ?? {});
  const [periodo, setPeriodo] = useState("7");
  const [aberto, setAberto] = useState<string | null>(null);
  const { rows } = useExecucoes(500);
  const relatorios = rows.filter((e) => e.cliente_id === c.id && e.acao === "analisar_resultados" && e.saida);
  const salvar = async () => { try { await patchDoc<Cliente>("clientes", c.id, { redes: r }); toast("Perfis salvos."); } catch (e) { toast(errMsg(e)); } };
  return (
    <>
      <div className="grid g2">
        <section className="card">
          <p className="eb">META BUSINESS · INTEGRAÇÕES</p><h2 className="h2">Contas conectadas</h2>
          <span className="small muted">Vincule as páginas e os perfis autorizados deste cliente. É o que libera publicação automática e métricas reais para os agentes.</span>
          <div className="row" style={{ background: "#fff8e8", borderRadius: 12, padding: 10 }}><b className="grow">Instagram <span className="small" style={{ fontWeight: 400, color: "var(--amber-ink)" }}>· sem conta vinculada</span></b>
            <button className="btn sm" disabled title="Requer o app oficial da Meta configurado">Via Instagram</button><button className="btn sm" disabled title="Requer o app oficial da Meta configurado">Via Facebook</button></div>
          <div className="row" style={{ background: "var(--soft)", borderRadius: 12, padding: 10 }}><b className="grow">Facebook <span className="small muted" style={{ fontWeight: 400 }}>· sem página vinculada</span></b><button className="btn sm" disabled>Gerenciar</button></div>
          <span className="small muted">A conexão oficial depende de um app aprovado na Meta. Até lá, os botões ficam desativados e a publicação segue manual.</span>
        </section>
        <section className="card">
          <p className="eb">META INSIGHTS · MÉTRICAS E RELATÓRIOS</p><h2 className="h2">Relatórios do Analista</h2>
          <span className="small muted">O Analista compara períodos completos com a meta do contrato e recomenda ajustes. Sem contas conectadas, ele trabalha com o que estiver registrado no projeto.</span>
          <div className="row nowrap"><select className="sel" aria-label="Período" value={periodo} onChange={(e) => setPeriodo(e.target.value)}><option value="7">Últimos 7 dias completos</option><option value="14">Últimos 14 dias completos</option><option value="28">Últimos 28 dias completos</option></select>
            <AgentButton agente="analista" acao="analisar_resultados" clienteId={c.id} entrada={() => ({ periodo_dias: Number(periodo), meta_leads_mes: c.meta?.metaLeadsMes, aviso: "Sem métricas conectadas: diga claramente o que falta medir." })}>Gerar relatório</AgentButton></div>
          {relatorios.map((e) => <button key={e.id} className="list-row" style={{ border: 0, borderTop: "1px solid var(--line-2)", background: "none", textAlign: "left", cursor: "pointer" }} onClick={() => setAberto(String((e.saida as { resultado?: string }).resultado ?? ""))}><b className="grow">{String((e.saida as { titulo?: string }).titulo ?? "Relatório")}</b><span className="small muted">{fmtDateTime(e.criado_em)}</span></button>)}
          {!relatorios.length && <Empty title="Os relatórios gerados para este cliente aparecem aqui." />}
        </section>
      </div>
      <section className="card">
        <div className="row"><div className="grow"><p className="eb">ONDE A MARCA ENCONTRA O MUNDO</p><h2 className="h2">Redes sociais.</h2><span className="small muted">Mantenha os links de perfil usados pela equipe e pelos agentes.</span></div><button className="btn dark" onClick={salvar}>Salvar perfis</button></div>
        <div className="grid g5">{REDES.map(([k, n, ph]) => <Field key={k} label={n} hint="Perfil cadastrado manualmente"><input className="in" value={r[k] ?? ""} onChange={(e) => setR({ ...r, [k]: e.target.value })} placeholder={ph} /></Field>)}</div>
        <span className="small muted">Perfil cadastrado e publicação conectada são etapas diferentes. Até configurar a integração oficial, organize as datas no calendário com programação manual.</span>
      </section>
      {aberto !== null && <Modal size="mid" title="Relatório do Analista" onClose={() => setAberto(null)}><div className="md">{aberto}</div></Modal>}
    </>
  );
}
