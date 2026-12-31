// Lê os números das contas da Meta conectadas e guarda em meta_metricas_diarias e meta_publicacoes.
// Só leitura: esta função nunca publica nada.
//
// Quem chama:
//  - o cron do banco, todo dia às 6h (Brasília), com o cabeçalho x-cron (senha guardada no cofre do banco);
//  - a equipe, pelo botão "Atualizar números" da aba Redes (com a sessão de quem clicou e acesso a clientes).
// Corpo: { "todas": true } (cron) ou { "cliente_id": "..." } (botão).
// Na primeira leitura de uma conta, busca os últimos 30 dias; depois, só os dias que faltam.
// Publicar com --no-verify-jwt (o cron não tem sessão); a função confere quem chamou.
import { createClient } from "jsr:@supabase/supabase-js@2";

const env = (k: string, padrao = "") => Deno.env.get(k) ?? padrao;
const V = env("META_GRAPH_VERSION", "v23.0");
const URL_SUPA = env("SUPABASE_URL");
const db = createClient(URL_SUPA, env("SUPABASE_SERVICE_ROLE_KEY"), { auth: { persistSession: false } });
const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info", "Access-Control-Allow-Methods": "POST, OPTIONS" };
const json = (d: unknown, status = 200) => new Response(JSON.stringify(d), { status, headers: { ...CORS, "Content-Type": "application/json" } });

interface Conexao { id: string; cliente_id: string; rede: "instagram" | "facebook"; conta_id: string; nome?: string; usuario?: string; token_expira_em?: string }

class ErroMeta extends Error { constructor(msg: string, public codigo?: number) { super(msg); } }
async function graph(caminho: string, params: Record<string, string>, token: string) {
  const r = await fetch(`https://graph.facebook.com/${V}/${caminho}?` + new URLSearchParams({ ...params, access_token: token }));
  const d = await r.json().catch(() => ({}));
  if (!r.ok || d?.error) throw new ErroMeta(d?.error?.message || `meta_${r.status}`, d?.error?.code);
  return d;
}

// Dias em Brasília (UTC-3, sem horário de verão)
const BR = 3 * 3600;
const diaBR = (offset: number) => { const t = new Date(Date.now() - BR * 1000); t.setUTCDate(t.getUTCDate() + offset); return t.toISOString().slice(0, 10); };
const inicioDoDia = (dia: string) => Math.floor(Date.parse(`${dia}T00:00:00Z`) / 1000) + BR;

const n = (v: unknown) => (typeof v === "number" ? v : v == null ? null : Number(v) || null);

// Pede várias métricas de uma vez; se a Meta recusar alguma, pede uma a uma e ignora as que não existem.
async function insights(objeto: string, metricas: string[], extra: Record<string, string>, token: string) {
  const ler = (d: { data?: { name: string; total_value?: { value: number }; values?: { value: number }[] }[] }) => {
    const out: Record<string, number | null> = {};
    for (const m of d.data ?? []) out[m.name] = n(m.total_value?.value ?? m.values?.reduce((s, x) => s + (Number(x.value) || 0), 0));
    return out;
  };
  try { return ler(await graph(`${objeto}/insights`, { metric: metricas.join(","), ...extra }, token)); }
  catch (e) {
    if (e instanceof ErroMeta && e.codigo === 190) throw e;
    const out: Record<string, number | null> = {};
    for (const m of metricas) { try { Object.assign(out, ler(await graph(`${objeto}/insights`, { metric: m, ...extra }, token))); } catch (e2) { if (e2 instanceof ErroMeta && e2.codigo === 190) throw e2; } }
    return out;
  }
}

async function diaInstagram(c: Conexao, token: string, dia: string) {
  const m = await insights(c.conta_id, ["reach", "views", "profile_views", "accounts_engaged", "total_interactions", "website_clicks", "likes", "comments", "saves", "shares"],
    { period: "day", metric_type: "total_value", since: String(inicioDoDia(dia)), until: String(inicioDoDia(dia) + 86400) }, token);
  return { alcance: m.reach, visualizacoes: m.views, visitas_perfil: m.profile_views, interacoes: m.total_interactions, contas_engajadas: m.accounts_engaged,
    cliques_site: m.website_clicks, extras: { curtidas: m.likes, comentarios: m.comments, salvos: m.saves, compartilhamentos: m.shares } };
}

