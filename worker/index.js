// Vídeos brutos dos posts, guardados no Cloudflare R2 (bucket spectra-videos). O resto do site é estático.
// Enviar, apagar e ver o espaço usado: só a equipe com permissão em Arquivos (quem decide é o banco, pela função acesso).
// Ver um vídeo: por endereço impossível de adivinhar, como já acontece com as mídias do Supabase.
const PARTE = 8 * 1024 * 1024;
const MAX = 10 * 1024 ** 3;
const ID = /^[a-f0-9]{40}\.[a-z0-9]{2,5}$/;
const TIPOS = { mp4: "video/mp4", m4v: "video/mp4", mov: "video/quicktime", webm: "video/webm", mkv: "video/x-matroska", avi: "video/x-msvideo", "3gp": "video/3gpp", mts: "video/mp2t" };

const json = (corpo, status = 200) => Response.json(corpo, { status, headers: { "Cache-Control": "no-store" } });
const erro = (texto, status) => json({ erro: texto }, status);

const liberados = new Map(); // token → até quando a resposta do banco vale (evita perguntar a cada pedaço)
async function podeEditar(request, env) {
  const auth = request.headers.get("Authorization") ?? "";
  if (!/^Bearer \S+$/.test(auth)) return 401;
  if ((liberados.get(auth) ?? 0) > Date.now()) return 200;
  const r = await fetch(`${env.SUPABASE_URL}/rest/v1/rpc/acesso`, { method: "POST",
    headers: { apikey: env.SUPABASE_KEY, Authorization: auth, "Content-Type": "application/json" }, body: JSON.stringify({ p_area: "arquivos", p_editar: true }) });
  if (r.status === 401) return 401;
  if (!r.ok) return r.status >= 500 ? 503 : 403;
  if ((await r.json()) !== true) return 403;
  if (liberados.size > 200) liberados.clear();
  liberados.set(auth, Date.now() + 60_000);
  return 200;
}

/** O Mac da Spectra envia o vídeo que editou com um código de uso curto, preso a um pedido em produção (quem confere é o banco). */
async function codigoDoMac(request, env) {
  const m = /^Envio ([0-9a-f]{64})$/.exec(request.headers.get("Authorization") ?? "");
  if (!m) return 401;
  if ((liberados.get(m[0]) ?? 0) > Date.now()) return 200;
  const r = await fetch(`${env.SUPABASE_URL}/rest/v1/rpc/envio_de_video_ok`, { method: "POST",
    headers: { apikey: env.SUPABASE_KEY, Authorization: `Bearer ${env.SUPABASE_KEY}`, "Content-Type": "application/json" }, body: JSON.stringify({ p_token: m[1] }) });
  if (!r.ok) return 503;
  if ((await r.json()) !== true) return 403;
  liberados.set(m[0], Date.now() + 60_000);
  return 200;
}

async function ver(request, env, id, url) {
  const o = request.method === "HEAD" ? await env.VIDEOS.head(id) : await env.VIDEOS.get(id, { range: request.headers, onlyIf: request.headers });
  if (!o) return erro("vídeo não encontrado", 404);
  const h = new Headers({ "Accept-Ranges": "bytes", "X-Content-Type-Options": "nosniff", "X-Robots-Tag": "noindex", "Referrer-Policy": "no-referrer", "Cache-Control": "private, max-age=3600", ETag: o.httpEtag });
  h.set("Content-Type", o.httpMetadata?.contentType ?? "video/mp4");
  if (url.searchParams.has("baixar")) h.set("Content-Disposition", `attachment; filename*=UTF-8''${encodeURIComponent(o.customMetadata?.nome ? decodeURIComponent(o.customMetadata.nome) : id).replace(/['()*]/g, escape)}`);
  if (request.method === "HEAD") { h.set("Content-Length", String(o.size)); return new Response(null, { headers: h }); }
  if (!("body" in o) || !o.body) return new Response(null, { status: request.headers.has("If-None-Match") ? 304 : 412, headers: h });
  if (!request.headers.has("Range") || !o.range) return new Response(o.body, { headers: h });
  const { offset, length, suffix } = o.range;
  const ini = suffix != null ? Math.max(0, o.size - suffix) : offset ?? 0;
  const tam = Math.min(suffix ?? length ?? o.size, o.size - ini);
  h.set("Content-Range", `bytes ${ini}-${ini + tam - 1}/${o.size}`);
  return new Response(o.body, { status: 206, headers: h });
}

