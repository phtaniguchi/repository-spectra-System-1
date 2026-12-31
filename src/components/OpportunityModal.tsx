import { useState } from "react";
import { ChevronDown, ChevronUp, Trash2 } from "lucide-react";
import { saveDoc, patchDoc } from "@/lib/db";
import { uid } from "@/lib/supabase";
import { ESTAGIOS, ORIGENS, SERVICOS, type Contrato, type Doc, type Oportunidade } from "@/lib/types";
import { useAuth } from "@/lib/auth";
import { runPlaybooks } from "@/lib/agents";
import { lancaFinanceiro, veFinanceiro } from "@/lib/acesso";
import { Chips, Field, Modal, errMsg, useToast } from "./ui";

const vazio = (): Oportunidade => ({ nome: "", status: "Ativo", estagio: "lead", servicos: [], redes: {}, contratos: [] });
const contratoVazio = (): Contrato => ({ titulo: "", status: "Ativo", tipo: "recorrente", servicos: [], valor: "", repeticoes: 0, periodicidade: "Mensal", pagamento: "PIX" });

export async function logAtividade(oppId: string | null, nome: string, tipo: string, texto: string, por?: string, clienteId?: string) {
  await saveDoc("atividades", { oppId, nome, tipo, texto, por: por ?? null, clienteId, em: new Date().toISOString() }, uid());
}

