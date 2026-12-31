// Edita o texto ou apaga um post do Facebook que saiu pela plataforma.
// Só age quando uma pessoa clica: nenhum agente e nenhum relógio chama esta função.
// Corpo: { "envio": "<id de meta_envios>", "acao": "editar" | "apagar", "texto": "..." (só para editar) }.
// Quem pode: o banco decide, com a sessão de quem clicou (publicacao_mexer). A Meta só deixa editar post feito pelo próprio app.
// O Instagram não aceita edição pela API; lá, só pelo aplicativo.
import { createClient } from "jsr:@supabase/supabase-js@2";

const env = (k: string, padrao = "") => Deno.env.get(k) ?? padrao;
const GRAPH = `https://graph.facebook.com/${env("META_GRAPH_VERSION", "v23.0")}`;
const URL_SUPA = env("SUPABASE_URL");
const db = createClient(URL_SUPA, env("SUPABASE_SERVICE_ROLE_KEY"), { auth: { persistSession: false } });
const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info", "Access-Control-Allow-Methods": "POST, OPTIONS" };
const json = (d: unknown, status = 200) => new Response(JSON.stringify(d), { status, headers: { ...CORS, "Content-Type": "application/json" } });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: CORS });
  if (req.method !== "POST") return json({ erro: "use POST" }, 405);
  const auth = req.headers.get("Authorization") ?? "";
  if (!auth.startsWith("Bearer ")) return json({ erro: "sem_permissao" }, 401);
  const c = await req.json().catch(() => ({}));
  const texto = typeof c.texto === "string" ? c.texto.trim() : "";
  if (typeof c.envio !== "string" || !["editar", "apagar"].includes(c.acao)) return json({ erro: "pedido inválido" }, 400);
  if (c.acao === "editar" && (!texto || texto.length > 5000)) return json({ erro: "escreva a legenda (até 5.000 letras)" }, 400);

  const pessoa = createClient(URL_SUPA, env("SUPABASE_ANON_KEY"), { global: { headers: { Authorization: auth } }, auth: { persistSession: false } });
  const { data: por, error: nao } = await pessoa.rpc("publicacao_mexer", { p_envio: c.envio });
  if (nao || !por) return json({ erro: nao?.message ?? "sem_permissao" }, 403);

  const { data: e } = await db.from("meta_envios").select("id,formato,midia_id,conexao_id").eq("id", c.envio).maybeSingle();
  const { data: t } = await db.from("meta_tokens").select("token").eq("conexao_id", e?.conexao_id).maybeSingle();
  if (!e?.midia_id || !t?.token) return json({ erro: "a conta está sem chave; reconecte na aba Redes" }, 409);

  // O Reels guarda o texto em "description"; o post comum, em "message".
  const corpo = new URLSearchParams({ access_token: t.token, ...(c.acao === "editar" ? { [e.formato === "reels" ? "description" : "message"]: texto } : {}) });
  try {
    const r = await fetch(`${GRAPH}/${e.midia_id}`, { method: c.acao === "editar" ? "POST" : "DELETE", body: corpo, signal: AbortSignal.timeout(30_000) });
    const d = await r.json().catch(() => ({}));
    if (!r.ok || d?.error || d?.success === false) return json({ erro: `O Facebook recusou: ${d?.error?.error_user_msg || d?.error?.message || r.status}` }, 502);
  } catch { return json({ erro: "O Facebook não respondeu. Abra o post para ver se mudou antes de tentar de novo." }, 502); }

  const { error } = await db.rpc("_publicacao_mexida", { p_envio: e.id, p_texto: c.acao === "editar" ? texto : null, p_por: por });
  if (error) return json({ erro: `Feito no Facebook, mas não consegui registrar aqui: ${error.message}` }, 500);
  return json({ ok: true });
});
