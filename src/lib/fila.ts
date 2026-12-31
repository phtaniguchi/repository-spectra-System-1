// Fila de aprovação dos posts, etapa por etapa.
// Uma etapa espera decisão por dois caminhos: um agente entregou uma versão (tabela aprovacoes)
// ou a própria equipe mandou a etapa do post para aprovação (status "Em aprovação" no post).
// Aqui os dois viram uma coisa só: um cartão por post. Toda decisão sobre etapa passa por este arquivo.
import { getDoc, patchDoc, saveDoc, type Doc } from "./db";
import { sb } from "./supabase";
import type { AgentOutput } from "./agents";
import { pedirAoEspecialista } from "./especialistas";
import { pedirCapa, videoDoReels } from "./capa";
import { comGancho } from "./ganchos";
import { pedirEdicao, type EntregaEdicao } from "./edicao";
import { temEstilo } from "./estiloCarrossel";
import { buscarArtes, type ArteComTexto } from "./textoArte";
import { emptyPost, ETAPAS_POST, resumoPortal, type Aprovacao, type Arquivo, type Demanda, type EtapaKey, type MidiaItem, type Post } from "./types";

type PostProposto = NonNullable<AgentOutput["posts"]>[number];
type Decisao = "aprovado" | "ajuste" | "rejeitado" | "substituida";
type ConteudoFila = AgentOutput & { decisoes?: Record<string, Decisao>; comentarios?: string[] };

export interface Cartao {
  chave: string;
  clienteId: string;
  /** null = post novo proposto por um agente; ele nasce no calendário na primeira decisão. */
  postId: string | null;
  /** Como o post fica se tudo o que está esperando for aprovado. */
  post: Post;
  /** Etapas esperando decisão e a entrega de onde vieram (null = enviada pela equipe). */
  etapas: Partial<Record<EtapaKey, Aprovacao | null>>;
  /** Entregas pendentes deste post, da mais nova para a mais antiga. */
  entregas: { a: Aprovacao; abertas: string[]; demanda?: Demanda }[];
  proposta?: number;
  /** O começo do Reels que a pessoa marcou na janela de aprovação, se trocou. */
  gancho?: number;
}

const TIPOS_POST = ["gerar_calendario", "escrever_post", "reescrever_com_feedback"];
const conteudo = (a: Aprovacao) => a.conteudo as ConteudoFila;
/** O post com a mídia que um agente entregou e espera aprovação. Só para mostrar: nada disso está no post ainda. */
export function comEntregaDeMidia(p: Post, id: string | undefined, cartoes: Cartao[]): { post: Post; entrega: Aprovacao | null } {
  const c = id ? cartoes.find((x) => x.postId === id) : undefined, a = c?.etapas.midia ?? null;
  return { post: a ? { ...p, etapas: { ...p.etapas, midia: c!.post.etapas.midia } } : p, entrega: a };
}
const chaves = (c: Cartao) => ETAPAS_POST.map((e) => e.k).filter((k) => k in c.etapas);
export const etapasAbertas = chaves;
/** Nome para mostrar quando a lista de agentes ainda não carregou ou o agente saiu dela. */
export const nomeAgente = (id?: string | null) => (id ? id[0].toUpperCase() + id.slice(1).replace(/_/g, " ") : "Equipe");
export const nomeEtapa = (k: EtapaKey) => ETAPAS_POST.find((e) => e.k === k)!.n;

/** O conteúdo da etapa, sem a situação: serve para saber se algo mudou. */
export const retrato = (p: Post, k: EtapaKey) => { const { status: _s, ...resto } = p.etapas[k]; return JSON.stringify(resto, Object.keys(resto).sort().concat(["id", "nome", "tipo"])); };

/** Dá para mandar esta etapa para aprovação? Roteiro e direção podem ir vazios (nem todo post tem). */
export function podeEnviar(p: Post, k: EtapaKey) {
  if (k === "midia") return p.etapas.midia.itens.length > 0;
  if (k === "tema") return !!p.etapas.tema.texto.trim();
  if (k === "legenda") return p.canal === "Stories" || !!p.etapas.legenda.texto.trim();
  return true;
}

