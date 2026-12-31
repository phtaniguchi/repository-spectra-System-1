import { useMemo, useState, type ReactNode } from "react";
import { Info, MessageCircle, Paperclip, Plus, Trash2 } from "lucide-react";
import { deleteDoc, recarregar, saveDoc } from "@/lib/db";
import { plural, today } from "@/lib/format";
import { sb, uid } from "@/lib/supabase";
import { useAuth } from "@/lib/auth";
import { SERVICOS, type Cliente, type Doc } from "@/lib/types";
import { CADA, CATEGORIAS, FORMAS, diaLongo, din, encerrado, foraNoMes, ganhosDaPessoa, idBaixa, lerValor, linkWhatsApp, mensagemCobranca, nomeMes, textoSituacao, type Baixa, type Cada, type ConfigFin, type ContratoFin, type Dados, type DespesaFin, type Gasto, type PessoaFin, type Receita, type RegraEquipe } from "@/lib/financeiro";
import { Chips, Confirm, Field, Modal, errMsg, useToast } from "./ui";

type Fecha = { onClose: () => void };
const txt = (v?: number) => (v === undefined || v === null ? "" : String(v).replace(".", ","));
const Valor = ({ v, set, label = "Valor (R$)", hint }: { v: string; set: (t: string) => void; label?: string; hint?: ReactNode }) =>
  <Field label={label} hint={hint}><input className="in" inputMode="decimal" value={v} onChange={(e) => set(e.target.value)} placeholder="0,00" /></Field>;

/** Marca, desfaz ou ajusta o valor de um mês. */
export async function gravarBaixa(l: Pick<Receita, "id" | "tipo" | "ref" | "mes">, b: Partial<Baixa>, atual?: Doc<Baixa>) {
  await saveDoc<Baixa>("fin_baixas", { ...atual, tipo: l.tipo, ref: l.ref, mes: l.mes, ...b }, l.id);
  recarregar("fin_baixas");
}
const apagarCom = async (tabela: "fin_contratos" | "fin_despesas" | "fin_equipe", id: string, baixas: Doc<Baixa>[]) => {
  await deleteDoc(tabela, id);
  for (const b of baixas.filter((x) => x.ref === id)) await deleteDoc("fin_baixas", b.id);
  recarregar(tabela, "fin_baixas");
};

function useSalvar(onClose: () => void) {
  const toast = useToast(); const [ocupado, setOcupado] = useState(false);
  const faz = async (f: () => Promise<string | void>) => {
    setOcupado(true);
    try { const m = await f(); if (m) toast(m); onClose(); } catch (e) { toast(errMsg(e)); setOcupado(false); }
  };
  return { ocupado, faz, toast };
}

