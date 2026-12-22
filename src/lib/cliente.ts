// A resposta do cliente no portal. Uma aprovação basta, da equipe ou dele. Quem grava é só o servidor (portal_responder); aqui a equipe lê.
import { useMemo } from "react";
import { useRows } from "./db";
import { sb } from "./supabase";
import { ETAPAS_POST, postStatus, type EtapaKey, type Post } from "./types";

export interface RespostaCliente { post_id: string; cliente_id: string; status: "aprovado" | "ajuste" | "vencida"; etapas: EtapaKey[] | null; nota: string | null; em: string }

export function useRespostas(clienteId?: string) {
  const { rows, loading } = useRows<RespostaCliente>("post_cliente", (q) => { const b = q.select("post_id,cliente_id,status,etapas,nota,em").limit(5000); return clienteId ? b.eq("cliente_id", clienteId) : b; }, [clienteId]);
  const respostas = useMemo(() => new Map(rows.map((r) => [r.post_id, r])), [rows]);
  return { respostas, loading };
}

export type SituacaoCliente = "aprovou" | "ajuste";
export const ROTULO_CLIENTE: Record<SituacaoCliente, [string, string]> = { aprovou: ["Cliente aprovou", "ok"], ajuste: ["Cliente pediu ajuste", "bad"] };

/** O que o cliente respondeu sobre este post (null = nada que ainda valha). */
export function situacaoCliente(p: Post, r?: RespostaCliente): SituacaoCliente | null {
  if (p.publicacao === "Publicado") return null;
  if (postStatus(p) === "Aprovado") return r?.status === "aprovado" ? "aprovou" : null;
  return r?.status === "ajuste" ? "ajuste" : null;
}

/** O cliente já pode aprovar este post no portal? Mesma regra do banco (_cliente_ve). */
export const clienteDecide = (p: Post, temEntregaDeAgente: boolean) => !temEntregaDeAgente && p.publicacao !== "Publicado" && postStatus(p) === "Em aprovação"
  && p.etapas.midia.itens.length > 0 && ETAPAS_POST.every(({ k }) => ["Aprovado", "Em aprovação"].includes(p.etapas[k].status));

/** Copia o link do portal deste cliente. Devolve false quando ele ainda não tem link ativo. */
export async function copiarPortal(clienteId: string): Promise<boolean> {
  const { data, error } = await sb.from("portal_acessos").select("token,ativo").eq("cliente_id", clienteId).maybeSingle();
  if (error) throw error;
  if (!data?.ativo) return false;
  await navigator.clipboard.writeText(`${location.origin}/p/${data.token}`);
  return true;
}
