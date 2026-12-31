import { MESES, addMonths, parseDay, today } from "./format";
import type { Cliente, Doc } from "./types";

/** Financeiro da agência. As cobranças e despesas de cada mês são calculadas dos cadastros; só o que foi pago fica gravado (fin_baixas). */
export type Cada = 0 | 1 | 3 | 6 | 12;
interface Repete { valor: number; /** Meses entre um pagamento e outro; 0 = uma vez só. */ cada: Cada; inicio: string; dia?: number; fim?: string | null }
export interface ContratoFin extends Repete { clienteId: string; servico: string; forma?: string; anexo?: { caminho: string; nome: string } | null; /** Veio da ficha antiga: falta conferir dia e valor. */ conferir?: boolean }
export interface DespesaFin extends Repete { nome: string; categoria: string; /** Vazio = gasto geral. */ clientes?: string[] }
export interface RegraEquipe { /** Vazio: porcentagem de tudo o que entra, ou valor fixo geral. */ clienteId: string; tipo: "pct" | "fixo"; valor: number; /** Só no fixo sem cliente: quantos projetos ainda não estão na plataforma. */ qtd?: number }
export interface PessoaFin { nome: string; funcao?: string; dia: number; inicio: string; fim?: string | null; regras: RegraEquipe[] }
export type TipoBaixa = "receita" | "despesa" | "equipe";
export interface Baixa { tipo: TipoBaixa; ref: string; mes: string; /** Valor só deste mês (congelado quando é pago). */ valor?: number | null; ajustado?: boolean; pagoEm?: string | null; cobradoEm?: string | null }
export interface ConfigFin { quemVe: "eu" | "escolhidos" | "equipe"; pessoas?: Record<string, "ver" | "lancar">; metaSobra: number; pix?: string }
export const CONFIG_PADRAO: ConfigFin = { quemVe: "eu", pessoas: {}, metaSobra: 50, pix: "" };

export const CATEGORIAS = ["Equipe", "Ferramentas", "Anúncios da Spectra", "Impostos", "Contador e internet", "Outros"];
export const FORMAS = ["PIX", "Boleto", "Transferência", "Cartão de crédito", "Dinheiro", "Outro"];
export const CADA: { k: Cada; n: string }[] = [{ k: 1, n: "Todo mês" }, { k: 3, n: "A cada 3 meses" }, { k: 6, n: "A cada 6 meses" }, { k: 12, n: "Todo ano" }, { k: 0, n: "Uma vez só" }];