export function ReceitaModal({ contrato, clientes, dados, onClose }: Fecha & { contrato?: Doc<ContratoFin>; clientes: Doc<Cliente>[]; dados: Dados }) {
  const { ocupado, faz, toast } = useSalvar(onClose);
  const [d, setD] = useState<ContratoFin>(() => contrato ?? { clienteId: "", servico: SERVICOS[0], valor: 0, cada: 1, inicio: today(), dia: Number(today().slice(8)), forma: "PIX" });
  const [v, setV] = useState(contrato ? txt(contrato.valor) : ""), [arq, setArq] = useState<File | null>(null), [apaga, setApaga] = useState(false);
  const set = (p: Partial<ContratoFin>) => setD((x) => ({ ...x, ...p }));
  const salvar = () => {
    const valor = lerValor(v);
    if (!d.clienteId) return toast("Escolha o cliente."); if (!(valor > 0)) return toast("Escreva o valor."); if (!d.inicio) return toast("Escolha a data.");
    if (d.cada && d.fim && d.fim < d.inicio) return toast("A data final vem antes do começo.");
    if (arq && (arq.type !== "application/pdf" || arq.size > 20e6)) return toast("O contrato precisa ser um PDF de até 20 MB.");
    faz(async () => {
      let anexo = d.anexo;
      if (arq) { const caminho = `${uid()}${uid()}.pdf`; const { error } = await sb.storage.from("financeiro").upload(caminho, arq, { contentType: arq.type }); if (error) throw error; anexo = { caminho, nome: arq.name }; }
     await saveDoc<ContratoFin>("fin_contratos", { ...d, valor, anexo, conferir: false, fim: d.cada ? d.fim || null : null }, contrato?.id);
      recarregar("fin_contratos"); return "Receita salva.";
    });
  };
  const abrir = async () => { const { data, error } = await sb.storage.from("financeiro").createSignedUrl(d.anexo!.caminho, 120); if (error) toast(errMsg(error)); else window.open(data.signedUrl, "_blank", "noopener"); };
  if (apaga && contrato) return <Confirm danger yes="Excluir tudo" text="Excluir este contrato e tudo o que já foi recebido por ele?" onNo={() => setApaga(false)} onYes={() => faz(async () => { await apagarCom("fin_contratos", contrato.id, dados.baixas); if (contrato.anexo) await sb.storage.from("financeiro").remove([contrato.anexo.caminho]); return "Contrato excluído."; })} />;
  return (
    <Modal title={contrato ? "Editar contrato" : "Nova receita"} sub={contrato ? "Muda as cobranças que ainda não foram pagas. O que já foi pago fica como está." : "Um contrato que se repete ou um pagamento único."} onClose={onClose}
      footer={<>{contrato && <button className="btn danger" onClick={() => setApaga(true)}><Trash2 size={16} />Excluir</button>}<span className="grow" /><button className="btn" onClick={onClose}>Cancelar</button><button className="btn primary" disabled={ocupado} onClick={salvar}>Salvar receita</button></>}>
      <div className="grid g2">
        <Field label="Cliente"><select className="sel" value={d.clienteId} onChange={(e) => set({ clienteId: e.target.value })}><option value="">Escolha…</option>{clientes.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}</select></Field>
        <Field label="Tipo"><select className="sel" value={d.cada} onChange={(e) => set({ cada: Number(e.target.value) as Cada })}>{CADA.map((c) => <option key={c.k} value={c.k}>{c.k ? `Contrato, ${c.n.toLowerCase()}` : "Pagamento único"}</option>)}</select></Field>
        <Valor v={v} set={setV} />
        <Field label="Serviço"><input className="in" list="fin-servicos" value={d.servico} onChange={(e) => set({ servico: e.target.value })} /><datalist id="fin-servicos">{SERVICOS.map((s) => <option key={s} value={s} />)}</datalist></Field>
        {d.cada > 0 && <Field label={d.cada === 1 ? "Vence todo dia" : "Vence no dia"}><input className="in" type="number" min={1} max={31} value={d.dia ?? ""} onChange={(e) => set({ dia: Math.min(31, Math.max(1, Number(e.target.value) || 1)) })} /></Field>}
        <Field label="Forma de pagamento"><select className="sel" value={d.forma} onChange={(e) => set({ forma: e.target.value })}>{FORMAS.map((f) => <option key={f}>{f}</option>)}</select></Field>
        <Field label={d.cada ? "Começa em" : "Vence em"}><input className="in" type="date" value={d.inicio} onChange={(e) => set({ inicio: e.target.value })} /></Field>
        {d.cada > 0 && <Field label="Vai até" hint="Opcional. Aviso 60 dias antes de acabar."><input className="in" type="date" value={d.fim ?? ""} onChange={(e) => set({ fim: e.target.value || null })} /></Field>}
      </div>
      <div className="fin-anexo"><span className="fin-ic" data-tom="violeta"><Paperclip size={18} /></span><span className="grow"><b>Contrato assinado</b><br /><span className="small muted">{arq?.name ?? d.anexo?.nome ?? "Opcional, em PDF. Só quem vê o Financeiro abre."}</span></span>
        {d.anexo && !arq && <button className="btn" onClick={abrir}>Abrir</button>}
        <label className="btn" style={{ cursor: "pointer" }}>{d.anexo || arq ? "Trocar" : "Anexar"}<input type="file" hidden accept="application/pdf" onChange={(e) => setArq(e.target.files?.[0] ?? null)} /></label></div>
    </Modal>
  );
}

