import { useEffect, useState } from "react";
import { recarregar, useRows } from "./db";
import { sb } from "./supabase";
import type { Aprovacao, Batimento, Demanda, PropostaHabilidade, StatusDemanda } from "./types";

/** Ordem combinada com o Pedro: Redator → Estrategista → Designer. */
export const ESPECIALISTAS = ["redator", "espiao", "estrategista", "designer", "gerente", "financeiro", "editor_video", "analista"];

export const STATUS_DEMANDA: Record<StatusDemanda, [string, string]> = {
  na_fila: ["Na fila", "violet"],
  em_producao: ["Em produção", "warn"],
  entregue: ["Entregue", "ok"],
  erro: ["Erro", "bad"],
  aguardando_cota: ["Aguardando cota", "warn"],
  aguardando_resposta: ["Esperando sua resposta", "warn"],
  cancelada: ["Cancelada", ""],
};

/** O Mac manda sinal a cada verificação (5 min); com folga, 12 min sem sinal = desligado. */
export const ONLINE_MS = 12 * 60 * 1000;

export const useDemandas = (clienteId?: string) =>
  useRows<Demanda>("demandas", (q) => {
    const b = q.select("*").order("criado_em", { ascending: false }).limit(300);
    return clienteId ? b.eq("cliente_id", clienteId) : b;
  }, [clienteId]);

/** Trabalho em andamento há menos que isso (o banco devolve à fila depois de 45 min) = Mac ligado. */
const TRABALHANDO_MS = 45 * 60 * 1000;

/** Situação dos Macs: se algum está ligado e quais especialistas ele declara rodar. */
export function useMacs() {
  const { rows, loading } = useRows<Batimento>("especialistas_batimento", (q) => q.select("*").order("visto_em", { ascending: false }));
  // O sinal só sai no começo da rodada: num trabalho longo ele envelhece, mas o Mac está ligado e ocupado.
  const { rows: fazendo } = useRows<Pick<Demanda, "pego_em">>("demandas", (q) => q.select("pego_em").eq("status", "em_producao").order("pego_em", { ascending: false }).limit(1));
  const [agora, setAgora] = useState(Date.now());
  useEffect(() => { const t = setInterval(() => setAgora(Date.now()), 60_000); return () => clearInterval(t); }, []);
  const comSinal = rows.filter((r) => agora - new Date(r.visto_em).getTime() < ONLINE_MS);
  const ocupado = !!fazendo[0]?.pego_em && agora - new Date(fazendo[0].pego_em).getTime() < TRABALHANDO_MS;
  const online = comSinal.length || !ocupado ? comSinal : rows.slice(0, 1);
  const prontos = new Set(rows.flatMap((r) => (Array.isArray(r.info?.especialistas) ? r.info.especialistas : [])));
  const aprendizados: Record<string, { total: number; ultimos: string[] }> = {};
  for (const r of [...rows].reverse()) Object.assign(aprendizados, r.info?.aprendizados ?? {});
  return { macs: rows, online, prontos, aprendizados, loading, ultimo: rows[0]?.visto_em ?? null };
}

/** Tarefas que cada especialista sabe fazer no Mac (as outras ações do agente seguem pela API). */
export const TIPOS_MAC: Record<string, string[]> = {
  redator: ["escrever_post", "reescrever_com_feedback"],
  estrategista: ["gerar_calendario", "gerar_briefing", "gerar_analise", "buscar_datas", "extrair_memoria"],
  espiao: ["sugerir_concorrentes", "estudar_concorrentes"],
  designer: ["criar_arte", "criar_logo", "criar_kit_visual", "estruturar_perfil"],
  gerente: ["planejar_semana"],
  financeiro: ["preparar_cobranca"], // sem valores: quem mostra os atrasos e abre a mensagem é a tela Financeiro
  editor_video: ["preparar_pedido"],
  analista: ["analisar_resultados"],
  qa: ["revisar_publicacao"],
};
/** Pedidos que o Mac faz: nunca vão para a IA paga. */
export const rodaNoMac = (agente: string, acao: string) => (TIPOS_MAC[agente] ?? []).includes(acao);

