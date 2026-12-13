// Login da Meta (Facebook e Instagram) para conectar as contas de um cliente.
//
//  1. A tela cria um pedido (RPC meta_iniciar) e manda o navegador para  GET /meta-oauth?inicio=<pedido>
//  2. Esta função redireciona para o login do Facebook ou do Instagram.
//  3. A Meta volta para               GET /meta-oauth?code=…&state=<pedido>
//     Trocamos o código por chaves de longa duração, listamos as contas autorizadas e guardamos tudo
//     no pedido (as chaves ficam numa coluna que nenhuma tela lê).
//  4. Voltamos o navegador para a plataforma com ?meta=<pedido>; lá a pessoa escolhe as contas
//     deste cliente (RPC meta_confirmar). Chaves das contas não escolhidas são descartadas.
//
// Segredos (Supabase → Edge Functions → Secrets): META_APP_ID, META_APP_SECRET,
// META_IG_APP_ID, META_IG_APP_SECRET. Opcionais: META_FB_CONFIG_ID (Login do Facebook para Empresas),
// META_GRAPH_VERSION (padrão v23.0), SITE_URL (padrão https://aceleradoraspectra.com.br).
// Publicar com --no-verify-jwt: quem chama é o navegador vindo da Meta, sem sessão.
import { createClient } from "jsr:@supabase/supabase-js@2";

const env = (k: string, padrao = "") => Deno.env.get(k) ?? padrao;
const V = env("META_GRAPH_VERSION", "v23.0");
const SITE = env("SITE_URL", "https://aceleradoraspectra.com.br").replace(/\/$/, "");
const CALLBACK = `${env("SUPABASE_URL").replace(/\/$/, "")}/functions/v1/meta-oauth`;
const db = createClient(env("SUPABASE_URL"), env("SUPABASE_SERVICE_ROLE_KEY"), { auth: { persistSession: false } });

const ESCOPO_FB = [
  "pages_show_list", "pages_read_engagement", "pages_manage_posts", "read_insights", "business_management",
  "instagram_basic", "instagram_content_publish", "instagram_manage_insights",
].join(",");
const ESCOPO_IG = [
  "instagram_business_basic", "instagram_business_content_publish", "instagram_business_manage_insights",
].join(",");

interface Conta { id: string; rede: "facebook" | "instagram"; conta_id: string; nome?: string; usuario?: string; foto?: string; pagina_id?: string; expira_em?: string }
interface Pedido { id: string; via: "facebook" | "instagram"; status: string; expira_em: string; retorno: string }

const ir = (url: string) => new Response(null, { status: 302, headers: { Location: url } });
const pagina = (msg: string, status = 400) =>
  new Response(`<!doctype html><meta charset="utf-8"><title>Spectra Workspace</title><body style="font:16px system-ui;padding:40px;color:#15131d">${msg}</body>`,
    { status, headers: { "Content-Type": "text/html; charset=utf-8" } });

async function getJson(url: string, init?: RequestInit) {
  const r = await fetch(url, init);
  const d = await r.json().catch(() => ({}));
  if (!r.ok || d?.error) throw new Error(d?.error?.message || d?.error_message || `meta_${r.status}`);
  return d;
}

function voltar(p: Pick<Pedido, "id" | "retorno">) {
  const sep = p.retorno.includes("?") ? "&" : "?";
  return ir(`${SITE}${p.retorno}${sep}meta=${p.id}`);
}

async function contasFacebook(code: string): Promise<{ contas: Conta[]; tokens: Record<string, string> }> {
  const curto = await getJson(`https://graph.facebook.com/${V}/oauth/access_token?` + new URLSearchParams({
    client_id: env("META_APP_ID"), client_secret: env("META_APP_SECRET"), redirect_uri: CALLBACK, code,
  }));
  const longo = await getJson(`https://graph.facebook.com/${V}/oauth/access_token?` + new URLSearchParams({
    grant_type: "fb_exchange_token", client_id: env("META_APP_ID"), client_secret: env("META_APP_SECRET"), fb_exchange_token: curto.access_token,
  }));
  // Chaves de página tiradas de uma chave de usuário de longa duração não vencem.
  const contas: Conta[] = [], tokens: Record<string, string> = {};
  let url: string | null = `https://graph.facebook.com/${V}/me/accounts?` + new URLSearchParams({
    fields: "id,name,access_token,picture{url},instagram_business_account{id,username,name,profile_picture_url}",
    limit: "100", access_token: longo.access_token,
  });
  while (url) {
    const d = await getJson(url);
    for (const p of d.data ?? []) {
      contas.push({ id: `fb:${p.id}`, rede: "facebook", conta_id: p.id, nome: p.name, foto: p.picture?.data?.url });
      tokens[`fb:${p.id}`] = p.access_token;
      const ig = p.instagram_business_account;
      if (ig?.id) {
        contas.push({ id: `ig:${ig.id}`, rede: "instagram", conta_id: ig.id, nome: ig.name || p.name, usuario: ig.username, foto: ig.profile_picture_url, pagina_id: p.id });
        tokens[`ig:${ig.id}`] = p.access_token;
      }
    }
    url = d.paging?.next ?? null;
  }
  return { contas, tokens };
}

