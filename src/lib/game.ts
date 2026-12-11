/**
 * Sistema de jogo no modelo agente.
 * Os agentes fazem o trabalho; as pessoas ganham XP por supervisionar bem, ensinar os agentes
 * e pelo resultado dos clientes. Atraso nunca tira XP: baixa a energia do cliente.
 */
import { sb } from "./supabase";

export const NIVEIS = [
  { n: 1, nome: "Faísca", min: 0, mimo: "Avatar com contorno" },
  { n: 2, nome: "Prisma", min: 500, mimo: "Moldura violeta" },
  { n: 3, nome: "Feixe", min: 1500, mimo: "Moldura âmbar no menu" },
  { n: 4, nome: "Espectro", min: 4000, mimo: "Tema escuro exclusivo" },
  { n: 5, nome: "Supernova", min: 10000, mimo: "Assinatura animada no ranking" },
];

export function levelOf(xp: number) {
  let cur = NIVEIS[0];
  for (const l of NIVEIS) if (xp >= l.min) cur = l;
  const next = NIVEIS.find((l) => l.min > xp);
  const pct = next ? Math.round(((xp - cur.min) / (next.min - cur.min)) * 100) : 100;
  return { ...cur, next, pct };
}

export type XpTipo =
  | "aprovar_rapido" | "aprovar" | "feedback_ensina" | "erro_pego" | "aprovado_cliente_1a"
  | "meta_cliente" | "oportunidade_ganha" | "contrato_renovado" | "margem_meta"
  | "memoria_marca" | "playbook_criado" | "captacao_entregue" | "caixa_zero" | "onboarding_completo";

export const RECOMPENSAS: Record<XpTipo, { pts: number; n: string; regra: string; grupo: "Supervisão" | "Ensino" | "Resultado" | "Eficiência"; breve?: boolean }> = {
  aprovar_rapido: { pts: 10, n: "Decidir item da fila em até 4h", regra: "Por item; conta para quem decidiu", grupo: "Supervisão" },
  aprovar: { pts: 5, n: "Decidir item da fila", regra: "Por item", grupo: "Supervisão" },
  erro_pego: { pts: 15, n: "Pegar erro antes do cliente", regra: "Ajuste/rejeição com motivo de compliance ou de fato", grupo: "Supervisão" },
  caixa_zero: { pts: 10, n: "Fila de aprovação zerada", regra: "1x por dia", grupo: "Supervisão" },
  feedback_ensina: { pts: 10, n: "Feedback que ensina o agente", regra: "Ajuste com explicação que vira memória da marca", grupo: "Ensino" },
  memoria_marca: { pts: 5, n: "Adicionar regra ao cérebro da marca", regra: "Máx. 10/dia", grupo: "Ensino" },
  playbook_criado: { pts: 40, n: "Criar ou melhorar um playbook", regra: "Até 3 por dia", grupo: "Ensino" },
  aprovado_cliente_1a: { pts: 20, n: "Cliente aprova de primeira", regra: "Para quem supervisionou o item", grupo: "Resultado", breve: true },
  meta_cliente: { pts: 100, n: "Meta do cliente batida no mês", regra: "Por cliente por mês", grupo: "Resultado", breve: true },
  oportunidade_ganha: { pts: 200, n: "Oportunidade ganha", regra: "Precisa de contrato ativo", grupo: "Resultado" },
  contrato_renovado: { pts: 150, n: "Contrato renovado", regra: "Por renovação", grupo: "Resultado", breve: true },
  margem_meta: { pts: 50, n: "Margem do cliente acima da meta", regra: "Por cliente por mês", grupo: "Eficiência", breve: true },
  onboarding_completo: { pts: 150, n: "Onboarding completo", regra: "1x por cliente", grupo: "Eficiência" },
  captacao_entregue: { pts: 15, n: "Captação entregue para o editor", regra: "Por pasta com brutos", grupo: "Eficiência" },
};

const LIMITE_DIA: Partial<Record<XpTipo, number>> = { memoria_marca: 10, caixa_zero: 1, playbook_criado: 3 };

export async function giveXp(tipo: XpTipo, ref?: string, clienteId?: string | null) {
  const { data } = await sb.auth.getUser();
  if (!data.user) return;
  const limite = LIMITE_DIA[tipo];
  if (limite) {
    const inicio = new Date(); inicio.setHours(0, 0, 0, 0);
    const { count } = await sb.from("xp_eventos").select("id", { count: "exact", head: true }).eq("user_id", data.user.id).eq("tipo", tipo).gte("criado_em", inicio.toISOString());
    if ((count ?? 0) >= limite) return;
  }
  await sb.from("xp_eventos").insert({ user_id: data.user.id, tipo, pontos: RECOMPENSAS[tipo].pts, ref: ref ?? null, cliente_id: clienteId ?? null });
}

export const CONQUISTAS = [
  { k: "faisca", n: "Faísca", d: "Ativar a conta" },
  { k: "primeira_decisao", n: "Primeira decisão", d: "Decidir 1 item da fila" },
  { k: "caixa_zero", n: "Caixa zero", d: "Fila zerada 7 dias seguidos" },
  { k: "professor", n: "Professor de agentes", d: "25 feedbacks que viraram memória" },
  { k: "guardiao", n: "Guardião da marca", d: "10 erros pegos antes do cliente" },
  { k: "primeira_parceria", n: "Primeira parceria", d: "Ganhar uma oportunidade" },
  { k: "mes_fechado", n: "Mês fechado", d: "Calendário do mês aprovado" },
  { k: "sem_retrabalho", n: "Sem retrabalho", d: "10 posts aprovados de primeira pelo cliente" },
  { k: "maestro", n: "Maestro", d: "5 playbooks ativos" },
  { k: "meta_batida", n: "Meta batida", d: "Cliente bate a meta 3 meses seguidos" },
  { k: "margem", n: "Margem saudável", d: "Todos os clientes acima da margem-alvo" },
  { k: "onboarding", n: "Onboarding completo", d: "Etapas 01–07 de um cliente" },
  { k: "diretor", n: "Diretor de cena", d: "10 captações entregues" },
  { k: "parceiro_agil", n: "Parceiro ágil", d: "Cliente aprova em até 2 dias" },
];

/** Energia do cliente (0–100): 40% onboarding + 30% calendário do mês aprovado + 30% entregas no prazo. */
export function clientEnergy(onboardingPct: number, calendarioPct: number, prazoPct: number) {
  return Math.round(onboardingPct * 0.4 + calendarioPct * 0.3 + prazoPct * 0.3);
}
export const energyColor = (v: number) => (v >= 60 ? "var(--ok)" : v >= 35 ? "var(--warn)" : "var(--danger)");