/** Etapas que uma entrega traz para um post que já existe. */
function etapasDaEntrega(a: Aprovacao, post: Post, d?: Demanda): EtapaKey[] {
  const out = conteudo(a);
  const pedidas = Array.isArray(d?.entrada?.etapas) ? (d.entrada.etapas as EtapaKey[]) : null;
  let ks: EtapaKey[];
  if (a.tipo === "criar_arte" || a.tipo === "criar_capa") ks = ["midia"];
  else {
    const p = out.posts![0];
    ks = (["tema", "roteiro", "direcao", "legenda"] as const).filter((k) => p[k]?.trim() && (k !== "tema" || pedidas?.includes("tema")));
    if (pedidas) { const so = ks.filter((k) => pedidas.includes(k)); if (so.length) ks = so; }
    // O que já está aprovado e voltou igual não precisa ser decidido de novo.
    const novas = ks.filter((k) => !(post.etapas[k].status === "Aprovado" && (post.etapas[k] as { texto: string }).texto.trim() === p[k as "roteiro"]!.trim()));
    if (novas.length) ks = novas;
  }
  return ks.filter((k) => !out.decisoes?.[k]);
}

function comVersao(post: Post, k: EtapaKey, a: Aprovacao, d?: Demanda): Post {
  const out = conteudo(a);
  if (k === "midia" && a.tipo === "criar_capa") {
    const x = out.artes![0], m = post.etapas.midia;
    return { ...post, etapas: { ...post.etapas, midia: { ...m, capa: { id: x.id, nome: `${x.nome}.png`, video: out.capa_de! }, capaId: x.id } } };
  }
  if (k === "midia" && out.correcao) {
    // Só o texto mudou: a arte corrigida entra no lugar exato da outra, e as outras telas ficam onde estavam.
    const m = post.etapas.midia, { itens: ordem, sai } = out.correcao;
    const itens = [...ordem, ...m.itens.filter((x) => !sai.includes(x.id) && !ordem.some((o) => o.id === x.id))];
    const lugar = m.itens.findIndex((x) => x.id === m.capaId);
    const capaId = m.capaId && itens.some((x) => x.id === m.capaId) ? m.capaId : (m.itens.length === ordem.length && ordem[lugar] ? ordem[lugar] : itens[0])?.id;
    return { ...post, etapas: { ...post.etapas, midia: { ...m, itens, capaId } } };
  }
  if (k === "midia") {
    // No ajuste de uma arte, a nova entra no lugar da anterior.
    const antigas = [...((d?.entrada?.entrega_anterior as AgentOutput | undefined)?.artes ?? []).map((x) => x.id), ...((d?.entrada?.sai as string[] | undefined) ?? [])];
    const m = post.etapas.midia;
    const novos = (out.artes ?? []).map((x) => ({ id: x.id, nome: `${x.nome}.png`, tipo: "image/png", ...(x.video ? { video: x.video } : {}) }));
    const itens = [...m.itens.filter((x) => !antigas.includes(x.id) && !novos.some((n) => n.id === x.id)), ...novos];
    const capaId = m.capaId && itens.some((x) => x.id === m.capaId) ? m.capaId : novos[0]?.id;
    return { ...post, etapas: { ...post.etapas, midia: { ...m, itens, capaId } } };
  }
  const p = out.posts![0];
  return { ...post, ...(k === "tema" && p.titulo ? { titulo: p.titulo } : {}), etapas: { ...post.etapas, [k]: { ...post.etapas[k], texto: p[k] ?? "", ...(k === "roteiro" && p.ganchos ? { ganchos: p.ganchos } : {}) } } };
}