async function diaFacebook(c: Conexao, token: string, dia: string) {
  const m = await insights(c.conta_id, ["page_impressions_unique", "page_post_engagements", "page_views_total", "page_media_view", "page_total_media_view_unique"],
    { period: "day", since: String(inicioDoDia(dia)), until: String(inicioDoDia(dia) + 86400) }, token);
  return { alcance: m.page_impressions_unique ?? m.page_total_media_view_unique, visualizacoes: m.page_media_view, visitas_perfil: m.page_views_total,
    interacoes: m.page_post_engagements, contas_engajadas: null, cliques_site: null, extras: {} };
}

async function publicacoesInstagram(c: Conexao, token: string) {
  const d = await graph(`${c.conta_id}/media`, { fields: "id,caption,media_type,media_product_type,permalink,timestamp,like_count,comments_count,thumbnail_url,media_url", limit: "40" }, token);
  const limite = Date.now() - 30 * 864e5;
  const linhas = [];
  for (const p of d.data ?? []) {
    if (Date.parse(p.timestamp) < limite) continue;
    const ins = await insights(p.id, ["reach", "views", "saved", "shares", "total_interactions"], {}, token).catch(() => ({} as Record<string, number | null>));
    linhas.push({ conexao_id: c.id, cliente_id: c.cliente_id, rede: "instagram", midia_id: p.id, publicado_em: p.timestamp,
      tipo: p.media_product_type === "REELS" ? "REELS" : p.media_type, legenda: p.caption ?? null, link: p.permalink, miniatura: p.thumbnail_url ?? (p.media_type === "VIDEO" ? null : p.media_url) ?? null,
      alcance: ins.reach ?? null, visualizacoes: ins.views ?? null, curtidas: n(p.like_count), comentarios: n(p.comments_count), salvos: ins.saved ?? null,
      compartilhamentos: ins.shares ?? null, interacoes: ins.total_interactions ?? null, atualizado_em: new Date().toISOString() });
  }
  return linhas;
}

async function publicacoesFacebook(c: Conexao, token: string) {
  // published_posts pede só pages_read_engagement. A contagem de comentários (e, às vezes, a de reações) é conteúdo de outras
  // pessoas e exige pages_read_user_content, que o app não tem: se a Meta recusar (#10), lê os posts sem essas contagens.
  const base = "id,message,created_time,permalink_url,full_picture,shares";
  const extras = [",reactions.summary(true).limit(0),comments.summary(true).limit(0)", ",reactions.summary(true).limit(0)", ""];
  let d: { data?: any[] } = {};
  for (const x of extras) {
    try { d = await graph(`${c.conta_id}/published_posts`, { fields: base + x, limit: "25" }, token); break; }
    catch (e) { if (!x || !(e instanceof ErroMeta) || e.codigo !== 10) throw e; }
  }
  const limite = Date.now() - 30 * 864e5;
  return (d.data ?? []).filter((p: { created_time: string }) => Date.parse(p.created_time) >= limite).map((p: Record<string, any>) => ({
    conexao_id: c.id, cliente_id: c.cliente_id, rede: "facebook", midia_id: p.id, publicado_em: p.created_time, tipo: "POST",
    legenda: p.message ?? null, link: p.permalink_url, miniatura: p.full_picture ?? null, alcance: null, visualizacoes: null,
    curtidas: n(p.reactions?.summary?.total_count), comentarios: n(p.comments?.summary?.total_count), salvos: null,
    compartilhamentos: n(p.shares?.count), interacoes: null, atualizado_em: new Date().toISOString() }));
}