export function DespesaModal({ despesa, clientes, dados, onClose }: Fecha & { despesa?: Doc<DespesaFin>; clientes: Doc<Cliente>[]; dados: Dados }) {
  const { ocupado, faz, toast } = useSalvar(onClose);
  const [d, setD] = useState<DespesaFin>(() => despesa ?? { nome: "", categoria: "Ferramentas", valor: 0, cada: 1, inicio: today(), clientes: [] });
  const [v, setV] = useState(despesa ? txt(despesa.valor) : ""), [paga, setPaga] = useState(false), [apaga, setApaga] = useState(false);
  const [de, setDe] = useState<"geral" | "um" | "varios">(!despesa?.clientes?.length ? "geral" : despesa.clientes.length > 1 ? "varios" : "um");
  const set = (p: Partial<DespesaFin>) => setD((x) => ({ ...x, ...p }));
  const nomes = useMemo(() => new Map(clientes.map((c) => [c.nome, c.id])), [clientes]);
  const salvar = () => {
    const valor = lerValor(v), cl = de === "geral" ? [] : d.clientes ?? [];
    if (!d.nome.trim()) return toast("Escreva o que é."); if (!(valor > 0)) return toast("Escreva o valor."); if (!d.inicio) return toast("Escolha a data.");
    if (de !== "geral" && !cl.length) return toast("Escolha de qual cliente é esse gasto.");
    faz(async () => {
     const id = await saveDoc<DespesaFin>("fin_despesas", { ...d, nome: d.nome.trim(), valor, dia: Number(d.inicio.slice(8)), clientes: cl, fim: d.cada ? d.fim || null : null }, despesa?.id);
      if (paga) { const mes = d.inicio.slice(0, 7); await gravarBaixa({ id: idBaixa("despesa", id, mes), tipo: "despesa", ref: id, mes }, { valor, pagoEm: d.inicio > today() ? today() : d.inicio }); }
      recarregar("fin_despesas"); return "Despesa salva.";
    });
  };
  if (apaga && despesa) return <Confirm danger yes="Excluir tudo" text="Excluir esta despesa de todos os meses, até dos que já foram pagos?" onNo={() => setApaga(false)} onYes={() => faz(async () => { await apagarCom("fin_despesas", despesa.id, dados.baixas); return "Despesa excluída."; })} />;
  return (
    <Modal title={despesa ? "Editar despesa" : "Nova despesa"} sub={despesa ? "Muda os meses que ainda não foram pagos. O que já foi pago fica como está." : "Leva menos de um minuto."} onClose={onClose}
      footer={<>{despesa && <button className="btn danger" onClick={() => setApaga(true)}><Trash2 size={16} />Excluir</button>}<span className="grow" /><button className="btn" onClick={onClose}>Cancelar</button><button className="btn primary" disabled={ocupado} onClick={salvar}>Salvar despesa</button></>}>
      <Field label="O que é"><input className="in" value={d.nome} onChange={(e) => set({ nome: e.target.value })} placeholder="Ex.: Programa de design" /></Field>
      <div className="grid g2">
        <Valor v={v} set={setV} />
        <Field label="Categoria"><select className="sel" value={d.categoria} onChange={(e) => set({ categoria: e.target.value })}>{CATEGORIAS.map((c) => <option key={c}>{c}</option>)}</select></Field>
        <Field label={d.cada ? "Primeiro pagamento" : "Data de pagamento"}><input className="in" type="date" value={d.inicio} onChange={(e) => set({ inicio: e.target.value })} /></Field>
        <Field label="Repete"><select className="sel" value={d.cada} onChange={(e) => set({ cada: Number(e.target.value) as Cada })}>{CADA.map((c) => <option key={c.k} value={c.k}>{c.k ? c.n : "Só este mês"}</option>)}</select></Field>
        {d.cada > 0 && despesa && <Field label="Último pagamento até" hint="Preencha quando parar de pagar. Os meses anteriores continuam."><input className="in" type="date" value={d.fim ?? ""} onChange={(e) => set({ fim: e.target.value || null })} /></Field>}
      </div>
      <Field label="De quem é esse gasto?" hint="Serve para calcular quanto sobra de cada cliente."><select className="sel" value={de} onChange={(e) => { setDe(e.target.value as typeof de); set({ clientes: [] }); }}><option value="geral">Geral da Spectra</option><option value="um">De um cliente só</option><option value="varios">Dividir entre os clientes que usaram</option></select></Field>
      {de === "um" && <Field label="Qual cliente?"><select className="sel" value={d.clientes?.[0] ?? ""} onChange={(e) => set({ clientes: e.target.value ? [e.target.value] : [] })}><option value="">Escolha…</option>{clientes.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}</select></Field>}
      {de === "varios" && <div role="group" aria-label="Clientes que usaram"><Chips options={[...nomes.keys()]} value={clientes.filter((c) => d.clientes?.includes(c.id)).map((c) => c.nome)} onChange={(x) => set({ clientes: x.map((n) => nomes.get(n)!) })} /></div>}
      {!despesa && <label className="row" style={{ minHeight: 44, fontWeight: 600 }}><input type="checkbox" className="fin-check" checked={paga} onChange={(e) => setPaga(e.target.checked)} />Já foi paga</label>}
    </Modal>
  );
}