export async function pedirAoEspecialista(d: Pick<Demanda, "agente_id" | "cliente_id" | "tipo" | "titulo" | "instrucoes" | "prioridade"> & { entrada?: Record<string, unknown> }) {
  let entrada = d.entrada ?? {};
  if (d.tipo === "gerar_analise" && d.cliente_id && !entrada.materiais) {
    // O Estrategista parte do que a equipe já escreveu nos campos da análise.
    const { data } = await sb.from("analises").select("data").eq("cliente_id", d.cliente_id).eq("data->>materiais", "true").limit(1);
    const mat = data?.[0]?.data as Record<string, unknown> | undefined;
    if (mat) { const { clienteId: _c, materiais: _m, prints: _p, ...campos } = mat; entrada = { ...entrada, materiais: campos }; }
  }
  const { error } = await sb.from("demandas").insert({ ...d, entrada });
  if (error) throw error;
  recarregar("demandas"); // o andamento aparece na hora, de onde quer que o pedido tenha saído
}

export async function mudarDemanda(id: string, status: StatusDemanda) {
  const patch: Partial<Demanda> = { status, atualizado_em: new Date().toISOString() };
  if (status === "na_fila") patch.erro = null;
  const { error } = await sb.from("demandas").update(patch).eq("id", id);
  if (error) throw error;
}

/** Se a aprovação veio de um especialista do Mac, o ajuste volta para ele como demanda nova (sem usar API paga). */
export async function ajusteParaEspecialista(a: Aprovacao, feedback: string): Promise<boolean> {
  const { data } = await sb.from("demandas").select("*").eq("aprovacao_id", a.id).maybeSingle();
  const orig = data as Demanda | null;
  if (!orig) return false;
  await pedirAoEspecialista({
    agente_id: orig.agente_id, cliente_id: orig.cliente_id, tipo: orig.tipo, prioridade: orig.prioridade,
    titulo: `Ajuste: ${orig.titulo}`, instrucoes: orig.instrucoes,
    entrada: { ...orig.entrada, demanda_anterior: orig.id, entrega_anterior: a.conteudo, ajuste_pedido: feedback },
  });
  return true;
}

export const usePropostas = () =>
  useRows<PropostaHabilidade>("propostas_habilidade", (q) => q.select("*").order("criado_em", { ascending: false }).limit(100));

export async function decidirProposta(id: string, status: "aprovada" | "rejeitada", comentario: string, por?: string) {
  const { error } = await sb.from("propostas_habilidade")
    .update({ status, comentario: comentario.trim() || null, decidido_por: por ?? null, decidido_em: new Date().toISOString() })
    .eq("id", id).eq("status", "pendente");
  if (error) throw error;
}

/** Diferença linha a linha (habilidades são textos curtos). */
export function diffLinhas(antes: string, depois: string): { t: "=" | "+" | "-"; l: string }[] {
  const a = antes.split("\n"), b = depois.split("\n");
  const m = a.length, n = b.length;
  const L: number[][] = Array.from({ length: m + 1 }, () => new Array(n + 1).fill(0));
  for (let i = m - 1; i >= 0; i--) for (let j = n - 1; j >= 0; j--) L[i][j] = a[i] === b[j] ? L[i + 1][j + 1] + 1 : Math.max(L[i + 1][j], L[i][j + 1]);
  const out: { t: "=" | "+" | "-"; l: string }[] = [];
  let i = 0, j = 0;
  while (i < m && j < n) {
    if (a[i] === b[j]) { out.push({ t: "=", l: a[i] }); i++; j++; }
    else if (L[i + 1][j] >= L[i][j + 1]) out.push({ t: "-", l: a[i++] });
    else out.push({ t: "+", l: b[j++] });
  }
  while (i < m) out.push({ t: "-", l: a[i++] });
  while (j < n) out.push({ t: "+", l: b[j++] });
  return out;
}

/** Pede ao Designer do Mac para analisar os arquivos da marca e montar o kit. Não duplica pedido que ainda está na fila. */
export async function pedirKitVisual(clienteId: string, clienteNome: string, motivo: string, foco?: "logo" | "elementos") {
  const { data } = await sb.from("demandas").select("id").eq("agente_id", "designer").eq("tipo", "criar_kit_visual")
    .eq("cliente_id", clienteId).eq("status", "na_fila").limit(1);
  if (data?.length) return false;
  await pedirAoEspecialista({
    agente_id: "designer", cliente_id: clienteId, tipo: "criar_kit_visual", prioridade: "normal",
    titulo: `${foco === "logo" ? "Logo" : foco === "elementos" ? "Elementos" : "Kit visual"}: ${clienteNome}`,
    instrucoes: motivo, entrada: foco ? { foco } : {},
  });
  return true;
}