async function contasInstagram(code: string): Promise<{ contas: Conta[]; tokens: Record<string, string> }> {
  const form = new URLSearchParams({
    client_id: env("META_IG_APP_ID"), client_secret: env("META_IG_APP_SECRET"), grant_type: "authorization_code",
    redirect_uri: CALLBACK, code: code.replace(/#_$/, ""),
  });
  const curto = await getJson("https://api.instagram.com/oauth/access_token", { method: "POST", body: form });
  const longo = await getJson("https://graph.instagram.com/access_token?" + new URLSearchParams({
    grant_type: "ig_exchange_token", client_secret: env("META_IG_APP_SECRET"), access_token: curto.access_token,
  }));
  const eu = await getJson(`https://graph.instagram.com/${V}/me?` + new URLSearchParams({
    fields: "user_id,username,name,profile_picture_url", access_token: longo.access_token,
  }));
  const id = String(eu.user_id ?? eu.id ?? curto.user_id);
  const expira = new Date(Date.now() + Number(longo.expires_in ?? 5184000) * 1000).toISOString();
  return {
    contas: [{ id: `ig:${id}`, rede: "instagram", conta_id: id, nome: eu.name, usuario: eu.username, foto: eu.profile_picture_url, expira_em: expira }],
    tokens: { [`ig:${id}`]: longo.access_token },
  };
}

Deno.serve(async (req) => {
  const u = new URL(req.url);
  const inicio = u.searchParams.get("inicio");
  const state = u.searchParams.get("state");

  // 1 → 2: manda para o login da Meta
  if (inicio) {
    const { data: p } = await db.from("meta_oauth_estados").select("id,via,status,expira_em,retorno").eq("id", inicio).maybeSingle<Pedido>();
    if (!p || p.status !== "aberto" || new Date(p.expira_em) < new Date()) return pagina("Este pedido de conexão venceu. Volte e clique em conectar de novo.");
    if (p.via === "facebook") {
      if (!env("META_APP_ID") || !env("META_APP_SECRET")) return pagina("A conexão com o Facebook ainda não foi configurada na Spectra (faltam as chaves do app).", 503);
      const q = new URLSearchParams({ client_id: env("META_APP_ID"), redirect_uri: CALLBACK, state: p.id, response_type: "code" });
      if (env("META_FB_CONFIG_ID")) q.set("config_id", env("META_FB_CONFIG_ID")); else q.set("scope", ESCOPO_FB);
      return ir(`https://www.facebook.com/${V}/dialog/oauth?${q}`);
    }
    if (!env("META_IG_APP_ID") || !env("META_IG_APP_SECRET")) return pagina("A conexão com o Instagram ainda não foi configurada na Spectra (faltam as chaves do app).", 503);
    return ir("https://www.instagram.com/oauth/authorize?" + new URLSearchParams({
      client_id: env("META_IG_APP_ID"), redirect_uri: CALLBACK, response_type: "code", scope: ESCOPO_IG, state: p.id,
    }));
  }

  // 3: a Meta voltou
  if (state) {
    const { data: p } = await db.from("meta_oauth_estados").select("id,via,status,expira_em,retorno").eq("id", state).maybeSingle<Pedido>();
    if (!p) return pagina("Pedido de conexão não encontrado.");
    if (p.status !== "aberto" || new Date(p.expira_em) < new Date()) return voltar(p);
    const code = u.searchParams.get("code");
    if (!code) {
      const motivo = u.searchParams.get("error_description") || u.searchParams.get("error_reason") || "A conexão foi cancelada.";
      await db.from("meta_oauth_estados").update({ status: "erro", erro: motivo.slice(0, 300) }).eq("id", p.id);
      return voltar(p);
    }
    try {
      const { contas, tokens } = p.via === "facebook" ? await contasFacebook(code) : await contasInstagram(code);
      await db.from("meta_oauth_estados").update({
        status: "autorizado", contas, tokens, erro: contas.length ? null : "Nenhuma página ou conta profissional foi autorizada.",
      }).eq("id", p.id);
    } catch (e) {
      await db.from("meta_oauth_estados").update({ status: "erro", erro: String((e as Error).message).slice(0, 300) }).eq("id", p.id);
    }
    return voltar(p);
  }

  return pagina("Spectra Workspace · conexão com a Meta.", 200);
});