export default function OpportunityModal({ opp, estagioInicial, onClose, onWin, onLose }: { opp?: Doc<Oportunidade>; estagioInicial?: Oportunidade["estagio"]; onClose: () => void; onWin: (o: Doc<Oportunidade>) => void; onLose: (o: Doc<Oportunidade>) => void }) {
  const { me } = useAuth();
  const valores = veFinanceiro(me), lanca = lancaFinanceiro(me);
  const toast = useToast();
  const [d, setD] = useState<Oportunidade>(() => opp ? { ...vazio(), ...opp } : { ...vazio(), estagio: estagioInicial ?? "lead" });
  const [tab, setTab] = useState<"basico" | "redes" | "contratos">("basico");
  const [abertos, setAbertos] = useState<number[]>([0]);
  const set = <K extends keyof Oportunidade>(k: K, v: Oportunidade[K]) => setD((x) => ({ ...x, [k]: v }));
  const setC = (i: number, patch: Partial<Contrato>) => set("contratos", (d.contratos ?? []).map((c, j) => (j === i ? { ...c, ...patch } : c)));
  const pontos = [d.nome, d.origem, ...(valores ? [d.valor] : []), d.proximoPasso], completa = pontos.filter(Boolean).length;
  const redesN = Object.values(d.redes ?? {}).filter(Boolean).length;

  const salvar = async () => {
    if (!d.nome.trim()) { setTab("basico"); toast("Dê um nome para a oportunidade."); return; }
    const now = new Date().toISOString();
    try {
      const vaiGanhar = d.estagio === "ganho" && opp?.estagio !== "ganho";
      const vaiPerder = d.estagio === "perdido" && opp?.estagio !== "perdido";
      // O banco guarda valor e contratos à parte, só para quem vê o Financeiro. Quem não lança nem os envia.
      const body: Oportunidade = { ...d, nome: d.nome.trim(), estagio: vaiGanhar || vaiPerder ? (opp?.estagio ?? "negociacao") : d.estagio, atualizadoEm: now };
      if (!lanca) { delete body.valor; delete body.contratos; }
      let id = opp?.id;
      if (id) {
        await patchDoc<Oportunidade>("oportunidades", id, body);
        if (opp?.estagio !== body.estagio) await logAtividade(id, body.nome, "edicao", `moveu de ${ESTAGIOS.find((s) => s.k === opp?.estagio)?.n ?? opp?.estagio} para ${ESTAGIOS.find((s) => s.k === body.estagio)?.n ?? body.estagio}`, me?.id);
        else await logAtividade(id, body.nome, "edicao", "editou os dados", me?.id);
      } else {
        id = await saveDoc<Oportunidade>("oportunidades", { ...body, criadoEm: now });
        await logAtividade(id, body.nome, "criacao", `cadastrou a oportunidade em ${ESTAGIOS.find((s) => s.k === body.estagio)?.n ?? body.estagio}`, me?.id);
        runPlaybooks("oportunidade_criada", null, { oportunidade: { ...body, valor: undefined, contratos: undefined, id } }).catch(() => undefined);
      }
      toast(opp ? "Alterações salvas." : "Oportunidade criada.");
      if (vaiGanhar) onWin({ ...body, id: id! }); else if (vaiPerder) onLose({ ...body, id: id! }); else onClose();
    } catch (e) { toast(errMsg(e)); }
  };

  return (
    <Modal size="mid" eyebrow="CRM / NOVA CONEXÃO" title={opp ? `${opp.nome}.` : "Nova oportunidade."} sub="Tudo o que você precisa para começar uma boa parceria." onClose={onClose}
      footer={<><span className="small muted grow">Ficha {Math.round((completa / pontos.length) * 100)}% completa {completa === pontos.length && <span className="pill ok">pronta</span>}</span><button className="btn" onClick={onClose}>Cancelar</button><button className="btn primary" onClick={salvar}>Salvar oportunidade</button></>}>
      <div className="grid g3" role="tablist">
        {([["basico", "01", "Básico", "A conexão"], ["redes", "02", "Redes", "A presença"], ["contratos", "03", "Contratos", "O combinado"]] as const).filter(([k]) => valores || k !== "contratos").map(([k, n, t, s]) => (
          <button key={k} role="tab" aria-selected={tab === k} onClick={() => setTab(k)} className="row nowrap" style={{ textAlign: "left", border: tab === k ? "2px solid var(--violet)" : "1px solid var(--line)", background: tab === k ? "var(--violet-soft)" : "#fff", borderRadius: 14, padding: "10px 14px", cursor: "pointer" }}>
            <span className="pill" style={{ background: tab === k ? "var(--violet)" : undefined, color: tab === k ? "#fff" : undefined }}>{n}</span>
            <span><b style={{ display: "block" }}>{t}{k === "contratos" && d.contratos?.length ? ` · ${d.contratos.length}` : ""}</b><span className="small muted">{s}</span></span>
          </button>
        ))}
      </div>

      {tab === "basico" && (
        <div className="col" style={{ gap: 14 }}>
          <b>Vamos nos conhecer <span className="small muted" style={{ fontWeight: 400 }}>· * obrigatório</span></b>
          <Field label="Nome da oportunidade *"><input className="in" value={d.nome} onChange={(e) => set("nome", e.target.value)} placeholder="Ex.: Contrato — Empresa XYZ" /></Field>
          <div className="grid g3">
            <Field label="@ da principal rede social"><input className="in" value={d.handle ?? ""} onChange={(e) => set("handle", e.target.value)} placeholder="@nomedaempresa" /></Field>
            <Field label="Segmento / nicho"><input className="in" value={d.segmento ?? ""} onChange={(e) => set("segmento", e.target.value)} placeholder="Ex.: Saúde e bem-estar" /></Field>
            <Field label="Status do cadastro"><select className="sel" value={d.status} onChange={(e) => set("status", e.target.value as Oportunidade["status"])}><option>Ativo</option><option>Inativo</option></select></Field>
            <Field label="WhatsApp" hint={<label className="row small"><input type="checkbox" checked={!!d.whatsappIntl} onChange={(e) => set("whatsappIntl", e.target.checked)} />Número internacional</label>}><input className="in" type="tel" value={d.whatsapp ?? ""} onChange={(e) => set("whatsapp", e.target.value)} placeholder="(11) 99999-9999" /></Field>
            <Field label="E-mail"><input className="in" type="email" value={d.email ?? ""} onChange={(e) => set("email", e.target.value)} placeholder="contato@empresa.com" /></Field>
            <Field label="Estado / cidade"><input className="in" value={d.cidade ?? ""} onChange={(e) => set("cidade", e.target.value)} placeholder="SP / Socorro" /></Field>
            <Field label="Origem"><select className="sel" value={d.origem ?? ""} onChange={(e) => set("origem", e.target.value)}><option value="">Selecione a origem</option>{ORIGENS.map((o) => <option key={o}>{o}</option>)}</select></Field>
          </div>
          <b>A conversa em movimento</b>
          <div className="grid g3">
            <Field label="Estágio do funil"><select className="sel" value={d.estagio} onChange={(e) => set("estagio", e.target.value as Oportunidade["estagio"])}>{ESTAGIOS.map((s) => <option key={s.k} value={s.k}>{s.n}</option>)}<option value="ganho">Ganha</option><option value="perdido">Perdida</option></select></Field>
            <Field label="Responsável"><input className="in" value={d.responsavel ?? ""} onChange={(e) => set("responsavel", e.target.value)} placeholder="Quem acompanha?" /></Field>
            {valores && <Field label="Valor negociado (R$)" hint="Valor de referência, sem somar cobranças futuras."><input className="in" type="number" min={0} step="0.01" value={d.valor ?? ""} onChange={(e) => set("valor", e.target.value === "" ? undefined : Number(e.target.value))} placeholder="0,00" disabled={!lanca} /></Field>}
            <Field label="Data do próximo passo"><input className="in" type="date" value={d.proximoPasso ?? ""} onChange={(e) => set("proximoPasso", e.target.value)} /></Field>
            <Field label="Qual é o próximo passo?" style={{ gridColumn: "span 2" }}><input className="in" value={d.proximoPassoTexto ?? ""} onChange={(e) => set("proximoPassoTexto", e.target.value)} placeholder="Ex.: Enviar proposta ou agendar reunião de diagnóstico" /></Field>
          </div>
          <Field label="Serviços de interesse"><Chips options={SERVICOS} value={d.servicos ?? []} onChange={(v) => set("servicos", v)} /></Field>
          <Field label="Notas internas"><textarea className="ta" value={d.notas ?? ""} onChange={(e) => set("notas", e.target.value)} placeholder="Observações, contexto da reunião e detalhes importantes…" /></Field>
        </div>
      )}

      {tab === "redes" && (
        <div className="col">
          <b>Onde a marca acontece</b><span className="small muted">Os perfis reunidos em um só lugar. {redesN >= 2 && <span className="pill ok">2+ redes</span>}</span>
          {([["instagram", "Instagram", "@username ou https://instagram.com/…"], ["tiktok", "TikTok", "@username ou https://tiktok.com/@…"], ["youtube", "YouTube", "https://youtube.com/@canal"], ["facebook", "Facebook", "https://facebook.com/pagina"], ["linkedin", "LinkedIn", "https://linkedin.com/company/…"]] as const).map(([k, n, ph]) => (
            <Field key={k} label={n}><input className="in" value={d.redes?.[k] ?? ""} onChange={(e) => set("redes", { ...d.redes, [k]: e.target.value })} placeholder={ph} /></Field>
          ))}
          <span className="small muted">Use os perfis para pesquisar a marca antes da próxima conversa.</span>
        </div>
      )}

      {tab === "contratos" && (
        <fieldset className="col" disabled={!lanca} style={{ border: 0, padding: 0, margin: 0, minWidth: 0 }}>
          <b>O combinado, bem organizado</b>
          <div className="small" style={{ background: "var(--violet-soft)", color: "var(--violet-dark)", borderRadius: 12, padding: 10 }}>Uma oportunidade pode ter contratos recorrentes e projetos pontuais. As condições ficam registradas para a próxima etapa do projeto.</div>
          {!d.contratos?.length && <div className="empty"><b>Um bom projeto começa com clareza</b><span>Adicione o escopo e as condições negociadas. Você pode cadastrar mais de um contrato.</span>
            <button className="btn primary" onClick={() => { set("contratos", [contratoVazio()]); setAbertos([0]); }}>Adicionar primeiro contrato</button></div>}
          {d.contratos?.map((c, i) => {
            const aberto = abertos.includes(i);
            return (
              <div key={i} style={{ border: "1px solid var(--line)", borderRadius: 14, padding: 12 }} className="col">
                <div className="row nowrap">
                  <span className="pill">{String(i + 1).padStart(2, "0")}</span>
                  <div className="grow"><b>{c.titulo || `Contrato ${i + 1}`}</b><div className="small muted">{c.tipo === "recorrente" ? "Recorrente" : "Pontual"} · R$ {Number(c.valor) || 0} / {c.periodicidade.toLowerCase()}</div></div>
                  <span className={`pill ${c.status === "Ativo" ? "ok" : ""}`}>{c.status}</span>
                  <button className="btn sm icon" aria-label={aberto ? "Recolher contrato" : "Abrir contrato"} onClick={() => setAbertos(aberto ? abertos.filter((x) => x !== i) : [...abertos, i])}>{aberto ? <ChevronUp size={14} /> : <ChevronDown size={14} />}</button>
                  <button className="btn sm icon danger" aria-label={`Remover contrato ${i + 1}`} onClick={() => set("contratos", d.contratos!.filter((_, j) => j !== i))}><Trash2 size={14} /></button>
                </div>
                {aberto && (
                  <div className="col">
                    <div className="grid g2">
                      <Field label="Título do contrato"><input className="in" value={c.titulo} onChange={(e) => setC(i, { titulo: e.target.value })} placeholder="Ex.: Gestão de conteúdo — Cliente" /></Field>
                      <Field label="Status do contrato"><select className="sel" value={c.status} onChange={(e) => setC(i, { status: e.target.value as Contrato["status"] })}>{["Ativo", "Pendente", "Encerrado", "Cancelado"].map((s) => <option key={s}>{s}</option>)}</select></Field>
                    </div>
                    <div className="grid g2">
                      {([["recorrente", "Serviço recorrente", "Uma parceria contínua"], ["pontual", "Projeto pontual", "Uma entrega com começo e fim"]] as const).map(([k, n, s]) => (
                        <button key={k} type="button" className={`chip ${c.tipo === k ? "on" : ""}`} style={{ borderRadius: 12, textAlign: "left", padding: 10 }} aria-pressed={c.tipo === k} onClick={() => setC(i, { tipo: k })}><b>{n}</b><br /><span className="small">{s}</span></button>
                      ))}
                    </div>
                    <div className="grid g3">
                      <Field label="Data de início"><input className="in" type="date" value={c.inicio ?? ""} onChange={(e) => setC(i, { inicio: e.target.value })} /></Field>
                      <Field label="Data de término (opcional)"><input className="in" type="date" value={c.fim ?? ""} onChange={(e) => setC(i, { fim: e.target.value })} /></Field>
                      <Field label="Arquivo do contrato" hint="Link do Drive ou documento compartilhado."><input className="in" value={c.arquivo ?? ""} onChange={(e) => setC(i, { arquivo: e.target.value })} placeholder="https://drive.google.com/…" /></Field>
                    </div>
                    <Field label="Serviços contratados"><Chips options={SERVICOS} value={c.servicos} onChange={(v) => setC(i, { servicos: v })} /></Field>
                    <Field label="Escopo / serviço contratado"><textarea className="ta" value={c.escopo ?? ""} onChange={(e) => setC(i, { escopo: e.target.value })} placeholder="Entregas, quantidades e limites. Ex.: 12 conteúdos de feed/mês + stories + gestão de tráfego…" /></Field>
                    <div className="grid g3">
                      <Field label={c.tipo === "recorrente" ? "Valor por cobrança (R$)" : "Valor da parcela / pagamento (R$)"}><input className="in" type="number" min={0} step="0.01" value={c.valor} onChange={(e) => setC(i, { valor: e.target.value === "" ? "" : Number(e.target.value) })} placeholder="0,00" /></Field>
                      <Field label="Quantidade de cobranças" hint={c.tipo === "recorrente" ? "0 = prazo indeterminado." : "Use 1 para pagamento único."}><input className="in" type="number" min={0} value={c.repeticoes} onChange={(e) => setC(i, { repeticoes: Number(e.target.value) })} /></Field>
                      <Field label="Periodicidade"><select className="sel" value={c.periodicidade} onChange={(e) => setC(i, { periodicidade: e.target.value as Contrato["periodicidade"] })}>{["Mensal", "Trimestral", "Semestral", "Anual", "Única"].map((s) => <option key={s}>{s}</option>)}</select></Field>
                      <Field label="Forma de pagamento"><select className="sel" value={c.pagamento} onChange={(e) => setC(i, { pagamento: e.target.value as Contrato["pagamento"] })}>{["PIX", "Boleto", "Transferência", "Cartão de crédito", "Dinheiro", "Outro"].map((s) => <option key={s}>{s}</option>)}</select></Field>
                      <Field label="Primeira cobrança em"><input className="in" type="date" value={c.primeiraCobranca ?? ""} onChange={(e) => setC(i, { primeiraCobranca: e.target.value })} /></Field>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
          {!!d.contratos?.length && <button className="btn" onClick={() => { set("contratos", [...(d.contratos ?? []), contratoVazio()]); setAbertos([...abertos, d.contratos!.length]); }}>+ Adicionar outro contrato</button>}
          <span className="small muted">As condições ficam registradas no CRM. O agente Financeiro usa os contratos ativos para preparar as cobranças.</span>
        </fieldset>
      )}
    </Modal>
  );
}