export function postDaProposta(a: Pick<Aprovacao, "agente_id">, clienteId: string, p: PostProposto): Post {
  const base = emptyPost(clienteId, p.data);
  // Calendário novo chega completo; os entregues antes do verificador 1.18.0 têm só tema e direção: o que está vazio fica "A fazer", e o Redator escreve quando o tema é aprovado (_diretor_passa_post).
  const soPlano = !p.roteiro?.trim() && !p.legenda?.trim();
  const texto = (t?: string) => (soPlano && !t?.trim() ? "Rascunho" : "Em aprovação") as "Rascunho" | "Em aprovação";
  return {
    ...base, titulo: p.titulo || p.tema || "Conteúdo", hora: p.hora || base.hora,
    canal: p.canal === "Stories" ? "Stories" : "Feed",
    formato: (["Estático", "Carrossel", "Reels"].includes(p.formato ?? "") ? p.formato : "Estático") as Post["formato"],
    geradoPorAgente: a.agente_id, status: "Rascunho",
    etapas: {
      tema: { texto: p.tema || p.titulo || "", refs: ["", "", ""], status: "Em aprovação" },
      roteiro: { texto: p.roteiro ?? "", ...(p.ganchos ? { ganchos: p.ganchos } : {}), status: texto(p.roteiro) },
      direcao: { texto: p.direcao ?? "", edicao: "", status: texto(p.direcao) },
      midia: { itens: [], status: "Rascunho" },
      legenda: { texto: p.legenda ?? "", status: p.legenda?.trim() ? "Em aprovação" : "Rascunho" },
    },
  };
}
export const idDaProposta = (a: Aprovacao, i: number) => `${a.id}-${i}`;

/** Junta entregas dos agentes e etapas dos posts. O que não é de post volta em "outras". */
export function montarFila(aprovs: Aprovacao[], posts: Doc<Post>[], demandas: Demanda[]): { cartoes: Cartao[]; outras: Aprovacao[] } {
  const porId = new Map(posts.map((p) => [p.id, p]));
  const demDe = new Map(demandas.filter((d) => d.aprovacao_id).map((d) => [d.aprovacao_id!, d]));
  const doPost = new Map<string, Cartao>();
  const novos: Cartao[] = [], outras: Aprovacao[] = [];
  for (const p of posts) {
    const espera = ETAPAS_POST.filter((e) => p.etapas?.[e.k]?.status === "Em aprovação");
    if (espera.length) doPost.set(p.id, { chave: p.id, clienteId: p.clienteId, postId: p.id, post: p, etapas: Object.fromEntries(espera.map((e) => [e.k, null])), entregas: [] });
  }
  const pend = aprovs.filter((a) => a.status === "pendente").sort((a, b) => b.criado_em.localeCompare(a.criado_em));
  for (const a of pend) {
    const out = conteudo(a), d = demDe.get(a.id);
    const alvo = out.post_id && a.cliente_id ? porId.get(out.post_id) : undefined;
    // Capa de um vídeo que já saiu do post: não vale mais, e o banco fecha a entrega sozinho.
    if (a.tipo === "criar_capa" && alvo && videoDoReels(alvo)?.id !== out.capa_de) continue;
    const deUmPost = (["criar_arte", "criar_capa"].includes(a.tipo) && !!out.artes?.length) || (["escrever_post", "reescrever_com_feedback"].includes(a.tipo) && out.posts?.length === 1);
    if (alvo && alvo.clienteId === a.cliente_id && deUmPost) {
      const ks = etapasDaEntrega(a, alvo, d);
      if (!ks.length) { outras.push(a); continue; }
      const c = doPost.get(alvo.id) ?? { chave: alvo.id, clienteId: alvo.clienteId, postId: alvo.id, post: alvo, etapas: {}, entregas: [] };
      for (const k of ks) if (!c.etapas[k]) { c.etapas[k] = a; c.post = comVersao(c.post, k, a, d); } // a mais nova vale
      c.entregas.push({ a, abertas: ks, demanda: d });
      doPost.set(alvo.id, c);
    } else if (!out.post_id && a.cliente_id && out.posts?.length && TIPOS_POST.includes(a.tipo)) {
      const abertas = out.posts.map((_, i) => `p${i}`).filter((k) => !out.decisoes?.[k]);
      const antes = novos.length;
      out.posts.forEach((p, i) => {
        if (out.decisoes?.[`p${i}`] || porId.has(idDaProposta(a, i))) return;
        const post = postDaProposta(a, a.cliente_id!, p);
        novos.push({ chave: idDaProposta(a, i), clienteId: a.cliente_id!, postId: null, post, proposta: i, entregas: [{ a, abertas, demanda: d }],
          etapas: Object.fromEntries(ETAPAS_POST.filter((e) => post.etapas[e.k].status === "Em aprovação").map((e) => [e.k, a])) });
      });
      if (novos.length === antes) outras.push(a); // os posts já nasceram, só faltou fechar a entrega
    } else outras.push(a);
  }
  const alta = (c: Cartao) => (c.entregas.some((e) => e.a.prioridade === "alta") ? 0 : 1);
  const quando = (c: Cartao) => `${c.post.data || "9999"}${c.post.hora ?? ""}`;
  return { cartoes: [...doPost.values(), ...novos].sort((x, y) => alta(x) - alta(y) || quando(x).localeCompare(quando(y))), outras };
}

