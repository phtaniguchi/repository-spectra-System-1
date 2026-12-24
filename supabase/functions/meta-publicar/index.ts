// Publica no Instagram e no Facebook o que já passou pelo Revisor e pela fila de aprovação.
// Quem chama é só o relógio do banco (cabeçalho x-cron); nenhuma tela chama esta função.
// O banco decide o que está na hora (_envios_pegar) e só entrega publicação aprovada e que não mudou desde a revisão.
//
// Cada publicação tem dois tempos: preparar (a Meta baixa as mídias; pode ser repetido à vontade) e publicar
// (ordem final). Antes da ordem final gravamos publicar_em: se algo cair ali, nunca repetimos às cegas.
// Publicar esta função com --no-verify-jwt; ela confere a senha do cron.
import { createClient } from "jsr:@supabase/supabase-js@2";

const env = (k: string, padrao = "") => Deno.env.get(k) ?? padrao;
const V = env("META_GRAPH_VERSION", "v23.0");
const GRAPH = `https://graph.facebook.com/${V}`;
const URL_SUPA = env("SUPABASE_URL").replace(/\/$/, "");
const db = createClient(URL_SUPA, env("SUPABASE_SERVICE_ROLE_KEY"), { auth: { persistSession: false } });
const json = (d: unknown, status = 200) => new Response(JSON.stringify(d), { status, headers: { "Content-Type": "application/json" } });
// Vídeo pronto acima do limite do Storage fica no espaço de vídeos do site (R2), com o prefixo r2- (src/lib/supabase.ts).
const SITE = env("SITE_URL", "https://aceleradoraspectra.com.br").replace(/\/$/, "");
// As imagens do cliente fictício (acesso de demonstração) ficam no próprio site, em /demo.
const midia = (id: string) => id.startsWith("demo-") ? `${SITE}/demo/${encodeURIComponent(id)}` : id.startsWith("r2-") ? `${SITE}/api/videos/${encodeURIComponent(id.slice(3))}` : `${URL_SUPA}/storage/v1/object/public/midias/${encodeURIComponent(id)}`;
const espera = (ms: number) => new Promise((ok) => setTimeout(ok, ms));

const TENTATIVAS = 3;
const LIMITE_PREPARO_MS = 30 * 60_000; // vídeo que a Meta não processa em 30 min vira erro

interface Midia { id: string; tipo: string }
interface Preparo { container?: string; filhos?: string[]; fotos?: string[]; video?: string; enviado?: boolean; desde?: string }
interface Envio { id: string; cliente_id: string; conexao_id: string; conta_id: string; conta?: string; rede: "instagram" | "facebook"; formato: "imagem" | "carrossel" | "reels" | "story";
  legenda: string; midias: Midia[]; capa_id?: string | null; tentativas: number; preparo: Preparo; publicar_em: string | null; limite?: string | null }

class ErroMeta extends Error {
  constructor(msg: string, public codigo?: number, public passageiro = false) { super(msg); }
}
class Aguardar extends Error {}   // a Meta ainda está processando
class Conferir extends Error {}   // pode ter saído; uma pessoa precisa olhar
class Venceu extends Error {}     // passou de 15 minutos do horário marcado

async function chamar(url: string, init: RequestInit) {
  let r: Response;
  try { r = await fetch(url, { ...init, signal: AbortSignal.timeout(40_000) }); }
  catch (e) { throw new ErroMeta(`sem resposta da Meta (${(e as Error).name})`, undefined, true); }
  const d = await r.json().catch(() => ({}));
  if (!r.ok || d?.error) {
    const e = d?.error ?? {};
    throw new ErroMeta(e.error_user_msg || e.message || `a Meta respondeu ${r.status}`, e.code, r.status >= 500 || e.is_transient === true || [1, 2, 4, 17, 32, 613].includes(e.code));
  }
  return d;
}
const ler = (caminho: string, params: Record<string, string>, token: string) => chamar(`${GRAPH}/${caminho}?` + new URLSearchParams({ ...params, access_token: token }), {});
const enviar = (caminho: string, params: Record<string, string>, token: string) =>
  chamar(`${GRAPH}/${caminho}`, { method: "POST", body: new URLSearchParams({ ...params, access_token: token }) });

