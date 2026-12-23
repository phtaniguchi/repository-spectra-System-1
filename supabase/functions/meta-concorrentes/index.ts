// Lê o que é público no Instagram dos concorrentes confirmados de um cliente (Business Discovery, consulta oficial da Meta).
// Só leitura e só contas profissionais: perfil pessoal ou privado volta como "não encontrado".
//
// Quem chama: o verificador do Mac, com a chave dele e o pedido do Espião que está em produção.
// Corpo: { "chave": "...", "demanda": "uuid", "achados"?: [{ "nome", "instagram" }] }. As empresas vêm do banco (confirmadas pela equipe).
// "achados" só completa ou corrige o @ de uma empresa confirmada, quando o Espião encontrou o perfil na pesquisa.
// "referencias"?: até 8 @ de perfis do nicho, achados pelo Espião, para saber quais conteúdos mais se destacam. Só dados públicos.
// A consulta sai pela conta do próprio cliente; sem ela, pela conta da Spectra.
// Publicar com --no-verify-jwt: o Mac não tem sessão; a função confere a chave.
import { createClient } from "jsr:@supabase/supabase-js@2";

const V = Deno.env.get("META_GRAPH_VERSION") ?? "v23.0";
const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
const json = (d: unknown, status = 200) => new Response(JSON.stringify(d), { status, headers: { "Content-Type": "application/json" } });

const usuarioDe = (v: unknown) => {
  const m = String(v ?? "").trim().match(/^(?:https?:\/\/)?(?:www\.)?(?:instagram\.com\/)?@?([A-Za-z0-9._]{1,30})\/?(?:\?.*)?$/i);
  return m ? m[1].toLowerCase() : null;
};

async function conta(clienteId: string) {
  const daRede = () => db.from("meta_conexoes").select("id,conta_id,cliente_id").eq("rede", "instagram").eq("via", "facebook").eq("status", "ativa");
  const { data: propria } = await daRede().eq("cliente_id", clienteId).limit(1);
  let c = propria?.[0];
  if (!c) {
    const { data: agencia } = await db.from("clientes").select("id").ilike("data->>nome", "%spectra%");
    const ids = (agencia ?? []).map((x: { id: string }) => x.id);
    if (ids.length) c = (await daRede().in("cliente_id", ids).limit(1)).data?.[0];
  }
  if (!c) return null;
  const { data: t } = await db.from("meta_tokens").select("token").eq("conexao_id", c.id).maybeSingle();
  return t?.token ? { ig: c.conta_id as string, token: t.token as string } : null;
}

Deno.serve(async (req) => {
  if (req.method !== "POST") return json({ erro: "use POST" }, 405);
  const { chave, demanda, achados, referencias: pedidas } = await req.json().catch(() => ({}));
  if (typeof chave !== "string" || typeof demanda !== "string") return json({ erro: "sem_permissao" }, 401);
  const { error: recusada } = await db.rpc("_especialista_chave", { p_chave: chave });
  if (recusada) return json({ erro: "sem_permissao" }, 401);
  const { data: d } = await db.from("demandas").select("cliente_id,agente_id,status").eq("id", demanda).maybeSingle();
  if (!d?.cliente_id || d.agente_id !== "espiao" || d.status !== "em_producao") return json({ erro: "pedido nao esta com o Espiao" }, 403);

  const { data: doc } = await db.from("analises").select("data").eq("id", `${d.cliente_id}-concorrentes`).maybeSingle();
  const novos = (Array.isArray(achados) ? achados.slice(0, 3) : []) as { nome?: string; instagram?: string }[];
  const usuarios = [...new Set(((doc?.data?.confirmados ?? []) as { nome?: string; instagram?: string }[]).map((x) => usuarioDe(novos.find((a) => a?.nome === x.nome)?.instagram) ?? usuarioDe(x.instagram)).filter((x): x is string => !!x))].slice(0, 3);
  const refs = [...new Set((Array.isArray(pedidas) ? pedidas.slice(0, 8) : []).map(usuarioDe).filter((x): x is string => !!x && !usuarios.includes(x)))];
  if (!usuarios.length && !refs.length) return json({ perfis: [], referencias: [] });
  const c = await conta(d.cliente_id);
  if (!c) return json({ perfis: [], aviso: "Nenhum Instagram conectado pelo Facebook para fazer a consulta." });

  const ler = async (usuario: string, quantos: number) => {
    const consultar = (vis: string) => fetch(`https://graph.facebook.com/${V}/${c.ig}?` + new URLSearchParams({ access_token: c.token,
      fields: `business_discovery.username(${usuario}){username,name,biography,website,followers_count,media_count,media.limit(${quantos}){caption,like_count,comments_count,${vis}media_type,media_product_type,permalink,timestamp}}` }), { signal: AbortSignal.timeout(20_000) })
      .then(async (r) => ({ status: r.status, j: await r.json().catch(() => ({})) })).catch(() => ({ status: 0, j: {} as Record<string, any> }));
    let { status, j } = await consultar("view_count,");
    if (/view_count/.test(String(j?.error?.message ?? ""))) ({ status, j } = await consultar("")); // versão da Meta sem visualizações
    const b = j?.business_discovery;
    if (!b) return { usuario, encontrado: false, motivo: String(j?.error?.error_user_msg ?? j?.error?.message ?? `meta_${status}`).slice(0, 200) };
    return { usuario, encontrado: true, link: `https://www.instagram.com/${b.username}/`, nome: b.name, bio: b.biography, site: b.website, seguidores: b.followers_count, publicacoes: b.media_count,
      posts: (b.media?.data ?? []).map((p: Record<string, unknown>) => ({ data: String(p.timestamp ?? "").slice(0, 10), tipo: p.media_product_type === "REELS" ? "REELS" : p.media_type,
        legenda: String(p.caption ?? "").slice(0, 400), curtidas: p.like_count ?? null, comentarios: p.comments_count ?? null, visualizacoes: p.view_count ?? null, link: p.permalink })) };
  };
  const [perfis, referencias] = await Promise.all([Promise.all(usuarios.map((u) => ler(u, 50))), Promise.all(refs.map((u) => ler(u, 50)))]);
  return json({ perfis, referencias });
});
