import { useEffect, useRef, useState } from "react";
import { sb, uid } from "./supabase";

/**
 * Tabelas "de documento": cada linha guarda { id, data jsonb, cliente_id? }.
 * É o mesmo formato da versão anterior, então os dados existentes continuam valendo.
 */
export type DocTable =
  | "oportunidades" | "clientes" | "posts" | "post_conversa" | "criativo" | "arquivos" | "mensagens"
  | "briefings" | "config" | "atividades"
  | "tarefas" | "grupos_tarefa" | "pessoas" | "pedidos_video" | "datas_estrategicas" | "kits_visuais"
  | "analises" | "captacoes" | "notificacoes"
  | "fin_contratos" | "fin_despesas" | "fin_equipe" | "fin_baixas" | "fin_crm" | "fin_config";

export const WITH_CLIENT = new Set<DocTable>([
  "posts", "criativo", "arquivos", "mensagens", "tarefas", "pedidos_video", "datas_estrategicas",
  "kits_visuais", "analises", "captacoes", "briefings", "fin_contratos",
]);

export type Doc<T> = T & { id: string };
export type Filter = [field: string, value: string | number | boolean];

export class DbError extends Error {
  code: string;
  constructor(code: string, message: string) {
    super(message);
    this.code = code;
  }
}
const fail = (e: { message?: string; code?: string } | null) => {
  if (!e) return;
  const denied = e.code === "42501" || /row-level security|permission denied|JWT/i.test(e.message ?? "");
  throw new DbError(denied ? "sem_permissao" : "indisponivel", e.message ?? "Erro desconhecido");
};

export async function listDocs<T>(table: DocTable, filters: Filter[] = [], limit = 5000): Promise<Doc<T>[]> {
  let q = sb.from(table).select("id,data").limit(limit);
  for (const [f, v] of filters) {
    if (f === "clienteId" && WITH_CLIENT.has(table)) q = q.eq("cliente_id", String(v));
    else q = q.eq(`data->>${f}`, String(v));
  }
  const { data, error } = await q;
  fail(error);
  return (data ?? []).map((r: { id: string; data: T }) => ({ ...r.data, id: r.id }));
}

export async function getDoc<T>(table: DocTable, id: string): Promise<Doc<T> | null> {
  const { data, error } = await sb.from(table).select("id,data").eq("id", id).maybeSingle();
  fail(error);
  return data ? { ...(data.data as T), id: data.id } : null;
}

export async function saveDoc<T extends object>(table: DocTable, body: T, id?: string): Promise<string> {
  const docId = id ?? uid();
  const clean = JSON.parse(JSON.stringify({ ...body, id: undefined }));
  // cliente_id é coluna gerada a partir de data.clienteId: não se grava direto
  const row = { id: docId, data: clean, atualizado_em: new Date().toISOString() };
  const { error } = await sb.from(table).upsert(row);
  fail(error);
  return docId;
}

/** Mescla campos sem apagar o resto do documento. */
export async function patchDoc<T extends object>(table: DocTable, id: string, patch: Partial<T>): Promise<void> {
  const { error } = await sb.rpc("merge_doc", { p_table: table, p_id: id, p_patch: JSON.parse(JSON.stringify(patch)) });
  fail(error);
}

export async function deleteDoc(table: DocTable, id: string): Promise<void> {
  const { error } = await sb.from(table).delete().eq("id", id);
  fail(error);
}

/** Recarrega na hora as listas destas tabelas, sem esperar o aviso do banco. */
export const recarregar = (...tabelas: string[]) => window.dispatchEvent(new CustomEvent("recarregar", { detail: tabelas }));
const aoRecarregar = (tabela: string, f: () => void) => {
  const g = (e: Event) => { if ((e as CustomEvent<string[]>).detail.includes(tabela)) f(); };
  window.addEventListener("recarregar", g);
  return () => window.removeEventListener("recarregar", g);
};

/** Lista em tempo real: recarrega quando a tabela muda. */
export function useDocs<T>(table: DocTable, filters: Filter[] = [], enabled = true) {
  const [items, setItems] = useState<Doc<T>[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const key = JSON.stringify(filters);
  const seq = useRef(0);

  useEffect(() => {
    if (!enabled) { setLoading(false); return; }
    let alive = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const run = async () => {
      const my = ++seq.current;
      try {
        const rows = await listDocs<T>(table, filters);
        if (alive && my === seq.current) { setItems(rows); setError(null); }
      } catch (e) {
        if (alive) setError((e as Error).message);
      } finally {
        if (alive) setLoading(false);
      }
    };
    run();
    const cf = filters.find(([f]) => f === "clienteId");
    const opts: { event: "*"; schema: string; table: string; filter?: string } = { event: "*", schema: "public", table };
    if (cf && WITH_CLIENT.has(table)) opts.filter = `cliente_id=eq.${cf[1]}`;
    const ch = sb.channel(`rt-${table}-${uid()}`)
      .on("postgres_changes", opts, () => { clearTimeout(timer); timer = setTimeout(run, 150); })
      .subscribe();
    const solta = aoRecarregar(table, run);
    return () => { alive = false; clearTimeout(timer); solta(); sb.removeChannel(ch); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [table, key, enabled]);

  return { items, loading, error };
}

/** Tabelas relacionais (base agente). */
export function useRows<T>(table: string, build?: (q: ReturnType<typeof sb.from>) => unknown, deps: unknown[] = []) {
  const [rows, setRows] = useState<T[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    let alive = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const run = async () => {
      try {
        const base = sb.from(table);
        const q = (build ? build(base) : base.select("*")) as PromiseLike<{ data: T[] | null; error: { message: string } | null }>;
        const { data, error } = await q;
        if (!alive) return;
        if (error) setError(error.message); else { setRows(data ?? []); setError(null); }
      } finally {
        if (alive) setLoading(false);
      }
    };
    run();
    const ch = sb.channel(`rt-${table}-${uid()}`)
      .on("postgres_changes", { event: "*", schema: "public", table }, () => { clearTimeout(timer); timer = setTimeout(run, 150); })
      .subscribe();
    const solta = aoRecarregar(table, run);
    return () => { alive = false; clearTimeout(timer); solta(); sb.removeChannel(ch); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [table, ...deps]);
  return { rows, loading, error };
}

/** Upload para o bucket "midias" com nome impossível de adivinhar. */
export async function uploadFile(file: File) {
  const ext = ((file.name.split(".").pop() ?? "bin").toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 5)) || "bin";
  const id = `${uid()}${uid()}.${ext}`;
  const { error } = await sb.storage.from("midias").upload(id, file, {
    contentType: file.type || "application/octet-stream", upsert: false, cacheControl: "31536000",
  });
  if (error) throw new DbError(/size|large|exceed/i.test(error.message) ? "muito_grande" : "falha_envio", error.message);
  return { id, nome: file.name, tipo: file.type, tamanho: file.size };
}
