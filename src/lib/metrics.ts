import { today, thisMonth } from "./format";
import { postStatus, type Analise, type Briefing, type Cliente, type DataEstrategica, type KitVisual, type PerfilInstagram, type Post, type Tarefa } from "./types";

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

/** Logo definida: o arquivo que o cliente já tinha ou, se foi criada pelo Designer, depois do ok do cliente. */
export const logoPronta = (k?: KitVisual) => !!k?.logoId && (k.logoOrigem !== "criada" || !!k.logoConfirmada);
/** Conta como preenchido o kit que já tem cores e fontes (a logo tem etapa própria, antes). */
export const kitPreenchido = (k?: KitVisual) => !!(k?.cores?.length && k.fontes?.length);
/** Já há trabalho no kit além da logo. */
const kitIniciado = (k?: KitVisual) => !!(k && (k.cores?.length || k.fontes?.length || k.essencia || k.personalidade || k.posicionamento || k.tom || k.elementos || k.fotografia || k.direcionamento));

export interface EtapaTrilha {
  k: string; n: string; d: string; ok: boolean;
  /** Pode ser aberta: as anteriores estão concluídas, ou ela já tem algo salvo. */
  liberada: boolean;
  /** É a próxima a fazer. */
  agora: boolean;
  /** A primeira etapa que falta concluir antes desta, e a última delas (é depois dessa que esta abre). */
  falta?: { k: string; n: string }; depoisDe?: string;
}
export interface DadosTrilha { tarefas: Tarefa[]; briefing?: Briefing; analises: Analise[]; kit?: KitVisual; datas: DataEstrategica[]; posts: Post[]; /** Quem não vê Tarefas não fica preso na etapa 02. */ semTarefas?: boolean }

/** As 9 etapas do Onboarding, em ordem: cada uma só abre quando as anteriores terminam. O que já foi salvo fora de ordem continua acessível. */
export function trilhaOnboarding(c: Cliente, x: DadosTrilha): EtapaTrilha[] {
  const base = onboardingSteps(c, x.tarefas, x.briefing, x.analises), ano = new Date().getFullYear(), doAno = x.datas.filter((d) => d.ano === ano).length;
  const b = x.briefing, kitOk = kitPreenchido(x.kit), logoOk = logoPronta(x.kit);
  const perfil = x.analises.some((a) => !!(a as PerfilInstagram).atual?.posts?.length);
  const iniciada = [true, true, !!(b?.perguntas?.trim() || b?.contexto?.trim()), x.analises.some((a) => (a as PerfilInstagram).perfil !== true), !!x.kit?.logoId, kitIniciado(x.kit), false, false, false];
  const todas = [
    ...base.map((s, i) => (i === 1 && x.semTarefas ? { ...s, d: "Seu acesso não inclui as tarefas." } : s)),
    { k: "05", n: "Logo do cliente", d: logoOk ? "Logo oficial definida." : x.kit?.logoId ? "Logo escolhida. Falta o ok do cliente." : "Envie a logo que o cliente já tem ou peça a criação de uma.", ok: logoOk },
    { k: "06", n: "Identidade e padrão visual", d: kitOk ? "Cores e fontes no kit de marca." : "Conclui com cores e fontes no kit de marca.", ok: kitOk },
    // Data de outro ano também vale: a virada do ano não pode travar de novo quem já terminou.
    { k: "07", n: "Datas estratégicas", d: doAno ? `${doAno} data(s) salva(s) para este ano.` : x.datas.length ? "Nenhuma data para este ano ainda." : "Feriados e datas do nicho para o calendário.", ok: x.datas.length > 0 },
    { k: "08", n: "Primeiro calendário de conteúdo", d: x.posts.length ? `${x.posts.length} conteúdo(s) no calendário.` : "O Estrategista monta com a estratégia, a identidade e as datas.", ok: x.posts.length > 0 },
    { k: "09", n: "Estruturação do perfil", d: perfil ? "Bio, destaques e projeção do feed prontos." : "Bio, destaques com capa e projeção do feed do Instagram.", ok: perfil },
  ];
  const falta = todas.filter((s, i) => !s.ok && !(i === 1 && x.semTarefas));
  return todas.map((s, i) => {
    const anteriores = falta.filter((f) => f.k < s.k), antes = anteriores[0];
    return { ...s, liberada: s.ok || !antes || iniciada[i], agora: falta[0]?.k === s.k, falta: antes && { k: antes.k, n: antes.n }, depoisDe: anteriores[anteriores.length - 1]?.k };
  });
}
/** Endereço de cada etapa dentro do cliente. */
export const enderecoEtapa = (clienteId: string, k: string) => `/clientes/${clienteId}${({ "02": "/tarefas", "03": "#briefing", "04": "#analise", "05": "#logo", "06": "#visual", "07": "#datas", "08": "/conteudo", "09": "#perfil" } as Record<string, string>)[k] ?? ""}`;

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
