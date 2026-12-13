import { createClient } from "@supabase/supabase-js";

// A chave publicável é pública por definição: as regras de acesso (RLS) protegem os dados.
export const SUPA_URL = import.meta.env.VITE_SUPABASE_URL ?? "https://lqlnsbnafbccyesdaqhj.supabase.co";
export const SUPA_KEY = import.meta.env.VITE_SUPABASE_KEY ?? "sb_publishable_O3tJ8MAfoUlyStIU6YvV9A_44Kq3qI3";

export const sb = createClient(SUPA_URL, SUPA_KEY, {
  auth: { persistSession: true, autoRefreshToken: true },
});

// Arquivo do bucket "midias" pelo id; um endereço completo (ex.: foto de perfil da Meta) passa direto.
export const blobUrl = (id?: string | null) =>
  !id ? "" : /^https?:\/\//.test(id) ? id : `${SUPA_URL}/storage/v1/object/public/midias/${encodeURIComponent(id)}`;

export const uid = () =>
  (crypto.randomUUID ? crypto.randomUUID() : Math.random().toString(36).slice(2) + Date.now().toString(36)).replace(/-/g, "").slice(0, 20);