/** Pessoas da equipe: quanto ganham por projeto, em valor fixo ou porcentagem. */
export function EquipeModal({ pessoa, clientes, dados, receitas, ym, onClose }: Fecha & { pessoa?: Doc<PessoaFin>; clientes: Doc<Cliente>[]; dados: Dados; receitas: Receita[]; ym: string }) {
  const { ocupado, faz, toast } = useSalvar(onClose);
  const [d, setD] = useState<PessoaFin>(() => pessoa ?? { nome: "", funcao: "", dia: 10, inicio: `${today().slice(0, 7)}-01`, fim: null, regras: [] });
  type R = { clienteId: string; tipo: RegraEquipe["tipo"]; v: string };
  const semCadastro = pessoa?.regras.find((r) => !r.clienteId && r.tipo === "fixo"), primeira = pessoa?.regras[0];
  const [regras, setRegras] = useState<R[]>(() => (pessoa?.regras ?? []).filter((r) => r !== semCadastro).map((r) => ({ clienteId: r.clienteId, tipo: r.tipo, v: txt(r.valor) })));
  const [tipo, setTipo] = useState<RegraEquipe["tipo"]>(primeira?.tipo ?? "fixo"), [v, setV] = useState(primeira ? txt(primeira.valor) : ""), [qtd, setQtd] = useState(semCadastro ? String(semCadastro.qtd ?? 1) : ""), [apaga, setApaga] = useState(false);
  const cli = (id: string) => dados.clientes?.find((c) => c.id === id) as Doc<Cliente> | undefined, fora = (id: string) => foraNoMes(cli(id), ym);
  const set = (p: Partial<PessoaFin>) => setD((x) => ({ ...x, ...p }));
  const padrao = (t: RegraEquipe["tipo"], val: string) => { setRegras((rs) => rs.map((r) => (r.tipo === tipo && r.v === v ? { ...r, tipo: t, v: val } : r))); setTipo(t); setV(val); };
  const lista: RegraEquipe[] = [...regras.map((r) => ({ clienteId: r.clienteId, tipo: r.tipo, valor: lerValor(r.v) })), ...(tipo === "fixo" && Number(qtd) > 0 ? [{ clienteId: "", tipo: "fixo" as const, valor: lerValor(v), qtd: Number(qtd) }] : [])];
  const previa = ganhosDaPessoa({ ...d, regras: lista.map((r) => ({ ...r, valor: r.valor || 0 })) }, receitas, fora).total;
  const salvar = () => {
    if (!d.nome.trim()) return toast("Escreva o nome."); if (!d.inicio) return toast("Escolha quando começa.");
    if (lista.some((r) => !(r.valor > 0))) return toast("Falta o valor de algum projeto."); if (lista.some((r) => r.tipo === "pct" && r.valor > 100)) return toast("A porcentagem vai até 100.");
    faz(async () => {await saveDoc<PessoaFin>("fin_equipe", { ...d, nome: d.nome.trim(), regras: lista }, pessoa?.id); recarregar("fin_equipe"); return "Pessoa salva."; });
  };
  if (apaga && pessoa) return <Confirm danger yes="Excluir tudo" text={`Excluir ${pessoa.nome} e todos os pagamentos já feitos?`} onNo={() => setApaga(false)} onYes={() => faz(async () => { await apagarCom("fin_equipe", pessoa.id, dados.baixas); return "Pessoa excluída."; })} />;
  return (
    <Modal title={pessoa ? pessoa.nome : "Nova pessoa da equipe"} sub="Recebe por projeto, todo mês, enquanto o cliente estiver ativo." onClose={onClose}
      footer={<>{pessoa && <button className="btn danger" onClick={() => setApaga(true)}><Trash2 size={16} />Excluir</button>}<span className="grow" /><button className="btn" onClick={onClose}>Cancelar</button><button className="btn primary" disabled={ocupado} onClick={salvar}>Salvar pessoa</button></>}>
      <div className="grid g2">
        <Field label="Nome"><input className="in" value={d.nome} onChange={(e) => set({ nome: e.target.value })} /></Field>
        <Field label="O que faz"><input className="in" value={d.funcao ?? ""} onChange={(e) => set({ funcao: e.target.value })} placeholder="Ex.: Designer" /></Field>
        <Field label="Recebe por projeto"><select className="sel" value={tipo} onChange={(e) => padrao(e.target.value as RegraEquipe["tipo"], v)}><option value="fixo">Valor fixo por mês</option><option value="pct">Porcentagem do que o cliente paga</option></select></Field>
        <Valor label={tipo === "pct" ? "Porcentagem (%)" : "Valor por projeto (R$)"} v={v} set={(x) => padrao(tipo, x)} />
      </div>
      <div className="col" style={{ gap: 6 }}><b style={{ fontSize: 13 }}>Em quais projetos trabalha?</b>
        <div role="group" aria-label="Projetos"><Chips options={clientes.map((c) => c.nome)} value={clientes.filter((c) => regras.some((r) => r.clienteId === c.id)).map((c) => c.nome)}
          onChange={(x) => { const ids = clientes.filter((c) => x.includes(c.nome)).map((c) => c.id); setRegras([...regras.filter((r) => !r.clienteId || ids.includes(r.clienteId)), ...ids.filter((i) => !regras.some((r) => r.clienteId === i)).map((i) => ({ clienteId: i, tipo, v }))]); }} /></div></div>
      {regras.map((r, i) => <div key={r.clienteId || i} className="fin-regra"><b className="grow">{r.clienteId ? cli(r.clienteId)?.nome ?? "Cliente removido" : "Tudo o que entra"}{r.clienteId && fora(r.clienteId) && <small className="muted"> não está ativo, não conta</small>}</b>
        <select className="sel" style={{ width: 150 }} aria-label="Tipo" value={r.tipo} onChange={(e) => setRegras(regras.map((x, j) => (j === i ? { ...x, tipo: e.target.value as R["tipo"] } : x)))}><option value="fixo">R$ por mês</option><option value="pct">% do que paga</option></select>
        <input className="in" style={{ width: 100 }} inputMode="decimal" aria-label="Valor neste projeto" value={r.v} onChange={(e) => setRegras(regras.map((x, j) => (j === i ? { ...x, v: e.target.value } : x)))} />
        <button className="btn icon" aria-label="Tirar projeto" onClick={() => setRegras(regras.filter((_, j) => j !== i))}><Trash2 size={16} /></button></div>)}
      <div className="grid g3">
        {tipo === "fixo" && <Field label="Projetos fora da plataforma" hint="Quantos clientes dela ainda não estão cadastrados."><input className="in" type="number" min={0} value={qtd} onChange={(e) => setQtd(e.target.value)} placeholder="0" /></Field>}
        <Field label="Recebe no dia"><input className="in" type="number" min={1} max={31} value={d.dia} onChange={(e) => set({ dia: Math.min(31, Math.max(1, Number(e.target.value) || 1)) })} /></Field>
        <Field label="Conta a partir de"><input className="in" type="date" value={d.inicio} onChange={(e) => set({ inicio: e.target.value })} /></Field>
        {pessoa && <Field label="Até" hint="Preencha quando a pessoa sair."><input className="in" type="date" value={d.fim ?? ""} onChange={(e) => set({ fim: e.target.value || null })} /></Field>}
      </div>
      <div className="fin-info"><Info size={18} /><span>{ym === today().slice(0, 7) ? "Neste mês" : `Em ${nomeMes(ym)}`}: <b>{din(previa)}</b>{tipo === "pct" && ", pela porcentagem do que os clientes pagam no mês"}.</span></div>
    </Modal>
  );
}

