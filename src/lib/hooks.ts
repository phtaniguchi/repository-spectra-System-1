import { useEffect, useMemo, useState } from "react";
import { useDocs, useRows } from "./db";
import { sb } from "./supabase";
import { useDemandas } from "./especialistas";
import { montarFila } from "./fila";
import { useAuth } from "./auth";
import { lancaFinanceiro, veFinanceiro } from "./acesso";
import type { Agente, Aprovacao, Cliente, Execucao, Memoria, Oportunidade, Post, Tarefa } from "./types";

export const useClientes = () => {
  const r = useDocs<Cliente>("clientes");
  return { ...r, ativos: r.items.filter((c) => !c.excluido).sort((a, b) => a.nome.localeCompare(b.nome)), lixeira: r.items.filter((c) => c.excluido) };
};
/** O valor e os contratos ficam em fin_crm, que só lê quem vê o Financeiro. `valores` diz se a pessoa vê; `lanca`, se pode mudar. */
export const useOportunidades = () => {
  const { me } = useAuth(), valores = veFinanceiro(me);
  const r = useDocs<Oportunidade>("oportunidades"), f = useDocs<Pick<Oportunidade, "valor" | "contratos">>("fin_crm", [], valores);
  const items = useMemo(() => { const m = new Map(f.items.map((x) => [x.id, x])); return r.items.map((o) => ({ ...o, ...m.get(o.id) })); }, [r.items, f.items]);
  return { ...r, items, loading: r.loading || f.loading, valores, lanca: lancaFinanceiro(me) };
};
export const usePosts = (clienteId?: string) => useDocs<Post>("posts", clienteId ? [["clienteId", clienteId]] : []);
export const useTarefas = (clienteId?: string) => useDocs<Tarefa>("tarefas", clienteId ? [["clienteId", clienteId]] : []);

export const useAgentes = () => useRows<Agente>("agentes", (q) => q.select("*").order("nome"));
export const useAprovacoes = (status?: Aprovacao["status"]) =>
  useRows<Aprovacao>("aprovacoes", (q) => { const b = q.select("*").order("criado_em", { ascending: false }).limit(300); return status ? b.eq("status", status) : b; }, [status]);
/** Tudo o que espera decisão: posts (por etapa) e as outras entregas dos agentes. */
export function useFila(clienteId?: string) {
  const a = useAprovacoes("pendente"), p = usePosts(clienteId), d = useDemandas(clienteId);
  const fila = useMemo(() => montarFila(clienteId ? a.rows.filter((x) => x.cliente_id === clienteId) : a.rows, p.items, d.rows), [a.rows, p.items, d.rows, clienteId]);
  return { ...fila, total: fila.cartoes.length + fila.outras.length, posts: p.items, demandas: d.rows, loading: a.loading || p.loading || d.loading };
}
export const useExecucoes = (limit = 300) => useRows<Execucao>("agente_execucoes", (q) => q.select("*").order("criado_em", { ascending: false }).limit(limit), [limit]);
export const useMemoria = (clienteId: string) =>
  useRows<Memoria>("marca_memoria", (q) => q.select("*").eq("cliente_id", clienteId).order("criado_em", { ascending: false }), [clienteId]);

/** Recarrega quando o botão "Atualizar indicadores" é usado. */
export function useRefreshTick() {
  const [n, setN] = useState(0);
  useEffect(() => {
    const f = () => setN((x) => x + 1);
    window.addEventListener("atualizar", f);
    return () => window.removeEventListener("atualizar", f);
  }, []);
  return n;
}

export async function custoPorCliente(desdeIso: string) {
  const { data } = await sb.from("agente_execucoes").select("cliente_id,custo_usd").gte("criado_em", desdeIso).limit(10000);
  const m = new Map<string, number>();
  for (const r of data ?? []) m.set(r.cliente_id ?? "_", (m.get(r.cliente_id ?? "_") ?? 0) + Number(r.custo_usd));
  return m;
}
