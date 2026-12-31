import { sb, SUPA_KEY, SUPA_URL, uid } from "./supabase";
import type { PublicacaoPedida } from "./publicar";
import { getDoc, listDocs, patchDoc, recarregar, saveDoc } from "./db";
import { ehImagem } from "./anexos";
import { idDaProposta, postDaProposta } from "./fila";
import { resumoPortal, type Aprovacao, type Arquivo, type Briefing, type Concorrencia, type Concorrente, type Gancho, type KitVisual, type MidiaItem, type Oferta, type PedidoVideo, type Post, type Promessa } from "./types";

export interface AgentResult {
  execucao_id: string;
  aprovacao_id: string | null;
  autonomia: string;
  saida: AgentOutput;
  custo_usd: number;
}
export interface AgentOutput {
  titulo?: string;
  resumo?: string;
  resultado?: string;
  posts?: { titulo: string; data?: string; hora?: string; canal?: string; formato?: string; tema?: string; roteiro?: string; /** Só no Reels: os começos para a equipe escolher. */ ganchos?: Gancho[]; direcao?: string; legenda?: string }[];
  memorias?: { categoria: string; texto: string }[];
  /** Artes do Designer do Mac: PNG no Storage (id) + o HTML que gerou cada uma. */
  /** Só na capa de Reels: o vídeo de onde ela saiu. */ capa_de?: string;
  artes?: { id: string; nome: string; formato: string; html?: string; /** A mesma tela com movimento. */ video?: string; /** Só nas opções de logo: a ideia por trás. */ conceito?: string }[];
  /** Correção de texto: o que mudou, a mídia do post como fica (a arte corrigida no lugar da outra) e o que sai dela. */
  correcao?: { trocas: { nome: string; de: string; para: string }[]; itens: MidiaItem[]; sai: string[] };
  /** Os posts-modelo que o agente recebeu ao fazer esta entrega. */
  modelos?: { id: string; tipo: string; titulo: string }[];
  /** Estilo visual do carrossel entregue. */
  estilo?: { id: string; nome: string };
  /** Carrossel com movimento: quantas telas viraram vídeo e quantas ficaram paradas porque não deu certo. */
  movimento?: { telas: number; paradas: number };
  /** Post de onde veio o pedido de arte. */
  post_id?: string;
  /** Kit visual proposto pelo Designer do Mac (só campos conhecidos, já conferidos no Mac). */
  kit?: Partial<KitVisual>;
  /** Arquivo da marca que o Designer identificou como logo. */
  logo_id?: string;
  /** Campos da análise (Onboarding) que o Estrategista preencheu ao escrever o documento. */
  materiais?: Partial<Record<"instagram" | "perfil" | "campanhas" | "resultados" | "complementos", string>>;
  /** Oferta do cliente e três promessas; a equipe escolhe uma ao aprovar a análise. */
  oferta?: Oferta;
  promessas?: Promessa[];
  /** Concorrentes sugeridos pelo Espião; a equipe confirma até três ao aprovar. */
  concorrentes?: Concorrente[];
  /** Post pronto para as redes: a versão exata que o Revisor conferiu. */
  publicacao?: PublicacaoPedida;
  /** Arquivos que vieram com o pedido ao Diretor (só no pedido de edição de vídeo). */
  anexos?: MidiaItem[];
  /** Formato que o Editor definiu para o vídeo. */
  pedido?: Partial<Pick<PedidoVideo, "formato" | "enquadramento" | "duracao">>;
  uso_das_referencias?: { referencia: string; o_que_aproveitei?: string; como_ficou_proprio?: string }[];
}

const ERROS: Record<string, string> = {
  sem_chave: "Nenhuma chave de IA configurada no Supabase (ANTHROPIC_API_KEY ou OPENAI_API_KEY).",
  sem_permissao: "Sua conta ainda não foi aprovada pela administração.",
  agente_pausado: "Este agente está pausado na Central de agentes.",
  limite_custo: "Este agente atingiu o limite de gasto do mês.",
};