const gravar = async (id: string, patch: Record<string, unknown>) => {
  const { error } = await db.from("meta_envios").update({ ...patch, atualizado_em: new Date().toISOString() }).eq("id", id);
  if (error) throw new Error(`banco: ${error.message}`);
};

/** Última conferência antes da ordem final: post programado só sai até 15 minutos depois do horário (limite). */
function noPrazo(e: Envio) {
  if (!e.limite || Date.now() <= Date.parse(e.limite)) return;
  throw e.publicar_em ? new Conferir() : new Venceu();
}

const ehVideo = (m: Midia) => m.tipo.startsWith("video/");

// ---------- Instagram ----------
async function igPronto(container: string, token: string) {
  for (let i = 0; i < 6; i++) {
    const s = await ler(container, { fields: "status_code,status" }, token);
    if (s.status_code === "FINISHED" || s.status_code === "PUBLISHED") return s.status_code as string;
    if (s.status_code === "ERROR" || s.status_code === "EXPIRED") throw new ErroMeta(`o Instagram recusou a mídia (${s.status ?? s.status_code})`);
    await espera(4000);
  }
  throw new Aguardar();
}

async function instagram(e: Envio, token: string) {
  const p = e.preparo;
  if (!p.container) {
    if (e.formato === "carrossel") {
      p.filhos ??= [];
      for (const m of e.midias.slice(p.filhos.length)) {
        const f = await enviar(`${e.conta_id}/media`, ehVideo(m) ? { media_type: "VIDEO", video_url: midia(m.id), is_carousel_item: "true" } : { image_url: midia(m.id), is_carousel_item: "true" }, token);
        p.filhos.push(f.id); await gravar(e.id, { preparo: p });
      }
      for (const f of p.filhos) await igPronto(f, token);
      p.container = (await enviar(`${e.conta_id}/media`, { media_type: "CAROUSEL", children: p.filhos.join(","), caption: e.legenda }, token)).id;
    } else {
      const m = e.midias[0];
      const corpo: Record<string, string> = ehVideo(m) ? { video_url: midia(m.id) } : { image_url: midia(m.id) };
      if (e.formato === "story") corpo.media_type = "STORIES";
      else {
        corpo.caption = e.legenda;
        if (e.formato === "reels") { corpo.media_type = "REELS"; corpo.share_to_feed = "true"; if (e.capa_id) corpo.cover_url = midia(e.capa_id); }
      }
      p.container = (await enviar(`${e.conta_id}/media`, corpo, token)).id;
    }
    await gravar(e.id, { preparo: p });
  }
  const situacao = await igPronto(p.container!, token);
  if (situacao === "PUBLISHED") return await igAchar(e, token);   // a ordem anterior deu certo, só não vimos a resposta
  if (e.publicar_em && Date.now() - Date.parse(e.publicar_em) < 4 * 60_000) throw new Aguardar(); // a ordem anterior pode estar a caminho
  noPrazo(e);
  await gravar(e.id, { publicar_em: new Date().toISOString() });
  e.publicar_em = new Date().toISOString();
  const r = await enviar(`${e.conta_id}/media_publish`, { creation_id: p.container! }, token);
  const link = await ler(r.id, { fields: "permalink" }, token).then((d) => d.permalink as string).catch(() => null);
  return { midia_id: r.id as string, link };
}

/** Publicado, mas sem a resposta: acha o post pela legenda entre os mais recentes. */
async function igAchar(e: Envio, token: string) {
  const d = await ler(`${e.conta_id}/media`, { fields: "id,caption,permalink,timestamp", limit: "10" }, token).catch(() => ({ data: [] }));
  const desde = Date.parse(e.publicar_em ?? "") - 120_000;
  const x = (d.data ?? []).find((m: { caption?: string; timestamp: string }) => (m.caption ?? "").trim() === e.legenda.trim() && Date.parse(m.timestamp) >= desde);
  return { midia_id: (x?.id as string) ?? null, link: (x?.permalink as string) ?? null };
}

