import { useEffect, useState } from "react";
import { useDocs, useRows } from "./db";
import { sb } from "./supabase";
import type { Agente, Aprovacao, Cliente, Execucao, Memoria, Oportunidade, Post, Tarefa, XpEvento } from "./types";

export const useClientes = () => {
  const r = useDocs<Cliente>("clientes");
  return { ...r, ativos: r.items.filter((c) => !c.excluido).sort((a, b) => a.nome.localeCompare(b.nome)), lixeira: r.items.filter((c) => c.excluido) };
};
export const useOportunidades = () => useDocs<Oportunidade>("oportunidades");
export const usePosts = (clienteId?: string) => useDocs<Post>("posts", clienteId ? [["clienteId", clienteId]] : []);
export const useTarefas = (clienteId?: string) => useDocs<Tarefa>("tarefas", clienteId ? [["clienteId", clienteId]] : []);

export const useAgentes = () => useRows<Agente>("agentes", (q) => q.select("*").order("nome"));
export const useAprovacoes = (status?: Aprovacao["status"]) =>
  useRows<Aprovacao>("aprovacoes", (q) => { const b = q.select("*").order("criado_em", { ascending: false }).limit(300); return status ? b.eq("status", status) : b; }, [status]);
export const useExecucoes = (limit = 300) => useRows<Execucao>("agente_execucoes", (q) => q.select("*").order("criado_em", { ascending: false }).limit(limit), [limit]);
export const useMemoria = (clienteId: string) =>
  useRows<Memoria>("marca_memoria", (q) => q.select("*").eq("cliente_id", clienteId).order("criado_em", { ascending: false }), [clienteId]);
export const useXp = () => useRows<XpEvento>("xp_eventos", (q) => q.select("*").order("criado_em", { ascending: false }).limit(5000));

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