/** Executa um agente pela função "agente" do Supabase. */
export async function runAgent(agente_id: string, acao: string, cliente_id: string | null, entrada: Record<string, unknown>, gatilho = "manual"): Promise<AgentResult> {
  const { data: { session } } = await sb.auth.getSession();
  const r = await fetch(`${SUPA_URL}/functions/v1/agente`, {
    method: "POST",
    headers: { "Content-Type": "application/json", apikey: SUPA_KEY, Authorization: `Bearer ${session?.access_token ?? SUPA_KEY}` },
    body: JSON.stringify({ agente_id, acao, cliente_id, entrada, gatilho }),
  });
  const d = await r.json().catch(() => ({}));
  if (!r.ok || d.error) throw new Error(ERROS[d.error] ?? d.detalhe ?? d.error ?? `Erro ${r.status}`);
  return d as AgentResult;
}

/** O que a equipe escolheu na própria aprovação. */
export interface Escolhas { promessa?: string; concorrentes?: Concorrente[]; /** Id da opção de logo escolhida. */ logo?: string }
export const MAX_CONCORRENTES = 3;

/** A promessa e a oferta ficam no cérebro da marca, onde todos os agentes leem. A versão nova pausa a anterior. */
export async function guardarEstrategia(cid: string, promessa?: string, oferta?: Oferta) {
  const regras = [
    ...(promessa ? [{ categoria: "posicionamento", inicio: "Promessa principal:", texto: promessa }] : []),
    ...(oferta ? [{ categoria: "oferta", inicio: "Oferta principal:", texto: `${oferta.descricao}${oferta.trava ? ` O que trava a compra: ${oferta.trava}` : ""}` }] : []),
  ];
  if (!regras.length) return false;
  for (const r of regras) {
    const { error } = await sb.from("marca_memoria").update({ ativo: false }).eq("cliente_id", cid).eq("fonte", "analise").eq("ativo", true).like("texto", `${r.inicio}%`);
    if (error) throw error;
  }
  const { error } = await sb.from("marca_memoria").insert(regras.map((r) => ({ cliente_id: cid, categoria: r.categoria, texto: `${r.inicio} ${r.texto}`, fonte: "analise" })));
  if (error) throw error;
  return true;
}

