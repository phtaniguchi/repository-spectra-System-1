// A resposta do cliente no portal. Quem grava é só o servidor (função portal_responder); aqui a equipe apenas lê.
import { useMemo } from "react";
import { useRows } from "./db";
import { sb } from "./supabase";
import { postStatus, type EtapaKey, type Post } from "./types";

export interface RespostaCliente { post_id: string; cliente_id: string; status: "aprovado" | "ajuste" | "vencida"; etapas: EtapaKey[] | null; nota: string | null; em: string }

export function useRespostas(clienteId?: string) {
  const { rows, loading } = useRows<RespostaCliente>("post_cliente", (q) => { const b = q.select("post_id,cliente_id,status,etapas,nota,em").limit(5000); return clienteId ? b.eq("cliente_id", clienteId) : b; }, [clienteId]);
  const respostas = useMemo(() => new Map(rows.map((r) => [r.post_id, r])), [rows]);
  return { respostas, loading };
}

export type SituacaoCliente = "aprovou" | "esperando" | "ajuste";
export const ROTULO_CLIENTE: Record<SituacaoCliente, [string, string]> = { aprovou: ["Cliente aprovou", "ok"], esperando: ["Esperando o cliente", "warn"], ajuste: ["Cliente pediu ajuste", "bad"] };

/** Onde o post está com o cliente (null = ainda não chegou nele, ou já foi publicado). */
export function situacaoCliente(p: Post, r?: RespostaCliente): SituacaoCliente | null {
  if (p.publicacao === "Publicado") return null;
  if (postStatus(p) === "Aprovado") return r?.status === "aprovado" ? "aprovou" : "esperando";
  return r?.status === "ajuste" ? "ajuste" : null;
}

/** Copia o link do portal deste cliente. Devolve false quando ele ainda não tem link ativo. */
export async function copiarPortal(clienteId: string): Promise<boolean> {
  const { data, error } = await sb.from("portal_acessos").select("token,ativo").eq("cliente_id", clienteId).maybeSingle();
  if (error) throw error;
  if (!data?.ativo) return false;
  await navigator.clipboard.writeText(`${location.origin}/p/${data.token}`);
  return true;
}