async function atender(request, env) {
  const url = new URL(request.url);
  const [, , area, id, acao, n] = url.pathname.split("/");
  if (area !== "videos") return erro("não encontrado", 404);
  const m = request.method;
  if (id && !ID.test(id)) return erro("vídeo não encontrado", 404);
  if (id && !acao && (m === "GET" || m === "HEAD")) return ver(request, env, id, url);

  // O código do Mac só serve para enviar: não lista nem apaga vídeos.
  const doMac = /^Envio /.test(request.headers.get("Authorization") ?? "");
  if (doMac && !((!id && m === "POST") || (id && acao))) return erro("você não tem permissão para mexer em arquivos", 403);
  const st = doMac ? await codigoDoMac(request, env) : await podeEditar(request, env);
  if (st !== 200) return erro(st === 401 ? "entre de novo na plataforma" : st === 503 ? "não deu para conferir seu acesso agora" : "você não tem permissão para mexer em arquivos", st);

  if (!id && m === "GET") { // espaço usado
    let bytes = 0, videos = 0, cursor;
    do { const l = await env.VIDEOS.list({ cursor }); for (const o of l.objects) { bytes += o.size; videos++; } cursor = l.truncated ? l.cursor : undefined; } while (cursor);
    return json({ bytes, videos });
  }
  if (!id && m === "POST") {
    const { nome = "video", tipo = "", tamanho } = await request.json().catch(() => ({}));
    const ext = String(nome).split(".").pop().toLowerCase();
    if (!TIPOS[ext] && !/^video\/[\w.+-]+$/.test(tipo)) return erro("envie um arquivo de vídeo", 415);
    if (!(Number.isSafeInteger(tamanho) && tamanho > 0)) return erro("o arquivo está vazio", 400);
    if (doMac && tamanho > 300 * 1024 ** 2) return erro("o vídeo passa de 300 MB, o limite do Reels", 413);
    if (tamanho > MAX) return erro("o vídeo passa de 10 GB, o limite por arquivo", 413);
    const novo = `${[...crypto.getRandomValues(new Uint8Array(20))].map((b) => b.toString(16).padStart(2, "0")).join("")}.${TIPOS[ext] ? ext : "mp4"}`;
    const u = await env.VIDEOS.createMultipartUpload(novo, { httpMetadata: { contentType: TIPOS[ext] ?? tipo }, customMetadata: { nome: encodeURIComponent(String(nome).slice(0, 200)) } });
    return json({ id: novo, envio: u.uploadId, parte: PARTE });
  }
  if (id && !acao && m === "DELETE") { await env.VIDEOS.delete(id); return json({ ok: true }); }

  const envio = url.searchParams.get("envio");
  if (!id || !envio) return erro("não encontrado", 404);
  const u = env.VIDEOS.resumeMultipartUpload(id, envio);
  if (acao === "partes" && m === "PUT") {
    const num = Number(n), tam = Number(request.headers.get("Content-Length"));
    if (!Number.isInteger(num) || num < 1 || num > MAX / PARTE || !(tam > 0 && tam <= PARTE)) return erro("pedaço inválido", 400);
    return json(await u.uploadPart(num, request.body));
  }
  if (acao === "concluir" && m === "POST") {
    const { partes } = await request.json().catch(() => ({}));
    if (!Array.isArray(partes) || !partes.length) return erro("envio incompleto", 400);
    // Se a resposta de um "concluir" anterior se perdeu no caminho, o vídeo já está guardado.
    const o = await u.complete(partes).catch(async (e) => { const pronto = await env.VIDEOS.head(id); if (!pronto) throw e; return pronto; });
    return json({ ok: true, tamanho: o.size });
  }
  if (acao === "cancelar" && m === "POST") { await u.abort(); return json({ ok: true }); }
  return erro("não encontrado", 404);
}

export default {
  async fetch(request, env) {
    try { return await atender(request, env); } catch (e) { console.error(e); return erro("o envio falhou; tente de novo", 500); }
  },
};
