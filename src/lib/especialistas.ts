import { useEffect, useState } from "react";
import { useRows } from "./db";
import { sb } from "./supabase";
import type { Aprovacao, Batimento, Demanda, StatusDemanda } from "./types";

/** Ordem combinada com o Pedro: Redator → Estrategista → Designer. */
export const ESPECIALISTAS = ["redator", "estrategista", "designer"];

export const STATUS_DEMANDA: Record<StatusDemanda, [string, string]> = {
  na_fila: ["Na fila", "violet"],
  em_producao: ["Em produção", "warn"],
  entregue: ["Entregue", "ok"],
  erro: ["Erro", "bad"],
  aguardando_cota: ["Aguardando cota", "warn"],
  cancelada: ["Cancelada", ""],
};

/** O Mac manda sinal a cada verificação (5 min); com folga, 12 min sem sinal = desligado. */
export const ONLINE_MS = 12 * 60 * 1000;

export const useDemandas = (clienteId?: string) =>
  useRows<Demanda>("demandas", (q) => {
    const b = q.select("*").order("criado_em", { ascending: false }).limit(300);
    return clienteId ? b.eq("cliente_id", clienteId) : b;
  }, [clienteId]);

/** Situação dos Macs: se algum está ligado e quais especialistas ele declara rodar. */
export function useMacs() {
  const { rows, loading } = useRows<Batimento>("especialistas_batimento", (q) => q.select("*").order("visto_em", { ascending: false }));
  const [agora, setAgora] = useState(Date.now());
  useEffect(() => { const t = setInterval(() => setAgora(Date.now()), 60_000); return () => clearInterval(t); }, []);
  const online = rows.filter((r) => agora - new Date(r.visto_em).getTime() < ONLINE_MS);
  const prontos = new Set(rows.flatMap((r) => (Array.isArray(r.info?.especialistas) ? r.info.especialistas : [])));
  return { macs: rows, online, prontos, loading, ultimo: rows[0]?.visto_em ?? null };
}

export async function pedirAoEspecialista(d: Pick<Demanda, "agente_id" | "cliente_id" | "tipo" | "titulo" | "instrucoes" | "prioridade"> & { entrada?: Record<string, unknown> }) {
  const { error } = await sb.from("demandas").insert({ ...d, entrada: d.entrada ?? {} });
  if (error) throw error;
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