/** Aplica o resultado aprovado no lugar certo da plataforma. */
export async function applyApproval(a: Aprovacao, auto = false, escolhas: Escolhas = {}): Promise<string> {
  const out = a.conteudo as AgentOutput;
  const cid = a.cliente_id;
  const done: string[] = [];

  // Publicação: quem agenda é o banco, no momento em que a aprovação é gravada.
  if (a.tipo === "revisar_publicacao") return "Publicação agendada";

  if (cid && out.memorias?.length) {
    await sb.from("marca_memoria").insert(out.memorias.map((m) => ({ cliente_id: cid, categoria: m.categoria, texto: m.texto, fonte: "agente" })));
    done.push(`${out.memorias.length} regra(s) no cérebro da marca`);
  }

  // Pedido feito de dentro de um post: atualiza esse post em vez de criar outro.
  const alvo = out.post_id && out.posts?.length === 1 && a.tipo !== "gerar_calendario" ? await getDoc<Post>("posts", out.post_id) : null;
  if (cid && alvo && out.posts) {
    const p = out.posts[0];
    const et = alvo.etapas;
    const etapas = {
      ...et,
      roteiro: p.roteiro ? { ...et.roteiro, texto: p.roteiro, ...(p.ganchos ? { ganchos: p.ganchos } : {}), status: "Em aprovação" as const } : et.roteiro,
      direcao: p.direcao ? { ...et.direcao, texto: p.direcao, status: "Em aprovação" as const } : et.direcao,
      legenda: p.legenda ? { ...et.legenda, texto: p.legenda, status: "Em aprovação" as const } : et.legenda,
    };
    await patchDoc<Post>("posts", out.post_id!, { etapas, status: resumoPortal({ ...alvo, etapas }) });
    done.push("post atualizado");
  } else if (cid && out.posts?.length && ["gerar_calendario", "escrever_post", "reescrever_com_feedback"].includes(a.tipo)) {
    for (const [i, p] of out.posts.entries()) {
      const id = idDaProposta(a, i);
      if (!(await getDoc<Post>("posts", id))) await saveDoc("posts", postDaProposta(a, cid, p), id);
    }
    done.push(`${out.posts.length} post(s) no calendário`);
  }

  // Logo nova: a equipe escolhe uma das opções aqui; o ok do cliente é registrado na etapa 05 do Onboarding.
  if (cid && a.tipo === "criar_logo") {
    const logo = out.artes?.find((x) => x.id === escolhas.logo);
    if (!logo) throw new Error("Escolha uma das opções de logo.");
    const patch: Partial<KitVisual> = { logoId: logo.id, logoOrigem: "criada", logoConfirmada: false, ...(logo.conceito ? { conceitoLogo: logo.conceito } : {}) };
    const [atual] = await listDocs<KitVisual>("kits_visuais", [["clienteId", cid]]);
    if (atual) await patchDoc<KitVisual>("kits_visuais", atual.id, patch);
    else await saveDoc<KitVisual>("kits_visuais", { clienteId: cid, ...patch }, `${cid}-kit`);
    await saveDoc<Arquivo>("arquivos", { clienteId: cid, nome: `Logo - ${logo.nome}.png`, tipo: "image/png", pasta: "Marca", assetId: logo.id, em: new Date().toISOString() }, `logo-${a.id}`);
    done.push("logo salva no Onboarding; falta o ok do cliente");
  }

  if (cid && a.tipo === "criar_kit_visual" && out.kit) {
    // Preenche só os campos que o Designer decidiu; arquivos, links, direcionamento e o resto ficam como estão.
    const lista = await listDocs<KitVisual>("kits_visuais", [["clienteId", cid]]);
    const atual = lista[0];
    const permitidos: (keyof KitVisual)[] = ["essencia", "personalidade", "posicionamento", "tom", "linguagem", "cores", "hierarquiaCores", "fontes", "escala",
      "conceitoLogo", "versoes", "protecao", "tamanhoMin", "elementos", "fotografia", "grade", "alinhamento", "quebras", "modelos", "usosIncorretos", "observacoes"];
    const patch: Partial<KitVisual> = {};
    for (const campo of permitidos) if (out.kit[campo] !== undefined) (patch as Record<string, unknown>)[campo] = out.kit[campo];
    if (out.logo_id && !atual?.logoId) patch.logoId = out.logo_id;
    if (atual) await patchDoc<KitVisual>("kits_visuais", atual.id, patch);
    else await saveDoc<KitVisual>("kits_visuais", { clienteId: cid, ...patch }, `${cid}-kit`);
    done.push(`kit visual preenchido (${Object.keys(patch).length} campo(s))`);
    if (out.artes?.length) {
      for (const arte of out.artes) await saveDoc<Arquivo>("arquivos", { clienteId: cid, nome: `${arte.nome}.png`, tipo: "image/png", pasta: "Marca", assetId: arte.id, em: new Date().toISOString() });
      done.push("prancha em Arquivos (Marca)");
    }
  }

  if (cid && a.tipo === "criar_arte" && out.artes?.length) {
    const agora = new Date().toISOString();
    for (const arte of out.artes) {
      await saveDoc<Arquivo>("arquivos", { clienteId: cid, nome: `${arte.nome}.png`, tipo: "image/png", pasta: "A usar", assetId: arte.id, em: agora });
    }
    done.push(`${out.artes.length} arte(s) em Arquivos`);
    const post = out.post_id ? await getDoc<Post>("posts", out.post_id) : null;
    if (post && post.clienteId === cid) {
      const midia = post.etapas.midia;
      const novos = out.artes.filter((x) => !midia.itens.some((m) => m.id === x.id)).map((x) => ({ id: x.id, nome: `${x.nome}.png`, tipo: "image/png", ...(x.video ? { video: x.video } : {}) }));
      await patchDoc<Post>("posts", out.post_id!, {
        etapas: { ...post.etapas, midia: { ...midia, itens: [...midia.itens, ...novos], capaId: midia.capaId ?? novos[0]?.id, status: "Em aprovação" } },
      });
      done.push("artes na etapa Mídia do post");
    }
  }

  if (cid && a.tipo === "gerar_briefing") {
    const [b] = await listDocs<Briefing>("briefings", [["clienteId", cid]]);
    const perguntas = out.resultado ?? "";
    if (b) await patchDoc<Briefing>("briefings", b.id, { perguntas });
    else await saveDoc<Briefing>("briefings", { clienteId: cid, perguntas });
    done.push("perguntas no briefing do Onboarding");
  }

  // Concorrentes confirmados: o banco pede o estudo sozinho quando este documento é gravado.
  if (cid && a.tipo === "sugerir_concorrentes") {
    const confirmados = (escolhas.concorrentes ?? []).slice(0, MAX_CONCORRENTES).map(({ nome, instagram, site, cidade }) => JSON.parse(JSON.stringify({ nome, instagram, site, cidade })) as Concorrente);
    if (!confirmados.length) throw new Error("Escolha pelo menos um concorrente.");
    const id = `${cid}-concorrentes`, patch = { confirmados, confirmadosEm: new Date().toISOString() };
    if (await getDoc("analises", id)) await patchDoc("analises", id, patch);
    else await saveDoc("analises", { clienteId: cid, concorrencia: true, ...patch }, id);
    done.push(`${confirmados.length} concorrente(s) confirmado(s); o estudo já foi pedido`);
  }

  if (cid && a.tipo === "gerar_analise") {
    const list = await listDocs<{ versao?: number; materiais?: boolean; concorrencia?: boolean; aprovada?: boolean } & Record<string, unknown>>("analises", [["clienteId", cid]]);
    // O arquivo é um só: a pesquisa entra junto, como estava nesta aprovação.
    const est = list.find((x) => x.concorrencia) as unknown as Concorrencia | undefined;
    const versoes = list.filter((x) => !x.materiais && !x.concorrencia && !x.perfil);
    for (const x of versoes) if (x.aprovada) await patchDoc("analises", x.id, { aprovada: false });
    await saveDoc("analises", { clienteId: cid, documento: out.resultado ?? "", versao: Math.max(0, ...versoes.map((x) => x.versao ?? 0)) + 1, aprovada: true, em: new Date().toISOString(),
      ...(out.materiais ? { materiaisUsados: out.materiais } : {}), ...(out.oferta ? { oferta: out.oferta } : {}),
      ...(out.promessas?.length ? { promessas: out.promessas } : {}), ...(escolhas.promessa ? { promessa: escolhas.promessa } : {}), escritaEm: a.criado_em,
      ...(est?.estudo ? { pesquisa: est.estudo, pesquisaEm: est.estudoEm } : {}) });
    if (await guardarEstrategia(cid, escolhas.promessa, out.oferta)) done.push(escolhas.promessa ? "oferta e promessa no cérebro da marca" : "oferta no cérebro da marca");
    done.push("análise aprovada no Onboarding");
    if (out.materiais) {
      // Preenche só os campos ainda vazios: o que a equipe digitou não é trocado.
      const mat = list.find((x) => x.materiais);
      const patch: Record<string, string> = {};
      for (const [campo, valor] of Object.entries(out.materiais)) if (valor && !String(mat?.[campo] ?? "").trim()) patch[campo] = valor;
      if (Object.keys(patch).length) {
        if (mat) await patchDoc("analises", mat.id, patch);
        else await saveDoc("analises", { clienteId: cid, materiais: true, prints: [], ...patch }, `${cid}-materiais`);
        done.push(`${Object.keys(patch).length} campo(s) da análise preenchidos`);
      }
    }
  }

  if (cid && a.tipo === "buscar_datas" && out.resultado) {
    // Uma data por linha: "AAAA-MM-DD — Nome — ideia de pauta"
    let n = 0;
    for (const linha of out.resultado.split("\n")) {
      const m = linha.match(/(\d{4})-(\d{2})-(\d{2})\s*[—–-]+\s*([^—–]+?)(?:\s*[—–]\s*(.+))?$/);
      if (!m) continue;
      await saveDoc("datas_estrategicas", { clienteId: cid, ano: Number(m[1]), data: `${m[1]}-${m[2]}-${m[3]}`, nome: m[4].replace(/^[*\s-]+/, "").trim(), ideia: (m[5] ?? "").trim() });
      n++;
    }
    done.push(`${n} data(s) estratégica(s)`);
  }

  // Pedido de edição com arquivo: entra na fila do Editor de vídeos, com o material e a direção juntos.
  if (cid && a.tipo === "preparar_pedido" && out.anexos?.length) {
    const imagem = (m: MidiaItem) => ehImagem(m) || /pdf$/i.test(m.tipo || m.nome || "");
    await saveDoc<PedidoVideo>("pedidos_video", { clienteId: cid, formato: out.pedido?.formato ?? "Reels orgânico", enquadramento: out.pedido?.enquadramento ?? "9:16",
      ...(out.pedido?.duracao ? { duracao: out.pedido.duracao } : {}), diretrizes: [], direcionamento: out.resultado ?? "", status: "Na fila", solicitadoPor: "Diretor", em: new Date().toISOString(),
      anexos: { brutos: out.anexos.filter((m) => !imagem(m)), referencia: [], imagens: out.anexos.filter(imagem) } }, `pv-${a.id}`);
    done.push("pedido e arquivos em Editor de vídeos");
  }

  if (!done.length && !auto) {
    await saveDoc("notificacoes", { tipo: "agente", texto: `Aprovado: ${a.titulo}`, em: new Date().toISOString(), lida: false, clienteId: cid ?? undefined, ref: uid() });
    done.push("registro na caixa de entrada");
  }
  return done.join(" · ") || "registrado nas execuções";
}