async function lerConta(c: Conexao) {
  const { data: t } = await db.from("meta_tokens").select("token").eq("conexao_id", c.id).maybeSingle();
  if (!t?.token) return { conta: c.usuario || c.nome, erro: "sem chave" };
  const token = t.token as string;
  try {
    // Dias que faltam: desde o último dia guardado (ou 30 dias atrás) até ontem.
    const { data: ult } = await db.from("meta_metricas_diarias").select("dia").eq("conexao_id", c.id).order("dia", { ascending: false }).limit(1).maybeSingle();
    const ontem = diaBR(-1);
    const dias: string[] = [];
    for (let i = 30; i >= 1; i--) { const d = diaBR(-i); if (!ult?.dia || d > ult.dia) dias.push(d); }
    if (!dias.includes(ontem)) dias.push(ontem); // ontem sempre é relido (números da Meta assentam em até 48 h)
    const perfil = await graph(c.conta_id, { fields: c.rede === "instagram" ? "followers_count,media_count" : "followers_count,fan_count" }, token);
    const seguidores = n(perfil.followers_count ?? perfil.fan_count);
    const linhas = [];
    for (const dia of dias) {
      const m = c.rede === "instagram" ? await diaInstagram(c, token, dia) : await diaFacebook(c, token, dia);
      linhas.push({ conexao_id: c.id, cliente_id: c.cliente_id, rede: c.rede, dia, ...m, seguidores: dia === ontem ? seguidores : null, coletado_em: new Date().toISOString() });
    }
    if (linhas.length) { const { error } = await db.from("meta_metricas_diarias").upsert(linhas, { onConflict: "conexao_id,dia" }); if (error) throw error; }
    // Posts: se a Meta recusar, os números da conta continuam valendo; o aviso fica em metricas_erro.
    let pubs: unknown[] = [], avisoPosts: string | null = null;
    try {
      pubs = c.rede === "instagram" ? await publicacoesInstagram(c, token) : await publicacoesFacebook(c, token);
      if (pubs.length) { const { error } = await db.from("meta_publicacoes").upsert(pubs, { onConflict: "conexao_id,midia_id" }); if (error) throw error; }
    } catch (e) {
      if (e instanceof ErroMeta && e.codigo === 190) throw e;
      avisoPosts = "Posts não lidos: " + String((e as Error).message ?? e).slice(0, 250);
    }
    await db.from("meta_conexoes").update({ metricas_em: new Date().toISOString(), metricas_erro: avisoPosts }).eq("id", c.id);
    return { conta: c.usuario || c.nome, dias: linhas.length, publicacoes: pubs.length, ...(avisoPosts ? { aviso: avisoPosts } : {}) };
  } catch (e) {
    const msg = String((e as Error).message ?? e).slice(0, 300);
    if (e instanceof ErroMeta && e.codigo === 190) {
      // A chave venceu ou foi revogada: marca a conta para reconectar.
      await db.from("meta_conexoes").update({ status: "expirada", metricas_erro: msg, atualizado_em: new Date().toISOString() }).eq("id", c.id);
      await db.from("meta_historico").insert({ cliente_id: c.cliente_id, rede: c.rede, conta: c.usuario || c.nome, evento: "expirou", detalhe: "A Meta recusou a chave; conecte de novo." });
    } else {
      await db.from("meta_conexoes").update({ metricas_erro: msg }).eq("id", c.id);
    }
    return { conta: c.usuario || c.nome, erro: msg };
  }
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: CORS });
  if (req.method !== "POST") return json({ erro: "use POST" }, 405);
  const corpo = await req.json().catch(() => ({}));

  // Quem chamou?
  const senhaCron = req.headers.get("x-cron");
  let clienteId: string | null = null;
  if (senhaCron) {
    const { data: ok } = await db.rpc("_meta_cron_ok", { p_senha: senhaCron });
    if (!ok) return json({ erro: "sem_permissao" }, 401);
  } else {
    const auth = req.headers.get("Authorization") ?? "";
    if (!auth.startsWith("Bearer ")) return json({ erro: "sem_permissao" }, 401);
    const comoUsuario = createClient(URL_SUPA, env("SUPABASE_ANON_KEY"), { global: { headers: { Authorization: auth } }, auth: { persistSession: false } });
    const { data: pode } = await comoUsuario.rpc("acesso", { p_area: "clientes" });
    clienteId = typeof corpo.cliente_id === "string" ? corpo.cliente_id : null;
    if (!pode) {   // acesso de demonstração: só o cliente fictício dele
      const { data: demo } = await comoUsuario.rpc("_demo_cliente");
      if (!demo || demo !== clienteId) return json({ erro: "sem_permissao" }, 403);
    }
    if (!clienteId) return json({ erro: "falta cliente_id" }, 400);
  }

  let q = db.from("meta_conexoes").select("id,cliente_id,rede,conta_id,nome,usuario,token_expira_em").eq("status", "ativa");
  if (clienteId) q = q.eq("cliente_id", clienteId);
  const { data: contas, error } = await q;
  if (error) return json({ erro: error.message }, 500);

  const resultado = [];
  for (const c of (contas ?? []) as Conexao[]) resultado.push(await lerConta(c));
  return json({ contas: resultado });
});
