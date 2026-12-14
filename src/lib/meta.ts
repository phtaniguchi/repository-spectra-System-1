// Conexão com a Meta: cada cliente conecta as próprias contas pelo login do Facebook ou do Instagram.
// As chaves de acesso nunca chegam ao navegador; aqui só aparecem nomes, @ e situação.
import { useCallback, useEffect, useState } from "react";
import { sb, SUPA_URL } from "./supabase";

export type ViaMeta = "facebook" | "instagram";
export interface MetaConexao { id: string; cliente_id: string; rede: "facebook" | "instagram"; via: ViaMeta; conta_id: string; nome?: string; usuario?: string;
  foto_url?: string; pagina_id?: string; status: "ativa" | "expirada" | "desconectada" | "erro"; token_expira_em?: string; pelo_cliente: boolean; conectado_em: string;
  metricas_em?: string | null; metricas_erro?: string | null }
export interface MetaHistorico { id: string; rede?: string; conta?: string; evento: string; detalhe?: string; pelo_cliente: boolean; em: string }
export interface MetaCandidata { id: string; rede: "facebook" | "instagram"; conta_id: string; nome?: string; usuario?: string; foto?: string; pagina_id?: string; ja_ligada: boolean }
export interface MetaPedido { cliente_id: string; cliente?: string; via: ViaMeta; status: "aberto" | "autorizado" | "concluido" | "erro" | "expirado"; erro?: string; contas: MetaCandidata[] }

/** Começa a conexão e leva o navegador para o login da Meta. */
export async function conectarMeta(clienteId: string, via: ViaMeta, retorno: string, portal?: string) {
  const { data, error } = await sb.rpc("meta_iniciar", { p_cliente: clienteId, p_via: via, p_retorno: retorno, p_portal: portal ?? null });
  if (error) throw error;
  window.location.href = `${SUPA_URL}/functions/v1/meta-oauth?inicio=${data}`;
}

export async function lerPedido(estado: string, portal?: string) {
  const { data, error } = await sb.rpc("meta_candidatas", { p_estado: estado, p_portal: portal ?? null });
  if (error) throw error;
  return data as MetaPedido | null;
}

export async function confirmarContas(estado: string, ids: string[], portal?: string) {
  const { data, error } = await sb.rpc("meta_confirmar", { p_estado: estado, p_ids: ids, p_portal: portal ?? null });
  if (error) throw error;
  return data as number;
}

export async function desconectarMeta(id: string) {
  const { error } = await sb.rpc("meta_desconectar", { p_conexao: id });
  if (error) throw error;
}

export function useMetaConexoes(clienteId: string) {
  const [conexoes, setConexoes] = useState<MetaConexao[]>([]);
  const [historico, setHistorico] = useState<MetaHistorico[]>([]);
  const [carregando, setCarregando] = useState(true);
  const load = useCallback(async () => {
    const [c, h] = await Promise.all([
      sb.from("meta_conexoes").select("*").eq("cliente_id", clienteId).order("rede"),
      sb.from("meta_historico").select("*").eq("cliente_id", clienteId).order("em", { ascending: false }).limit(50),
    ]);
    setConexoes((c.data ?? []) as MetaConexao[]); setHistorico((h.data ?? []) as MetaHistorico[]); setCarregando(false);
  }, [clienteId]);
  useEffect(() => {
    load();
    const ch = sb.channel(`meta-${clienteId}-${Math.random().toString(36).slice(2, 8)}`)  // nome único: a aba usa este hook em dois lugares
      .on("postgres_changes", { event: "*", schema: "public", table: "meta_conexoes", filter: `cliente_id=eq.${clienteId}` }, load)
      .on("postgres_changes", { event: "*", schema: "public", table: "meta_historico", filter: `cliente_id=eq.${clienteId}` }, load)
      .subscribe();
    return () => { sb.removeChannel(ch); };
  }, [clienteId, load]);
  return { conexoes, historico, carregando, load };
}

export const EVENTO_META: Record<string, string> = {
  conectado: "Conectado", reconectado: "Reconectado", desconectado: "Desconectado", expirou: "Conexão venceu", renovado: "Conexão renovada", erro: "Erro",
};

/** Tira ?meta=… da barra de endereço depois de usar. */
export function limparParametroMeta() {
  const u = new URL(window.location.href);
  if (!u.searchParams.has("meta")) return;
  u.searchParams.delete("meta");
  window.history.replaceState(null, "", u.pathname + (u.search ? u.search : "") + u.hash);
}

export interface MetaDia { conexao_id: string; rede: "instagram" | "facebook"; dia: string; seguidores: number | null; alcance: number | null; visualizacoes: number | null;
  visitas_perfil: number | null; interacoes: number | null; cliques_site: number | null }
export interface MetaPublicacao { id: string; conexao_id: string; rede: "instagram" | "facebook"; publicado_em: string; tipo?: string; legenda?: string; link?: string; miniatura?: string;
  alcance: number | null; visualizacoes: number | null; curtidas: number | null; comentarios: number | null; salvos: number | null; compartilhamentos: number | null }

/** Números dos últimos 60 dias (para comparar 30 com 30) e publicações dos últimos 30. */
export function useMetaNumeros(clienteId: string) {
  const [dias, setDias] = useState<MetaDia[]>([]);
  const [pubs, setPubs] = useState<MetaPublicacao[]>([]);
  const load = useCallback(async () => {
    const desde = new Date(Date.now() - 62 * 864e5).toISOString().slice(0, 10);
    const [d, p] = await Promise.all([
      sb.from("meta_metricas_diarias").select("conexao_id,rede,dia,seguidores,alcance,visualizacoes,visitas_perfil,interacoes,cliques_site").eq("cliente_id", clienteId).gte("dia", desde).order("dia"),
      sb.from("meta_publicacoes").select("*").eq("cliente_id", clienteId).gte("publicado_em", new Date(Date.now() - 30 * 864e5).toISOString()).order("publicado_em", { ascending: false }),
    ]);
    setDias((d.data ?? []) as MetaDia[]); setPubs((p.data ?? []) as MetaPublicacao[]);
  }, [clienteId]);
  useEffect(() => { load(); }, [load]);
  return { dias, pubs, load };
}

/** Pede à função meta-metricas para ler agora os números das contas deste cliente. */
export async function atualizarNumeros(clienteId: string) {
  const { data, error } = await sb.functions.invoke("meta-metricas", { body: { cliente_id: clienteId } });
  if (error) throw error;
  return data as { contas: { conta: string; dias?: number; publicacoes?: number; erro?: string }[] };
}