/** Só para o contador do menu: carrega o mínimo. */
export async function contarFila(): Promise<number> {
  const { data } = await sb.from("aprovacoes").select("id,agente_id,cliente_id,tipo,conteudo,status,prioridade,criado_em").eq("status", "pendente").limit(300);
  const aprovs = (data ?? []) as Aprovacao[];
  const ids = [...new Set(aprovs.map((a) => conteudo(a)?.post_id).filter((x): x is string => !!x && /^[\w-]+$/.test(x)))];
  const filtro = [...ETAPAS_POST.map((e) => `data->etapas->${e.k}->>status.eq."Em aprovação"`), ...(ids.length ? [`id.in.(${ids.join(",")})`] : [])].join(",");
  const { data: ps } = await sb.from("posts").select("id,data").or(filtro).limit(1000);
  const { cartoes, outras } = montarFila(aprovs, (ps ?? []).map((r: { id: string; data: Post }) => ({ ...r.data, id: r.id })), []);
  return cartoes.length + outras.length;
}

// ---------- decisões ----------

/** Anota a decisão na entrega; quando não sobra nada nela, fecha a entrega. Devolve se fechou. */
async function registrar(e: Cartao["entregas"][number], decididas: Record<string, Decisao>, comentario: string | null, por?: string): Promise<boolean> {
  const { data, error } = await sb.from("aprovacoes").select("*").eq("id", e.a.id).maybeSingle();
  if (error) throw error;
  const atual = data as Aprovacao | null;
  if (!atual || atual.status !== "pendente") return false; // outra pessoa já fechou
  const out = conteudo(atual);
  const decisoes = { ...out.decisoes, ...decididas };
  const comentarios = [...(out.comentarios ?? []), ...(comentario ? [comentario] : [])];
  const fechou = e.abertas.every((k) => decisoes[k]);
  const v = Object.values(decisoes);
  const status = v.includes("ajuste") ? "ajuste" : v.includes("aprovado") ? "aprovado" : "rejeitado";
  const { error: e2 } = await sb.from("aprovacoes").update({
    conteudo: { ...out, decisoes, comentarios },
    ...(fechou ? { status, feedback: comentarios.join("\n") || null, decidido_por: por, decidido_em: new Date().toISOString() } : {}),
  }).eq("id", atual.id).eq("status", "pendente");
  if (e2) throw e2;
  if (fechou) {
    if (atual.execucao_id) await sb.from("agente_execucoes").update({ status: status === "rejeitado" ? "cancelada" : "concluida" }).eq("id", atual.execucao_id);
    if (status === "aprovado" && atual.cliente_id && out.memorias?.length)
      await sb.from("marca_memoria").insert(out.memorias.map((m) => ({ cliente_id: atual.cliente_id, categoria: m.categoria, texto: m.texto, fonte: "agente" })));
  }
  return fechou;
}

/** O post como está agora no banco; se ainda é só uma proposta, ele nasce aqui. */
async function postAtual(c: Cartao): Promise<{ id: string; post: Post }> {
  if (c.postId) {
    const post = await getDoc<Post>("posts", c.postId);
    if (!post) throw new Error("este post foi excluído");
    return { id: c.postId, post };
  }
  const id = idDaProposta(c.entregas[0].a, c.proposta!);
  const existe = await getDoc<Post>("posts", id);
  if (!existe) await saveDoc<Post>("posts", c.post, id);
  return { id, post: existe ?? c.post };
}

/** A etapa que a pessoa viu ainda é a mesma? Só vale para etapa enviada pela equipe: a entrega do agente não muda. */
function conferir(c: Cartao, k: EtapaKey, post: Post) {
  if (!c.postId || c.etapas[k]) return;
  if (post.etapas[k].status !== "Em aprovação" || retrato(post, k) !== retrato(c.post, k)) throw new Error(`a etapa ${nomeEtapa(k)} mudou enquanto você olhava; confira a versão nova`);
}