/** Um pagamento da equipe ou despesa que mudou só neste mês. */
export function AjusteModal({ gasto, atual, onClose }: Fecha & { gasto: Gasto; atual?: Doc<Baixa> }) {
  const { ocupado, faz, toast } = useSalvar(onClose); const [v, setV] = useState(txt(gasto.valor));
  return (
    <Modal title={`${gasto.nome}: valor deste mês`} sub="Muda só este mês. Os outros continuam com o valor do cadastro." onClose={onClose}
      footer={<>{gasto.valor !== gasto.base && <button className="btn" disabled={ocupado} onClick={() => faz(() => gravarBaixa(gasto, { valor: null, ajustado: false }, atual))}>Voltar para {din(gasto.base)}</button>}<span className="grow" /><button className="btn" onClick={onClose}>Cancelar</button>
        <button className="btn primary" disabled={ocupado} onClick={() => { const n = lerValor(v); if (!(n >= 0)) return toast("Escreva o valor."); faz(async () => { await gravarBaixa(gasto, { valor: n, ajustado: true }, atual); return "Valor do mês salvo."; }); }}>Salvar valor</button></>}>
      <Valor v={v} set={setV} />
    </Modal>
  );
}

export function CobrancaModal({ r, cliente, config, atual, onClose }: Fecha & { r: Receita; cliente?: Doc<Cliente>; config: ConfigFin; atual?: Doc<Baixa> }) {
  const { me } = useAuth(); const { faz } = useSalvar(onClose);
  const [t, setT] = useState(() => mensagemCobranca(r, (me?.nome ?? "").split(" ")[0], config.pix));
  const abrir = () => { window.open(linkWhatsApp(cliente, t), "_blank", "noopener"); faz(() => gravarBaixa(r, { cobradoEm: today() }, atual)); };
  return (
    <Modal title={`Cobrança: ${cliente?.nome ?? "cliente"}`} sub={`${din(r.valor)}, vencimento em ${diaLongo(r.dia)}. ${textoSituacao(r)}.${r.cobradoEm ? ` Última mensagem aberta em ${diaLongo(r.cobradoEm)}.` : ""}`} onClose={onClose}
      footer={<><span className="grow" /><button className="btn" onClick={onClose}>Agora não</button><button className="btn ok" onClick={abrir}><MessageCircle size={16} />Abrir no WhatsApp</button></>}>
      <Field label="Mensagem para o WhatsApp" hint="Você pode mudar o texto antes de abrir."><textarea className="ta" style={{ minHeight: 230 }} value={t} onChange={(e) => setT(e.target.value)} /></Field>
      <div className="fin-info"><Info size={18} /><span>O WhatsApp abre com a mensagem pronta e você toca em enviar. A plataforma não envia sozinha.{!cliente?.whatsapp && " Este cliente está sem WhatsApp no cadastro: você escolhe o contato ao abrir."}{!config.pix && " A chave Pix entra sozinha na mensagem depois que você salvar em “Como a conta é feita”, em Por cliente."}</span></div>
    </Modal>
  );
}