// ---------- Facebook ----------
/** O Facebook recebe a capa à parte, depois do vídeo. O post já saiu: se ele recusar a capa, fica só o aviso no registro. */
async function capaNoFacebook(video: string, capa: string, token: string) {
  try {
    const img = await fetch(midia(capa), { signal: AbortSignal.timeout(20_000) });
    if (!img.ok) throw new Error(`capa ${img.status}`);
    const corpo = new FormData();
    corpo.set("access_token", token); corpo.set("is_preferred", "true"); corpo.set("source", await img.blob(), "capa.jpg");
    await chamar(`${GRAPH}/${video}/thumbnails`, { method: "POST", body: corpo });
  } catch (err) { console.error(`capa no Facebook (${video}): ${(err as Error).message}`); }
}
async function facebook(e: Envio, token: string) {
  // O Facebook não diz se uma ordem repetida já valeu: se a anterior ficou sem resposta, uma pessoa confere.
  if (e.publicar_em) throw new Conferir();
  const p = e.preparo;
  if (e.formato === "reels") {
    if (!p.video) {
      p.video = (await enviar(`${e.conta_id}/video_reels`, { upload_phase: "start" }, token)).video_id;
      await gravar(e.id, { preparo: p });
    }
    if (!p.enviado) {
      await chamar(`https://rupload.facebook.com/video-upload/${V}/${p.video}`, { method: "POST", headers: { Authorization: `OAuth ${token}`, file_url: midia(e.midias[0].id) } });
      p.enviado = true; await gravar(e.id, { preparo: p });
    }
    const { status: s } = await ler(p.video!, { fields: "status" }, token);
    if (s?.video_status === "error" || s?.video_status === "expired" || s?.uploading_phase?.error || s?.processing_phase?.error)
      throw new ErroMeta(`o Facebook recusou o vídeo (${s?.processing_phase?.error?.message ?? s?.uploading_phase?.error?.message ?? s?.video_status})`);
    if (!/^complete/.test(s?.uploading_phase?.status ?? "")) throw new Aguardar();
    noPrazo(e);
    await gravar(e.id, { publicar_em: new Date().toISOString() });
    e.publicar_em = new Date().toISOString();
    await enviar(`${e.conta_id}/video_reels`, { upload_phase: "finish", video_id: p.video!, video_state: "PUBLISHED", description: e.legenda }, token);
    if (e.capa_id) await capaNoFacebook(p.video!, e.capa_id, token);
    return { midia_id: p.video!, link: `https://www.facebook.com/reel/${p.video}` };
  }
  // Uma ou várias imagens: sobem escondidas e só aparecem quando o post é criado.
  p.fotos ??= [];
  for (const m of e.midias.slice(p.fotos.length)) {
    p.fotos.push((await enviar(`${e.conta_id}/photos`, { url: midia(m.id), published: "false" }, token)).id);
    await gravar(e.id, { preparo: p });
  }
  const corpo: Record<string, string> = { message: e.legenda };
  p.fotos.forEach((id, i) => { corpo[`attached_media[${i}]`] = JSON.stringify({ media_fbid: id }); });
  noPrazo(e);
  await gravar(e.id, { publicar_em: new Date().toISOString() });
  e.publicar_em = new Date().toISOString();
  const r = await enviar(`${e.conta_id}/feed`, corpo, token);
  const link = await ler(r.id, { fields: "permalink_url" }, token).then((d) => d.permalink_url as string).catch(() => `https://www.facebook.com/${r.id}`);
  return { midia_id: r.id as string, link };
}

async function avisar(e: Envio, texto: string) {
  await db.from("notificacoes").insert({ id: crypto.randomUUID().replace(/-/g, "").slice(0, 20), data: { tipo: "publicacao", texto, em: new Date().toISOString(), lida: false, clienteId: e.cliente_id } });
}