/** Fecha as decisões tomadas em todas as entregas do cartão. */
async function anotar(c: Cartao, ks: EtapaKey[], decisao: Decisao, comentario: string | null, por?: string) {
  let fechadas = 0;
  if (c.proposta !== undefined) { if (await registrar(c.entregas[0], { [`p${c.proposta}`]: "aprovado" }, comentario, por)) fechadas++; return fechadas; }
  for (const e of c.entregas) {
    const minhas = Object.fromEntries(ks.filter((k) => e.abertas.includes(k)).map((k) => [k, c.etapas[k]?.id === e.a.id ? decisao : "substituida" as Decisao]));
    if (Object.keys(minhas).length && await registrar(e, minhas, c.entregas[0] === e || Object.values(minhas).includes(decisao) ? comentario : null, por)) fechadas++;
  }
  return fechadas;
}

export interface Resultado { postId: string; postAprovado: boolean; fechadas: number }

export async function aprovarEtapas(c: Cartao, ks: EtapaKey[], por?: string): Promise<Resultado> {
  const { id, post } = await postAtual(c);
  let novo: Post = post;
  for (const k of ks) {
    conferir(c, k, post);
    const a = c.etapas[k];
    if (a?.tipo === "criar_capa" && videoDoReels(novo)?.id !== conteudo(a).capa_de) throw new Error("o vídeo deste Reels mudou; a capa nova chega em seguida");
    if (a && c.postId) novo = comVersao(novo, k, a, c.entregas.find((e) => e.a.id === a.id)?.demanda);
    if (k === "roteiro") novo = comGancho(novo, c.gancho);
    novo = { ...novo, etapas: { ...novo.etapas, [k]: { ...novo.etapas[k], status: "Aprovado" } } };
  }
  const status = resumoPortal(novo);
  await patchDoc<Post>("posts", id, { etapas: novo.etapas, status, titulo: novo.titulo });
  const arte = ks.includes("midia") ? c.etapas.midia : null;
  if (arte) for (const x of conteudo(arte).artes ?? [])
    await saveDoc<Arquivo>("arquivos", { clienteId: c.clienteId, nome: `${x.nome}.png`, tipo: "image/png", pasta: arte.tipo === "criar_capa" ? "Usados" : "A usar", assetId: x.id, em: new Date().toISOString() }, `arte-${x.id.replace(/\W/g, "-")}`);
  if (arte) for (const x of conteudo(arte).artes ?? []) if (x.video) // o vídeo também fica em Arquivos, para baixar e postar à mão
    await saveDoc<Arquivo>("arquivos", { clienteId: c.clienteId, nome: `${x.nome}.mp4`, tipo: "video/mp4", pasta: "A usar", assetId: x.video, em: new Date().toISOString() }, `arte-${x.video.replace(/\W/g, "-")}`);
  return { postId: id, postAprovado: status === "Aprovado", fechadas: await anotar(c, ks, "aprovado", null, por) };
}