export function QuemVeModal({ config, onClose }: Fecha & { config: ConfigFin }) {
  const { team, me } = useAuth(); const { ocupado, faz } = useSalvar(onClose);
  const [q, setQ] = useState(config.quemVe), [p, setP] = useState<Record<string, "ver" | "lancar">>(config.pessoas ?? {});
  const outros = team.filter((t) => t.papel === "equipe" && !t.suspenso && t.id !== me?.id);
  const op = (k: ConfigFin["quemVe"], t: string, s: string) => <label className={`fin-op ${q === k ? "on" : ""}`}><input type="radio" name="quem-ve" checked={q === k} onChange={() => setQ(k)} /><span><b>{t}</b><br /><span className="muted" style={{ fontSize: 13 }}>{s}</span></span></label>;
  return (
    <Modal title="Quem vê o Financeiro" sub="Vale para esta área e para os valores e contratos que aparecem no CRM." onClose={onClose}
      footer={<><span className="grow" /><button className="btn" onClick={onClose}>Cancelar</button><button className="btn primary" disabled={ocupado} onClick={() => faz(async () => { await saveDoc<ConfigFin>("fin_config", { ...config, quemVe: q, pessoas: p }, "geral"); recarregar("fin_config"); return "Pronto. Vale para cada pessoa quando ela recarregar a página."; })}>Salvar</button></>}>
      {op("eu", "Só eu", "Ninguém mais da equipe vê valores. O menu Financeiro nem aparece para eles.")}
      {op("escolhidos", "Eu e as pessoas que eu escolher", "Você marca os nomes e diz se cada um só olha ou também lança.")}
      {q === "escolhidos" && (outros.length ? outros.map((t) => <div key={t.id} className="fin-regra"><b className="grow">{t.nome || t.email}</b><select className="sel" style={{ width: 190 }} aria-label={`Acesso de ${t.nome || t.email}`} value={p[t.id] ?? ""} onChange={(e) => { const n = { ...p }; if (e.target.value) n[t.id] = e.target.value as "ver"; else delete n[t.id]; setP(n); }}><option value="">Não vê</option><option value="ver">Só olha</option><option value="lancar">Olha e lança</option></select></div>) : <p className="small muted" style={{ margin: 0 }}>Ainda não há outra pessoa da equipe com conta liberada.</p>)}
      {op("equipe", "Toda a equipe olha, só eu lanço", "Todos enxergam os valores, mas não mudam nada.")}
    </Modal>
  );
}

/** Lista curta das pessoas, para abrir cada uma. */
export function PessoasEquipe({ pessoas, receitas, fora, abrir, lanca }: { pessoas: Doc<PessoaFin>[]; receitas: Receita[]; fora: (clienteId: string) => boolean; abrir: (p?: Doc<PessoaFin>) => void; lanca: boolean }) {
  return (
    <div className="fin-pessoas">
      {pessoas.map((p) => { const n = p.regras.reduce((s, r) => s + (r.clienteId ? (fora(r.clienteId) ? 0 : 1) : r.qtd ?? 1), 0), saiu = encerrado({ valor: 0, cada: 1, inicio: p.inicio, fim: p.fim });
        return <button key={p.id} className="fin-pessoa" disabled={!lanca} onClick={() => abrir(p)}><b>{p.nome}</b><span className="small muted">{saiu ? "Saiu" : `${n ? plural(n, "projeto", "projetos") : "Nenhum projeto ativo"} · ${din(ganhosDaPessoa(p, receitas, fora).total)}`}</span></button>; })}
      {lanca && <button className="btn" onClick={() => abrir()}><Plus size={16} />Pessoa</button>}
    </div>
  );
}
