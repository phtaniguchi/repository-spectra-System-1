import { sb, SUPA_KEY, SUPA_URL, uid } from "./supabase";
import { getDoc, listDocs, patchDoc, saveDoc } from "./db";
import { emptyPost, type Aprovacao, type Arquivo, type Briefing, type KitVisual, type Post } from "./types";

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
  posts?: { titulo: string; data?: string; hora?: string; canal?: string; formato?: string; tema?: string; roteiro?: string; direcao?: string; legenda?: string }[];
  memorias?: { categoria: string; texto: string }[];
  /** Artes do Designer do Mac: PNG no Storage (id) + o HTML que gerou cada uma. */
  artes?: { id: string; nome: string; formato: string; html?: string }[];
  /** Post de onde veio o pedido de arte. */
  post_id?: string;
  /** Kit visual proposto pelo Designer do Mac (só campos conhecidos, já conferidos no Mac). */
  kit?: Partial<KitVisual>;
  /** Arquivo da marca que o Designer identificou como logo. */
  logo_id?: string;
  /** Campos da análise (Onboarding) que o Estrategista preencheu ao escrever o documento. */
  materiais?: Partial<Record<"instagram" | "perfil" | "campanhas" | "resultados" | "complementos", string>>;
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

/** Aplica o resultado aprovado no lugar certo da plataforma. */
export async function applyApproval(a: Aprovacao, auto = false): Promise<string> {
  const out = a.conteudo as AgentOutput;
  const cid = a.cliente_id;
  const done: string[] = [];

  if (cid && out.memorias?.length) {
    await sb.from("marca_memoria").insert(out.memorias.map((m) => ({ cliente_id: cid, categoria: m.categoria, texto: m.texto, fonte: "agente" })));
    done.push(`${out.memorias.length} regra(s) no cérebro da marca`);
  }

  // Pedido feito de dentro de um post: atualiza esse post em vez de criar outro.
  const alvo = out.post_id && out.posts?.length === 1 && a.tipo !== "gerar_calendario" ? await getDoc<Post>("posts", out.post_id) : null;
  if (cid && alvo && out.posts) {
    const p = out.posts[0];
    const et = alvo.etapas;
    await patchDoc<Post>("posts", out.post_id!, { etapas: {
      ...et,
      roteiro: p.roteiro ? { ...et.roteiro, texto: p.roteiro, status: "Em aprovação" } : et.roteiro,
      direcao: p.direcao ? { ...et.direcao, texto: p.direcao, status: "Em aprovação" } : et.direcao,
      legenda: p.legenda ? { ...et.legenda, texto: p.legenda, status: "Em aprovação" } : et.legenda,
    } });
    done.push("post atualizado");
  } else if (cid && out.posts?.length && ["gerar_calendario", "escrever_post", "reescrever_com_feedback"].includes(a.tipo)) {
    for (const p of out.posts) {
      const base = emptyPost(cid, p.data);
      const post: Post = {
        ...base, titulo: p.titulo || p.tema || "Conteúdo", hora: p.hora || base.hora,
        canal: p.canal === "Stories" ? "Stories" : "Feed",
        formato: (["Estático", "Carrossel", "Reels"].includes(p.formato ?? "") ? p.formato : "Estático") as Post["formato"],
        geradoPorAgente: a.agente_id, status: "Em aprovação",
        etapas: {
          tema: { texto: p.tema ?? p.titulo ?? "", refs: ["", "", ""], status: "Aprovado" },
          roteiro: { texto: p.roteiro ?? "", status: "Em aprovação" },
          direcao: { texto: p.direcao ?? "", edicao: "", status: "Em aprovação" },
          midia: { itens: [], status: "Rascunho" },
          legenda: { texto: p.legenda ?? "", status: "Em aprovação" },
        },
      };
      await saveDoc("posts", post);
    }
    done.push(`${out.posts.length} post(s) no calendário`);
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
      const novos = out.artes.filter((x) => !midia.itens.some((m) => m.id === x.id)).map((x) => ({ id: x.id, nome: `${x.nome}.png`, tipo: "image/png" }));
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
    done.push("perguntas no Briefing");
  }

  if (cid && a.tipo === "gerar_analise") {
    const list = await listDocs<{ versao?: number; materiais?: boolean } & Record<string, unknown>>("analises", [["clienteId", cid]]);
    const versoes = list.filter((x) => !x.materiais);
    await saveDoc("analises", { clienteId: cid, documento: out.resultado ?? "", versao: Math.max(0, ...versoes.map((x) => x.versao ?? 0)) + 1, aprovada: true, em: new Date().toISOString(),
      ...(out.materiais ? { materiaisUsados: out.materiais } : {}) });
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

  if (cid && ["responder_cliente", "relatorio_semanal", "redigir_proposta", "followup"].includes(a.tipo)) {
    await saveDoc("mensagens", { clienteId: cid, texto: `[${a.titulo}] ${out.resultado ?? ""}`, por: "agente:" + a.agente_id, porNome: a.agente_id, em: new Date().toISOString() });
    done.push("registro em Mensagens internas");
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
  gerar_calendario: "Gerar calendário do mês",
  buscar_datas: "Buscar datas estratégicas",
  escrever_post: "Escrever post",
  reescrever_com_feedback: "Reescrever com o ajuste do cliente",
  gerar_sistema_visual: "Propor sistema visual",
  criar_arte: "Criar arte (PNG)",
  criar_kit_visual: "Criar kit visual",
  preparar_pedido: "Preparar pedido de edição",
  sugerir_otimizacao: "Sugerir otimização de campanha",
  ajustar_verba: "Ajustar verba de anúncio",
  qualificar_lead: "Qualificar lead",
  redigir_proposta: "Redigir proposta",
  followup: "Fazer follow-up",
  responder_cliente: "Responder cliente",
  relatorio_semanal: "Relatório semanal",
  analisar_resultados: "Analisar resultados",
  revisar_compliance: "Revisar compliance",
  planejar_semana: "Planejar a semana",
  cobrar_atrasos: "Apontar atrasos",
  preparar_cobranca: "Preparar cobrança",
  extrair_memoria: "Extrair regras para o cérebro da marca",
};

type Playbook = { id: string; nome?: string; passos: { agente_id: string; acao: string }[]; execucoes: number };

/** Roda um playbook: cada passo recebe o resultado do anterior. */
export async function runPlaybook(pb: Playbook, clienteId: string | null, entrada: Record<string, unknown>, gatilho = "manual") {
  let anterior: unknown = null;
  let n = 0;
  for (const passo of pb.passos) {
    const r = await runAgent(passo.agente_id, passo.acao, clienteId, { ...entrada, resultado_do_passo_anterior: anterior }, `playbook:${gatilho}`);
    anterior = r.saida;
    if (!r.aprovacao_id) await applyApproval({ id: r.execucao_id, execucao_id: r.execucao_id, agente_id: passo.agente_id, cliente_id: clienteId, tipo: passo.acao, titulo: r.saida.titulo ?? passo.acao,
      resumo: r.saida.resumo ?? null, conteudo: r.saida as Record<string, unknown>, status: "aprovado", prioridade: "normal", feedback: null, decidido_por: null, decidido_em: null, criado_em: new Date().toISOString(), checagens: null }, true);
    n++;
  }
  await sb.from("automacoes").update({ ultima_execucao: new Date().toISOString(), execucoes: (pb.execucoes ?? 0) + 1 }).eq("id", pb.id);
  return n;
}

/** Roda os playbooks ativos ligados a um gatilho de evento. */
export async function runPlaybooks(gatilho: string, clienteId: string | null, entrada: Record<string, unknown>) {
  const { data } = await sb.from("automacoes").select("*").eq("ativo", true);
  const ativos = ((data ?? []) as (Playbook & { gatilho: { tipo: string } })[]).filter((a) => a.gatilho?.tipo === gatilho);
  let passos = 0;
  for (const pb of ativos) passos += await runPlaybook(pb, clienteId, entrada, gatilho);
  return { playbooks: ativos.length, passos };
}
