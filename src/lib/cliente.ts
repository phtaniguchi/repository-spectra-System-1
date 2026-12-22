// O ok do cliente antes de publicar. Quem grava é só o servidor (portal_responder e cliente_liberar); aqui a equipe lê.
import { useMemo } from "react";
import { recarregar, useRows } from "./db";
import { useClientes } from "./hooks";
import { sb } from "./supabase";
import { postStatus, type Cliente, type EtapaKey, type Post } from "./types";

export interface RespostaCliente { post_id: string; cliente_id: string; status: "aprovado" | "equipe" | "ajuste" | "vencida"; etapas: EtapaKey[] | null; nota: string | null; em: string }

export function useRespostas(clienteId?: string) {
  const { rows, loading } = useRows<RespostaCliente>("post_cliente", (q) => { const b = q.select("post_id,cliente_id,status,etapas,nota,em").limit(5000); return clienteId ? b.eq("cliente_id", clienteId) : b; }, [clienteId]);
  const respostas = useMemo(() => new Map(rows.map((r) => [r.post_id, r])), [rows]);
  return { respostas, loading };
}

/** Quem dá o ok final neste cliente. Sem escolha, é o próprio cliente. */
export const equipeAprova = (c?: Pick<Cliente, "quemAprova"> | null) => c?.quemAprova === "equipe";

/** Situação de um post com o cliente, já considerando a escolha feita no cadastro dele. */
export function useSituacaoCliente(clienteId?: string) {
  const { respostas, loading } = useRespostas(clienteId);
  const { ativos, loading: lendo } = useClientes();
  const daEquipe = useMemo(() => new Set(ativos.filter(equipeAprova).map((c) => c.id)), [ativos]);
  return { respostas, loading: loading || lendo, situacao: (p: Post, id?: string) => situacaoCliente(p, id ? respostas.get(id) : undefined, daEquipe.has(p.clienteId)) };
}

export type SituacaoCliente = "aprovou" | "liberado" | "equipe" | "esperando" | "ajuste";
export const ROTULO_CLIENTE: Record<SituacaoCliente, [string, string]> = {
  aprovou: ["Cliente aprovou", "ok"], liberado: ["Liberado pela equipe", "ok"], equipe: ["Pronto para publicar", "ok"],
  esperando: ["Esperando o cliente", "warn"], ajuste: ["Cliente pediu ajuste", "bad"],
};

/** Onde o post está com o cliente (null = ainda não chegou nele, ou já foi publicado). */
export function situacaoCliente(p: Post, r: RespostaCliente | undefined, daEquipe: boolean): SituacaoCliente | null {
  if (p.publicacao === "Publicado") return null;
  if (postStatus(p) !== "Aprovado") return r?.status === "ajuste" ? "ajuste" : null;
  return r?.status === "aprovado" ? "aprovou" : daEquipe ? "equipe" : r?.status === "equipe" ? "liberado" : "esperando";
}

/** A equipe libera um post só, sem esperar o cliente. Vale para a versão atual. */
export async function liberarSemCliente(postId: string) {
  const { error } = await sb.rpc("cliente_liberar", { p_post: postId });
  if (error) throw error;
  recarregar("post_cliente");
}

/** Copia o link do portal deste cliente. Devolve false quando ele ainda não tem link ativo. */
export async function copiarPortal(clienteId: string): Promise<boolean> {
  const { data, error } = await sb.from("portal_acessos").select("token,ativo").eq("cliente_id", clienteId).maybeSingle();
  if (error) throw error;
  if (!data?.ativo) return false;
  await navigator.clipboard.writeText(`${location.origin}/p/${data.token}`);
  return true;
}