export const ACOES: Record<string, string> = {
  gerar_briefing: "Gerar perguntas do briefing",
  gerar_analise: "Gerar análise de público e mercado",
  sugerir_concorrentes: "Confirmar concorrentes",
  estudar_concorrentes: "Estudar os concorrentes",
  gerar_calendario: "Gerar calendário do mês",
  buscar_datas: "Buscar datas estratégicas",
  escrever_post: "Escrever post",
  reescrever_com_feedback: "Reescrever com o ajuste do cliente",
  gerar_sistema_visual: "Propor sistema visual",
  escolher_fotos: "Escolher as fotos dos posts",
  criar_arte: "Criar arte (PNG)",
  criar_capa: "Criar capa de Reels",
  criar_logo: "Escolher a logo",
  estruturar_perfil: "Montar o perfil do Instagram",
  criar_kit_visual: "Criar kit visual",
  preparar_pedido: "Preparar pedido de edição",
  editar_reels: "Editar Reels",
  sugerir_otimizacao: "Sugerir otimização de campanha",
  ajustar_verba: "Ajustar verba de anúncio",
  responder_cliente: "Responder cliente",
  relatorio_semanal: "Relatório semanal",
  analisar_resultados: "Analisar resultados",
  revisar_compliance: "Revisar compliance",
  revisar_publicacao: "Publicar nas redes",
  planejar_semana: "Planejar a semana",
  cobrar_atrasos: "Apontar atrasos",
  preparar_cobranca: "Preparar cobrança",
  extrair_memoria: "Extrair regras para o cérebro da marca",
  distribuir: "Distribuir o trabalho",
  registrar_observacao: "Guardar observação sobre a marca",
};

type Playbook = { id: string; nome?: string; passos: { agente_id: string; acao: string }[]; execucoes: number };

/** "Executar agora": o banco cria os pedidos no Mac (um por cliente ativo quando o passo é de cliente e nenhum foi escolhido). */
export async function runPlaybook(pb: Playbook, clienteId: string | null) {
  const { data, error } = await sb.rpc("automacao_executar", { p_automacao: pb.id, p_cliente: clienteId });
  if (error) throw error;
  recarregar("demandas");
  return Number(data ?? 0);
}

/** Gatilhos do CRM: o banco cria os pedidos no Mac para as automações ligadas a este gatilho. */
export async function runPlaybooks(gatilho: "oportunidade_criada" | "oportunidade_ganha", clienteId: string | null, entrada: Record<string, unknown>) {
  const { data, error } = await sb.rpc("automacoes_evento", { p_gatilho: gatilho, p_cliente: clienteId, p_entrada: entrada });
  if (error) throw error;
  return { passos: Number(data ?? 0) };
}