const nf = new Intl.NumberFormat("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
/** R$ 1.200 quando é redondo, R$ 1.200,50 quando não é. */
export const din = (v: number) => { const r = Math.round((v || 0) * 100) / 100; return `${r < 0 ? "−" : ""}R$ ${nf.format(Math.abs(r)).replace(/,00$/, "")}`; };
/** Aceita 1.200,50 / 1200,50 / 1200.50 / 1.200. */
export function lerValor(t: string): number {
  let s = t.replace(/[^\d.,]/g, "");
  if (s.includes(",")) s = s.replace(/\./g, "").replace(",", "."); else if (/^\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, "");
  const n = Number(s); return s && Number.isFinite(n) ? Math.round(n * 100) / 100 : NaN;
}
export const cent = (v: number) => Math.round(v * 100) / 100;

const ultimoDia = (ym: string) => { const [y, m] = ym.split("-").map(Number); return new Date(y, m, 0).getDate(); };
const noMes = (ym: string, dia: number) => `${ym}-${String(Math.min(Math.max(1, dia), ultimoDia(ym))).padStart(2, "0")}`;
const entre = (a: string, b: string) => { const [y, m] = a.split("-").map(Number), [y2, m2] = b.split("-").map(Number); return (y2 - y) * 12 + m2 - m; };
export const diasEntre = (a: string, b: string) => Math.round((parseDay(b).getTime() - parseDay(a).getTime()) / 864e5);

/** Dia do vencimento no mês, ou null se não vence nele. */
export function vence(r: Pick<Repete, "cada" | "inicio" | "dia" | "fim">, ym: string): string | null {
  if (!r.inicio) return null;
  if (!r.cada) return r.inicio.slice(0, 7) === ym ? r.inicio : null;
  const dia = r.dia || Number(r.inicio.slice(8, 10));
  // Começa depois do dia combinado: o primeiro vencimento é no mês seguinte.
  const m0 = r.inicio.slice(0, 7), primeiro = noMes(m0, dia) >= r.inicio ? m0 : addMonths(m0, 1);
  const n = entre(primeiro, ym);
  if (n < 0 || n % r.cada) return null;
  const d = noMes(ym, dia);
  return r.fim && d > r.fim ? null : d;
}

export interface Dados { contratos: Doc<ContratoFin>[]; despesas: Doc<DespesaFin>[]; equipe: Doc<PessoaFin>[]; baixas: Doc<Baixa>[]; clientes?: Pick<Doc<Cliente>, "id" | "foraDe">[] }
/** Ficou o mês inteiro sem estar ativo? O mês em que o cliente sai ou volta ainda conta. */
export const foraNoMes = (c: Pick<Cliente, "foraDe"> | undefined, ym: string) => !!c?.foraDe?.some((f) => (!f.de || f.de.slice(0, 7) < ym) && (!f.ate || f.ate.slice(0, 7) > ym));
export const idBaixa = (tipo: TipoBaixa, ref: string, mes: string) => `${tipo}_${ref}_${mes}`;

export type Situacao = "atrasado" | "hoje" | "vencer" | "pago";
export interface Lanc { id: string; tipo: TipoBaixa; ref: string; mes: string; dia: string; valor: number; /** Valor do cadastro, antes de um ajuste só deste mês. */ base: number; s: Situacao; pagoEm?: string | null; cobradoEm?: string | null }
export interface Receita extends Lanc { clienteId: string; contrato: Doc<ContratoFin> }
export interface Gasto extends Lanc { nome: string; categoria: string; cada: Cada; detalhe?: string; /** Quanto é de cada cliente; "" = geral. */ partes: Record<string, number>; despesa?: Doc<DespesaFin>; pessoa?: Doc<PessoaFin> }

function lanc(d: Dados, tipo: TipoBaixa, ref: string, mes: string, dia: string, base: number, hoje: string): Lanc {
  const id = idBaixa(tipo, ref, mes), b = d.baixas.find((x) => x.id === id);
  return { id, tipo, ref, mes, dia, base, valor: b?.valor ?? base, pagoEm: b?.pagoEm, cobradoEm: b?.cobradoEm, s: b?.pagoEm ? "pago" : dia < hoje ? "atrasado" : dia === hoje ? "hoje" : "vencer" };
}
const porDia = (a: Lanc, b: Lanc) => a.dia.localeCompare(b.dia) || a.id.localeCompare(b.id);

export const receitasDoMes = (d: Dados, ym: string, hoje = today()): Receita[] => d.contratos.flatMap((c) => {
  const dia = vence(c, ym); return dia ? [{ ...lanc(d, "receita", c.id, ym, dia, Number(c.valor) || 0, hoje), clienteId: c.clienteId, contrato: c }] : [];
}).sort(porDia);

/** Divide em centavos sem sobrar nem faltar: o último leva a diferença. */
function dividir(total: number, pesos: [string, number][]): Record<string, number> {
  const soma = pesos.reduce((s, [, p]) => s + p, 0), out: Record<string, number> = {}; let falta = cent(total);
  pesos.forEach(([k, p], i) => { const v = i === pesos.length - 1 ? falta : cent(soma ? total * p / soma : total / pesos.length); out[k] = cent((out[k] ?? 0) + v); falta = cent(falta - v); });
  return out;
}

/** O que cada pessoa recebe no mês: valor fixo por projeto, só enquanto o cliente está ativo, e porcentagem do que o cliente paga no mês. */
export function ganhosDaPessoa(p: PessoaFin, receitas: Receita[], fora: (clienteId: string) => boolean = () => false) {
  const partes: Record<string, number> = {}; const soma = (k: string, v: number) => { partes[k] = cent((partes[k] ?? 0) + v); };
  for (const r of p.regras ?? []) {
    if (r.tipo === "fixo" && r.clienteId && fora(r.clienteId)) continue;
    if (r.tipo === "fixo") soma(r.clienteId, (Number(r.valor) || 0) * (r.clienteId ? 1 : r.qtd ?? 1));
    else for (const x of receitas) if (!r.clienteId || x.clienteId === r.clienteId) soma(x.clienteId, x.valor * (Number(r.valor) || 0) / 100);
  }
  return { partes, total: cent(Object.values(partes).reduce((s, v) => s + v, 0)) };
}

export function gastosDoMes(d: Dados, ym: string, hoje = today(), receitas = receitasDoMes(d, ym, hoje)): Gasto[] {
  const out: Gasto[] = d.despesas.flatMap((x) => {
    const dia = vence(x, ym); if (!dia) return [];
    const l = lanc(d, "despesa", x.id, ym, dia, Number(x.valor) || 0, hoje);
    return [{ ...l, nome: x.nome, categoria: CATEGORIAS.includes(x.categoria) ? x.categoria : "Outros", cada: x.cada, despesa: x, partes: x.clientes?.length ? dividir(l.valor, x.clientes.map((c) => [c, 1])) : { "": l.valor } }];
  });
  for (const p of d.equipe) {
    const dia = vence({ cada: 1, inicio: p.inicio, dia: p.dia, fim: p.fim }, ym); if (!dia) continue;
    const g = ganhosDaPessoa(p, receitas, (id) => foraNoMes(d.clientes?.find((c) => c.id === id), ym)), l = lanc(d, "equipe", p.id, ym, dia, g.total, hoje);
    if (!l.valor && !l.pagoEm) continue;
    // Valor ajustado no mês: a diferença segue a mesma proporção entre os clientes.
    const partes = l.valor === g.total ? g.partes : g.total ? dividir(l.valor, Object.entries(g.partes)) : { "": l.valor };
    out.push({ ...l, nome: p.nome, detalhe: p.funcao, categoria: "Equipe", cada: 1, pessoa: p, partes });
  }
  return out.sort(porDia);
}

export const total = (l: Lanc[]) => cent(l.reduce((s, x) => s + x.valor, 0));
export function resumo(d: Dados, ym: string, hoje = today()) {
  const receitas = receitasDoMes(d, ym, hoje), gastos = gastosDoMes(d, ym, hoje, receitas);
  const entra = total(receitas), sai = total(gastos);
  return { ym, receitas, gastos, entra, sai, lucro: cent(entra - sai), recebido: total(receitas.filter((r) => r.s === "pago")), pago: total(gastos.filter((g) => g.s === "pago")) };
}
/** Em aberto e vencido antes do mês, até um ano para trás. */
export function atrasadosAntes(d: Dados, ym: string, hoje = today()) {
  const receitas: Receita[] = [], gastos: Gasto[] = [];
  for (let i = 12; i > 0; i--) { const m = addMonths(ym, -i), r = receitasDoMes(d, m, hoje); receitas.push(...r.filter((x) => x.s === "atrasado")); gastos.push(...gastosDoMes(d, m, hoje, r).filter((x) => x.s === "atrasado")); }
  return { receitas, gastos };
}

export interface LinhaCliente { clienteId: string; paga: number; direto: number; geral: number; sobra: number; pct: number | null }
/** Quanto sobra de cada cliente. Os gastos gerais são divididos pelo valor que cada um paga no mês. */
export function porCliente(r: ReturnType<typeof resumo>) {
  const m = new Map<string, { paga: number; direto: number }>(); const pega = (k: string) => { let x = m.get(k); if (!x) m.set(k, x = { paga: 0, direto: 0 }); return x; };
  for (const x of r.receitas) pega(x.clienteId).paga += x.valor;
  let gerais = 0; for (const g of r.gastos) for (const [k, v] of Object.entries(g.partes)) if (k) pega(k).direto += v; else gerais += v;
  const pagam = [...m].filter(([, x]) => x.paga > 0), geral = pagam.length ? dividir(gerais, pagam.map(([k, x]) => [k, x.paga])) : {};
  const linhas: LinhaCliente[] = [...m].map(([k, x]) => { const g = geral[k] ?? 0, sobra = cent(x.paga - x.direto - g); return { clienteId: k, paga: cent(x.paga), direto: cent(x.direto), geral: g, sobra, pct: x.paga ? Math.round(sobra / x.paga * 100) : null }; });
  return { linhas: linhas.sort((a, b) => (b.pct ?? -1e9) - (a.pct ?? -1e9)), direto: cent(linhas.reduce((s, l) => s + l.direto, 0)), gerais: cent(gerais) };
}

/** Contratos que acabam nos próximos 60 dias. */
export const acabando = (c: Doc<ContratoFin>[], hoje = today()) => c.filter((x) => x.cada && x.fim && x.fim >= hoje && diasEntre(hoje, x.fim) <= 60).sort((a, b) => a.fim!.localeCompare(b.fim!));
export const encerrado = (r: Repete, hoje = today()) => (r.cada ? !!r.fim && r.fim < hoje : r.inicio < hoje);

export const nomeMes = (ym: string) => MESES[Number(ym.slice(5, 7)) - 1];
/** 8 de janeiro: para usar dentro de frases. */
export const diaLongo = (d: string) => `${Number(d.slice(8))} de ${nomeMes(d)}`;
export const plDias = (n: number) => `${n} ${n === 1 ? "dia" : "dias"}`;
export function textoSituacao(l: Lanc, hoje = today(), fem = true) {
  if (l.s === "pago") return `${fem ? "Paga" : "Pago"} em ${diaLongo(l.pagoEm!)}`;
  const n = Math.abs(diasEntre(hoje, l.dia));
  return l.s === "atrasado" ? `${fem ? "Atrasada" : "Atrasado"} há ${plDias(n)}` : l.s === "hoje" ? "Vence hoje" : `Vence em ${plDias(n)}`;
}

/** Mensagem que abre pronta no WhatsApp. Quem envia é a pessoa. */
export function mensagemCobranca(r: Receita, quem: string, pix?: string, hoje = today()) {
  const dia = diaLongo(r.dia), que = r.contrato.cada === 1 ? `da mensalidade de ${nomeMes(r.mes)}` : `do pagamento de “${r.contrato.servico}”`;
  const quando = r.dia < hoje ? `que venceu em ${dia}. Se já pagou, me manda o comprovante, por favor?` : r.dia === hoje ? "que vence hoje." : `que vence em ${dia}.`;
  return [`Oi, tudo bem? Aqui é ${quem ? `${quem}, ` : ""}da Spectra.`, `Passando para lembrar ${que}, de ${din(r.valor)}, ${quando}`, pix ? `${r.dia < hoje ? "Se ainda não, a" : "A"} chave Pix é ${pix}.` : "", "Qualquer dúvida, é só me chamar."].filter(Boolean).join("\n\n");
}
export function linkWhatsApp(c: Pick<Cliente, "whatsapp"> | undefined, texto: string) {
  let n = (c?.whatsapp ?? "").replace(/\D/g, "").replace(/^0+/, ""); if (n && n.length <= 11) n = `55${n}`;
  return `https://wa.me/${n}?text=${encodeURIComponent(texto)}`;
}
