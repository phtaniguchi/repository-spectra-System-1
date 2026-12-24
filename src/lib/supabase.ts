import { createClient } from "@supabase/supabase-js";

// A chave publicável é pública por definição: as regras de acesso (RLS) protegem os dados.
export const SUPA_URL = import.meta.env.VITE_SUPABASE_URL ?? "https://lqlnsbnafbccyesdaqhj.supabase.co";
export const SUPA_KEY = import.meta.env.VITE_SUPABASE_KEY ?? "sb_publishable_O3tJ8MAfoUlyStIU6YvV9A_44Kq3qI3";

export const sb = createClient(SUPA_URL, SUPA_KEY, {
  auth: { persistSession: true, autoRefreshToken: true },
});

// Arquivo do bucket "midias" pelo id; um endereço completo (ex.: foto de perfil da Meta) passa direto.
/** Vídeo pronto que não cabe no Storage fica no espaço de vídeos (R2); na mídia do post o id leva este prefixo. */
export const R2 = "r2-";
/** Imagens prontas do cliente fictício (acesso de demonstração) ficam no próprio site, em public/demo. */
export const blobUrl = (id?: string | null) =>
  !id ? "" : id.startsWith("demo-") ? `/demo/${encodeURIComponent(id)}` : id.startsWith(R2) ? `/api/videos/${id.slice(R2.length)}` : /^https?:\/\//.test(id) ? id : `${SUPA_URL}/storage/v1/object/public/midias/${encodeURIComponent(id)}`;

export const uid = () =>
  (crypto.randomUUID ? crypto.randomUUID() : Math.random().toString(36).slice(2) + Date.now().toString(36)).replace(/-/g, "").slice(0, 20);
