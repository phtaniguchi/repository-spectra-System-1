import { today, thisMonth } from "./format";
import { postStatus, type Analise, type Briefing, type Cliente, type Post, type Tarefa } from "./types";

export const isLate = (t: Tarefa) => t.status !== "Concluída" && !t.arquivada && !!t.data && t.data < today();
export const isToday = (t: Tarefa) => t.status !== "Concluída" && !t.arquivada && t.data === today();
export const isOpen = (t: Tarefa) => t.status !== "Concluída" && !t.arquivada;

export function onboardingSteps(c: Cliente, tarefas: Tarefa[], briefing?: Briefing, analises: Analise[] = []) {
  const aprovada = analises.some((a) => a.aprovada);
  return [
    { k: "01", n: "Espaço do cliente", d: "Cadastro criado e vinculado ao projeto.", ok: !!c.nome },
    { k: "02", n: "Escopo nas tarefas", d: `${tarefas.length} tarefa(s) cadastrada(s) para este cliente.`, ok: tarefas.length > 0 },
    { k: "03", n: "Briefing e contexto", d: "Respostas, nicho e contexto do projeto salvos.", ok: !!briefing?.respostas?.trim() },
    { k: "04", n: "Pesquisa e estratégia", d: aprovada ? "Arquivo de estratégia aprovado para os calendários." : "Concorrentes, público, mercado e tendências em um arquivo só.", ok: aprovada },
  ];
}

/** Energia do cliente (0–100): 40% onboarding + 30% calendário do mês aprovado + 30% entregas no prazo. */
export function energyOf(c: Cliente, tarefas: Tarefa[], posts: Post[], briefing?: Briefing, analises: Analise[] = []) {
  const st = onboardingSteps(c, tarefas, briefing, analises);
  const ob = (st.filter((s) => s.ok).length / st.length) * 100;
  const mes = posts.filter((p) => (p.mes ?? p.data?.slice(0, 7)) === thisMonth());
  const cal = mes.length ? (mes.filter((p) => postStatus(p) === "Aprovado").length / mes.length) * 100 : 0;
  const abertas = tarefas.filter(isOpen);
  const prazo = abertas.length ? (abertas.filter((t) => !isLate(t)).length / abertas.length) * 100 : 100;
  return { energia: Math.round(ob * 0.4 + cal * 0.3 + prazo * 0.3), onboarding: Math.round(ob), calendario: Math.round(cal), prazo: Math.round(prazo) };
}
export const energyColor = (v: number) => (v >= 60 ? "var(--ok)" : v >= 35 ? "var(--warn)" : "var(--danger)");