async function publicar(e: Envio) {
  const nome = `${e.rede === "instagram" ? "Instagram" : "Facebook"} ${e.conta ?? ""}`.trim();
  try {
    const { data: t, error } = await db.from("meta_tokens").select("token").eq("conexao_id", e.conexao_id).maybeSingle();
    if (error) throw new ErroMeta("não consegui ler a chave da conta", undefined, true);
    if (!t?.token) throw new ErroMeta("a conta está sem chave; reconecte na aba Redes");
    e.preparo ??= {};
    e.preparo.desde ??= new Date().toISOString();
    const r = e.rede === "instagram" ? await instagram(e, t.token) : await facebook(e, t.token);
    await gravar(e.id, { status: "publicado", midia_id: r.midia_id, link: r.link, publicado_em: new Date().toISOString(), erro: null, proxima_em: null });
    return { id: e.id, ok: true };
  } catch (err) {
    const msg = String((err as Error).message ?? err).slice(0, 400);
    const daqui = (min: number) => new Date(Date.now() + min * 60_000).toISOString();
    const conferir = async () => {
      await gravar(e.id, { status: "conferir", erro: "A Meta não confirmou. O post pode ter saído: confira na conta antes de publicar de novo." });
      await avisar(e, `Confira a publicação no ${nome}: a Meta não confirmou se o post saiu.`);
      return { id: e.id, conferir: true };
    };
    if (err instanceof Conferir) return await conferir();
    if (err instanceof Venceu) {
      await gravar(e.id, { status: "agendado", preparo: e.preparo });
      const { error } = await db.rpc("_envios_vencer"); // cancela e avisa a equipe; se falhar, o relógio faz no próximo minuto
      return { id: e.id, venceu: true, ...(error ? { erro: error.message } : {}) };
    }
    if (err instanceof Aguardar) {
      if (Date.now() - Date.parse(e.preparo.desde!) < LIMITE_PREPARO_MS) {
        await gravar(e.id, { status: "processando", preparo: e.preparo, proxima_em: daqui(1) });
        return { id: e.id, aguardando: true };
      }
      if (e.publicar_em) return await conferir();
    }
    const passageiro = !(err instanceof ErroMeta) || err.passageiro;
    // Ordem final sem resposta clara: o Instagram dá para conferir pelo container; o Facebook, não.
    if (e.publicar_em && passageiro && e.rede === "facebook") return await conferir();
    if (err instanceof ErroMeta && err.codigo === 190) {
      await db.from("meta_conexoes").update({ status: "expirada", atualizado_em: new Date().toISOString() }).eq("id", e.conexao_id);
      await db.from("meta_historico").insert({ cliente_id: e.cliente_id, rede: e.rede, conta: e.conta, evento: "expirou", detalhe: "A Meta recusou a chave ao publicar; conecte de novo." });
    }
    if (passageiro && !(err instanceof Aguardar) && e.tentativas + 1 < TENTATIVAS) {
      await gravar(e.id, { status: "processando", preparo: e.preparo, tentativas: e.tentativas + 1, proxima_em: daqui(5), erro: `Tentando de novo: ${msg}` });
      return { id: e.id, repetir: true };
    }
    if (e.publicar_em && passageiro) return await conferir();
    const texto = err instanceof Aguardar ? "a Meta demorou demais para processar o vídeo" : msg;
    await gravar(e.id, { status: "erro", erro: texto, publicar_em: null });
    await avisar(e, `A publicação no ${nome} não saiu: ${texto}`);
    return { id: e.id, erro: texto };
  }
}

Deno.serve(async (req) => {
  if (req.method !== "POST") return json({ erro: "use POST" }, 405);
  const { data: ok } = await db.rpc("_meta_cron_ok", { p_senha: req.headers.get("x-cron") ?? "" });
  if (!ok) return json({ erro: "sem_permissao" }, 401);
  const { data, error } = await db.rpc("_envios_pegar", { p_max: 3 });
  if (error) return json({ erro: error.message }, 500);
  // Em paralelo: um vídeo lento não atrasa os outros.
  return json({ envios: await Promise.all(((data ?? []) as Envio[]).map(publicar)) });
});