/** Carrossel em que pelo menos uma tela tem a versão em vídeo. */
export const temMovimento = (p: Post) => p.etapas.midia.itens.some((m) => !!m.video);
const temVideo = (p: Post) => p.etapas.midia.itens.some((m) => /^video\//.test(m.tipo ?? "") || /\.(mp4|mov|m4v)$/i.test(m.id));

/** Pede o ajuste de uma etapa. O especialista refaz só ela; devolve quem ficou com o pedido. */
export async function ajustarEtapa(c: Cartao, k: EtapaKey, texto: string, por?: string, /** No Reels com capa: o que precisa mudar. */ alvo: "capa" | "video" = "video", /** Refazer o carrossel em outro estilo. */ estilo?: string, /** Refazer a arte com estas fotos. */ fotos?: MidiaItem[]): Promise<Resultado & { quem: "redator" | "designer" | "editor" | "equipe" }> {
  const { id, post } = await postAtual(c);
  conferir(c, k, post);
  const a = c.etapas[k];
  // Vídeo que saiu da edição automática volta para o Editor de vídeo; o que a equipe enviou pronto, a equipe troca.
  const doVideo = k === "midia" && videoDoReels(c.post);
  const { data: edicoes } = doVideo ? await sb.from("demandas").select("resultado").eq("tipo", "editar_reels").eq("status", "entregue").eq("entrada->>post_id", id) : { data: null };
  const daEdicao = !!doVideo && !!edicoes?.some((d) => { const r = d.resultado as EntregaEdicao | null; return r?.video?.id === doVideo.id || r?.outras?.some((o) => o.video.id === doVideo.id); });
  // Uma versão nova recusada não derruba o que já estava aprovado no post.
  const temCapa = k === "midia" && !!c.post.etapas.midia.capa && !!videoDoReels(c.post);
  if (post.etapas[k].status !== "Aprovado" || (temCapa && alvo === "video")) {
    const etapas = { ...post.etapas, [k]: { ...post.etapas[k], status: "Ajuste" } } as Post["etapas"];
    await patchDoc<Post>("posts", id, { etapas, status: resumoPortal({ ...post, etapas }) });
  }
  const quem = k !== "midia" ? "redator" : temCapa && alvo === "capa" ? "designer" : daEdicao ? "editor" : temVideo(c.post) ? "equipe" : "designer";
  const material = fotos?.length ? { ...c.post.material, agente: undefined, fotos, em: new Date().toISOString() } : c.post.material;
  const corrigida = a ? conteudo(a).correcao : undefined; // a entrega traz só a tela corrigida: o ajuste vale para a arte inteira
  const orig = a && !corrigida ? c.entregas.find((e) => e.a.id === a.id)?.demanda : undefined;
  const comEscolha = comGancho(c.post, c.gancho), e = comEscolha.etapas, nome = nomeEtapa(k);
  const comum = { cliente_id: c.clienteId, prioridade: "normal" as const, titulo: `Ajuste em ${nome}: ${c.post.titulo || "post"}`.slice(0, 200) };
  const entrada = { post_id: id, etapas: [k], ajuste_pedido: texto, ...(orig ? { demanda_anterior: orig.id } : {}) };
  if (quem === "redator") await pedirAoEspecialista({ ...comum, agente_id: "redator", tipo: "reescrever_com_feedback",
    instrucoes: `Refaça só a etapa ${nome} deste post, seguindo o ajuste pedido. Devolva as outras etapas exatamente como estão.`,
    entrada: { ...entrada, post_atual: comEscolha, entrega_anterior: { posts: [{ titulo: c.post.titulo, data: c.post.data, hora: c.post.hora, canal: c.post.canal, formato: c.post.formato,
      tema: e.tema.texto, roteiro: e.roteiro.texto, ...(e.roteiro.ganchos ? { ganchos: e.roteiro.ganchos } : {}), direcao: e.direcao.texto, legenda: e.legenda.texto }] } } });
  if (quem === "editor") await pedirEdicao(id, { ajuste: texto });
  if (quem === "designer" && temCapa) await pedirCapa({ ...c.post, id }, { texto, anterior: [{ id: e.midia.capa!.id, nome: e.midia.capa!.nome }], demandaAnterior: orig?.id });
  else if (quem === "designer") await pedirAoEspecialista({ ...comum, agente_id: "designer", tipo: "criar_arte",
    instrucoes: `Refaça a arte deste post (${c.post.formato}, ${c.post.canal}) seguindo o ajuste pedido.${orig ? ` Pedido original: ${orig.instrucoes}` : ""}`,
    entrada: { ...entrada, ...(material ? { material } : {}), ...(estilo ? { estilo } : {}), ...(temEstilo(c.post) ? { movimento: temMovimento(c.post) || !!c.post.material?.movimento } : {}), ...(corrigida ? { sai: corrigida.sai } : {}), entrega_anterior: { artes: (a && !corrigida ? conteudo(a).artes : null) ?? e.midia.itens.map((m) => ({ id: m.id, nome: m.nome ?? "arte" })) },
      post: { titulo: c.post.titulo, data: c.post.data, formato: c.post.formato, canal: c.post.canal, tema: e.tema.texto, roteiro: e.roteiro.texto, direcao: e.direcao.texto, legenda: e.legenda.texto } } });
  // Só depois do pedido: com ele na fila, o banco não pede outra arte por causa do material mudado.
  const guardado = fotos?.length ? material : post.material;
  if (quem === "designer" && !temCapa && guardado && (estilo || fotos?.length)) await patchDoc<Post>("posts", id, { material: { ...guardado, ...(estilo ? { estilo } : {}) } });
  // O vídeo vai ser trocado e a capa sai de uma cena dele: esta não chegou a ser avaliada.
  if (a?.tipo === "criar_capa" && (quem === "equipe" || quem === "editor")) return { postId: id, postAprovado: false, quem, fechadas: await anotar(c, [k], "substituida", "O vídeo vai ser trocado; a capa não foi avaliada.", por) };
  return { postId: id, postAprovado: false, quem, fechadas: await anotar(c, [k], "ajuste", `${nome}: ${texto}`, por) };
}

export interface Correcao {
  postId: string; /** O post como a pessoa viu. */ post: Post; cartao?: Cartao; capa: boolean;
  artes: ArteComTexto[]; trocas: { arte: string; i: number; de: string; para: string }[]; /** Só liga ou tira o movimento: vale para todas as telas. */ movimento?: boolean;
}
/** Liga ou tira o movimento de um carrossel já feito. A arte é a mesma; ela volta para Aprovações. */
export async function mudarMovimento(x: { postId: string; post: Post; cartao?: Cartao; movimento: boolean }, por?: string) {
  const itens = x.post.etapas.midia.itens, artes = await buscarArtes(x.post.clienteId, itens, x.cartao?.etapas.midia);
  if (artes.length !== itens.length) throw new Error("uma das telas foi enviada pronta, e só as telas feitas aqui podem ter movimento");
  await corrigirTexto({ ...x, capa: false, artes, trocas: [] }, por);
  const p = await getDoc<Post>("posts", x.postId);
  if (p?.material) await patchDoc<Post>("posts", x.postId, { material: { ...p.material, movimento: x.movimento } });
}

/** A equipe escreveu o texto certo: o Mac troca só ele, e a arte volta para Aprovações. Ninguém redesenha nada. */
export async function corrigirTexto({ postId, post: visto, cartao: c, capa, artes, trocas, movimento }: Correcao, por?: string) {
  const agora = await getDoc<Post>("posts", postId);
  if (!agora) throw new Error("este post foi excluído");
  if (["Publicado", "Programação automática"].includes(agora.publicacao ?? "")) throw new Error("este post já está programado ou publicado; cancele a programação antes de corrigir a arte");
  const a = c?.etapas.midia ?? null, m = agora.etapas.midia, v = visto.etapas.midia, ids = (l: MidiaItem[]) => l.map((x) => x.id).join();
  if (capa ? videoDoReels(agora)?.id !== v.capa?.video || (!a && m.capa?.id !== v.capa?.id) : !a && ids(m.itens) !== ids(v.itens)) throw new Error("a arte deste post mudou enquanto você olhava; abra de novo");
  if (a) { const { data } = await sb.from("aprovacoes").select("status").eq("id", a.id).maybeSingle(); if (data?.status !== "pendente") throw new Error("outra pessoa já decidiu esta arte; abra de novo"); }
  const tipo = capa ? "criar_capa" : "criar_arte";
  const { data: fazendo, error } = await sb.from("demandas").select("id").eq("tipo", tipo).eq("entrada->>post_id", postId).in("status", ["na_fila", "em_producao", "aguardando_cota"]).limit(1);
  if (error) throw error;
  if (fazendo?.length) throw new Error(`${capa ? "a capa" : "a arte"} deste post já está sendo feita`);
  const mudaram = new Set(movimento === undefined ? trocas.map((t) => t.arte) : artes.map((x) => x.id)), noPost = new Set(m.itens.map((x) => x.id)), video = videoDoReels(agora), e = visto.etapas;
  const frase = movimento !== undefined ? (movimento ? "Pôr movimento no carrossel" : "Deixar o carrossel parado") : trocas.map((t) => `“${t.de}” → ${t.para ? `“${t.para}”` : "tirar"}`.replace(/\n/g, " / ")).join("; ");
  await pedirAoEspecialista({ agente_id: "designer", cliente_id: visto.clienteId, tipo, prioridade: "alta", titulo: `${movimento === undefined ? "Corrigir texto" : movimento ? "Pôr movimento" : "Tirar movimento"}: ${visto.titulo || "post"}`.slice(0, 200),
    instrucoes: movimento !== undefined ? `${frase}. A arte é a mesma.` : `A equipe corrigiu só o texto ${capa ? "desta capa" : "desta arte"}: ${frase}`.slice(0, 8000),
    entrada: { post_id: postId, etapas: ["midia"], ...(capa ? { video: { id: video!.id, nome: video!.nome ?? "", tipo: video!.tipo ?? "" } } : {}),
      post: { titulo: visto.titulo, data: visto.data, formato: visto.formato, canal: visto.canal, tema: e.tema.texto, roteiro: e.roteiro.texto, direcao: e.direcao.texto, legenda: e.legenda.texto },
      correcao: { trocas, ...(movimento === undefined ? {} : { movimento }), artes: artes.filter((x) => mudaram.has(x.id)), ...(capa ? {} : { itens: v.itens, sai: [...new Set([...m.itens, ...v.itens].map((x) => x.id))].filter((x) => mudaram.has(x) || !v.itens.some((y) => y.id === x)),
        // Telas que ainda só existem na entrega que está sendo trocada: seguem junto, sem mudar.
        junto: artes.filter((x) => !mudaram.has(x.id) && !noPost.has(x.id)) }) } } });
  // Com o texto errado, a arte não pode ir para as redes. A capa nova já segura a publicação sozinha.
  if (!capa || m.status !== "Aprovado") {
    const etapas = { ...agora.etapas, midia: { ...m, status: "Ajuste" as const } };
    await patchDoc<Post>("posts", postId, { etapas, status: resumoPortal({ ...agora, etapas }) });
  }
  if (c && a) await anotar(c, ["midia"], "ajuste", movimento === undefined ? `Texto corrigido pela equipe: ${frase}` : frase, por);
}

/** Recusa o que o agente propôs: o post novo não entra no calendário, ou a versão nova é descartada e o post fica como estava. */
export async function recusar(c: Cartao, k: EtapaKey | null, motivo: string, por?: string): Promise<number> {
  if (c.proposta !== undefined) return (await registrar(c.entregas[0], { [`p${c.proposta}`]: "rejeitado" }, `${c.post.titulo}: ${motivo}`, por)) ? 1 : 0;
  return k ? anotar(c, [k], "rejeitado", `${nomeEtapa(k)}: ${motivo}`, por) : 0;
}

// ---------- situação de cada etapa, para as telas do post ----------
export type Situacao = "Aprovado" | "Em aprovação" | "Em produção" | "Em ajuste" | "A fazer";
export const SITUACAO: Record<Situacao, { cor: string; pill: string }> = {
  Aprovado: { cor: "#2f7d5b", pill: "ok" }, "Em aprovação": { cor: "#c98a12", pill: "warn" }, "Em produção": { cor: "#6a45c9", pill: "violet" },
  "Em ajuste": { cor: "#b4382f", pill: "bad" }, "A fazer": { cor: "#8a8597", pill: "" },
};

export function situacoes(p: Post, id: string | undefined, cartoes: Cartao[], demandas: Demanda[]): Record<EtapaKey, Situacao> {
  const naFila = cartoes.find((c) => c.postId === id && !!id);
  const fazendo = new Set<EtapaKey>();
  for (const d of demandas) if (id && d.entrada?.post_id === id && ["na_fila", "em_producao", "aguardando_cota"].includes(d.status))
    for (const k of (d.entrada.etapas as EtapaKey[] | undefined) ?? (["criar_arte", "criar_capa", "editar_reels"].includes(d.tipo) ? ["midia"] : ["revisar_publicacao", "distribuir"].includes(d.tipo) ? [] : ["roteiro", "direcao", "legenda"]) as EtapaKey[]) fazendo.add(k);
  return Object.fromEntries(ETAPAS_POST.map(({ k }) => {
    const s = p.etapas[k].status;
    return [k, naFila && k in naFila.etapas ? "Em aprovação" : fazendo.has(k) && s !== "Aprovado" ? "Em produção" : s === "Rascunho" ? "A fazer" : s === "Ajuste" ? "Em ajuste" : s];
  })) as Record<EtapaKey, Situacao>;
}
export function situacaoGeral(s: Record<EtapaKey, Situacao>): Situacao {
  const v = Object.values(s);
  if (v.every((x) => x === "Aprovado")) return "Aprovado";
  return (["Em aprovação", "Em ajuste", "Em produção"] as const).find((x) => v.includes(x)) ?? "A fazer";
}
