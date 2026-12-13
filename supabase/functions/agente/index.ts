// Executa um agente da Spectra: lê o cérebro da marca, chama o modelo, registra a execução com custo
// e, conforme a autonomia da ação, manda para a fila de aprovação ou conclui sozinho.
import { createClient } from "jsr:@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (o: unknown, status = 200) =>
  new Response(JSON.stringify(o), { status, headers: { ...cors, "Content-Type": "application/json" } });

// Preço por milhão de tokens (US$). Configurável por segredo; os valores padrão são estimativas.
const PRECO_IN = Number(Deno.env.get("IA_PRECO_ENTRADA") ?? 3);
const PRECO_OUT = Number(Deno.env.get("IA_PRECO_SAIDA") ?? 15);

type Ai = { text: string; tin: number; tout: number };

async function callModel(system: string, user: string, model: string, maxTokens = 8000): Promise<Ai> {
  const anthropic = Deno.env.get("ANTHROPIC_API_KEY");
  const openai = Deno.env.get("OPENAI_API_KEY");
  if (anthropic) {
    const r = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: { "x-api-key": anthropic, "anthropic-version": "2023-06-01", "content-type": "application/json" },
      body: JSON.stringify({ model: Deno.env.get("IA_MODELO") || model, max_tokens: maxTokens, system, messages: [{ role: "user", content: user }] }),
    });
    const d = await r.json();
    if (!r.ok) throw new Error(d?.error?.message || `ia_falhou_${r.status}`);
    const text = (d.content || []).filter((b: { type: string }) => b.type === "text").map((b: { text: string }) => b.text).join("");
    return { text, tin: d.usage?.input_tokens ?? 0, tout: d.usage?.output_tokens ?? 0 };
  }
  if (openai) {
    const r = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: { Authorization: "Bearer " + openai, "content-type": "application/json" },
      body: JSON.stringify({ model: Deno.env.get("IA_MODELO_OPENAI") || "gpt-4o", max_tokens: maxTokens, messages: [{ role: "system", content: system }, { role: "user", content: user }] }),
    });
    const d = await r.json();
    if (!r.ok) throw new Error(d?.error?.message || `ia_falhou_${r.status}`);
    return { text: d.choices?.[0]?.message?.content ?? "", tin: d.usage?.prompt_tokens ?? 0, tout: d.usage?.completion_tokens ?? 0 };
  }
  throw new Error("sem_chave");
}

function parseJson(text: string): Record<string, unknown> {
  const tries = [text.trim(), text.match(/```(?:json)?\s*([\s\S]*?)```/)?.[1]?.trim(), (() => {
    const a = text.indexOf("{"), b = text.lastIndexOf("}");
    return a >= 0 && b > a ? text.slice(a, b + 1) : undefined;
  })()];
  for (const t of tries) { if (!t) continue; try { return JSON.parse(t); } catch { /* tenta o próximo */ } }
  return { titulo: "Resultado do agente", resumo: "", resultado: text };
}

const FORMATO = `Responda SOMENTE com um JSON válido, sem texto fora dele, no formato:
{"titulo": "frase curta", "resumo": "1 a 2 frases do que foi feito", "resultado": "conteúdo completo em markdown",
 "posts": [opcional, só quando a tarefa pede posts: {"titulo","data":"AAAA-MM-DD","hora":"HH:MM","canal":"Feed|Stories","formato":"Estático|Carrossel|Reels","tema","roteiro","direcao","legenda"}],
 "memorias": [opcional: regras novas aprendidas sobre a marca, {"categoria":"posicionamento|publico|tom|oferta|regra|compliance|aprendizado|recusa","texto"}]}`;

const CLIENT_FACING = new Set(["escrever_post", "reescrever_com_feedback", "gerar_calendario", "responder_cliente", "relatorio_semanal", "redigir_proposta", "followup"]);

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "metodo" }, 405);
  const t0 = Date.now();
  const auth = req.headers.get("Authorization") ?? "";
  const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, { global: { headers: { Authorization: auth } } });
  const { data: ok } = await sb.rpc("is_team");
  if (!ok) return json({ error: "sem_permissao" }, 403);

  const body = await req.json().catch(() => ({}));
  const agenteId = String(body.agente_id ?? "");
  const acao = String(body.acao ?? "");
  const clienteId: string | null = body.cliente_id ? String(body.cliente_id) : null;
  const entrada = (body.entrada ?? {}) as Record<string, unknown>;
  const gatilho = String(body.gatilho ?? "manual");
  if (!agenteId || !acao) return json({ error: "pedido_invalido" }, 400);

  const { data: ag } = await sb.from("agentes").select("*").eq("id", agenteId).maybeSingle();
  if (!ag) return json({ error: "agente_nao_encontrado" }, 404);
  if (!ag.ativo) return json({ error: "agente_pausado" }, 409);

  // Limite de gasto do mês
  const inicioMes = new Date(); inicioMes.setUTCDate(1); inicioMes.setUTCHours(3, 0, 0, 0);
  const { data: gastos } = await sb.from("agente_execucoes").select("custo_usd").eq("agente_id", agenteId).gte("criado_em", inicioMes.toISOString());
  const gasto = (gastos ?? []).reduce((s: number, r: { custo_usd: number }) => s + Number(r.custo_usd), 0);
  if (gasto >= Number(ag.limite_custo_mensal)) return json({ error: "limite_custo", detalhe: `Limite de US$ ${ag.limite_custo_mensal} do mês atingido.` }, 402);

  const { data: exec, error: e1 } = await sb.from("agente_execucoes").insert({ agente_id: agenteId, cliente_id: clienteId, acao, gatilho, entrada, status: "executando" }).select().single();
  if (e1) return json({ error: "falha_registro", detalhe: e1.message }, 500);

  try {
    // Contexto do cliente: cadastro, cérebro da marca e briefing
    let contexto = "";
    if (clienteId) {
      const [{ data: cli }, { data: mem }, { data: br }] = await Promise.all([
        sb.from("clientes").select("data").eq("id", clienteId).maybeSingle(),
        sb.from("marca_memoria").select("categoria,texto").eq("cliente_id", clienteId).eq("ativo", true).limit(200),
        sb.from("briefings").select("data").eq("cliente_id", clienteId).limit(1),
      ]);
      const c = (cli?.data ?? {}) as Record<string, unknown>;
      contexto += `CLIENTE: ${c.nome ?? ""} — ${c.segmento ?? ""} (${c.handle ?? ""}). Serviços: ${(c.servicos as string[] | undefined)?.join(", ") ?? ""}.\n`;
      if (mem?.length) contexto += `\nCÉREBRO DA MARCA (siga sempre):\n${mem.map((m: { categoria: string; texto: string }) => `- [${m.categoria}] ${m.texto}`).join("\n")}\n`;
      const b = (br?.[0]?.data ?? {}) as Record<string, string>;
      if (b.respostas) contexto += `\nBRIEFING (resumo das respostas):\n${String(b.respostas).slice(0, 12000)}\n`;
    }
    const system = `${ag.prompt_sistema}\n\nData de hoje: ${new Date().toISOString().slice(0, 10)} (fuso de Brasília).\n${FORMATO}`;
    const user = `AÇÃO: ${acao}\n${contexto}\nPEDIDO:\n${JSON.stringify(entrada, null, 2)}`;
    const r1 = await callModel(system, user, ag.modelo);
    let tin = r1.tin, tout = r1.tout;
    const saida = parseJson(r1.text);

    // Revisão de compliance antes de chegar ao cliente
    let checagens: unknown = null;
    if (CLIENT_FACING.has(acao)) {
      const { data: qa } = await sb.from("agentes").select("*").eq("id", "qa").maybeSingle();
      if (qa?.ativo) {
        const r2 = await callModel(`${qa.prompt_sistema}\nResponda SOMENTE JSON: {"checagens":[{"regra":"...","ok":true,"nota":"..."}]}`,
          `${contexto}\nCONTEÚDO A REVISAR:\n${JSON.stringify(saida).slice(0, 30000)}`, qa.modelo, 2000);
        tin += r2.tin; tout += r2.tout;
        checagens = (parseJson(r2.text) as { checagens?: unknown }).checagens ?? null;
      }
    }

    const custo = (tin * PRECO_IN + tout * PRECO_OUT) / 1_000_000;
    const autonomia = (ag.autonomia?.[acao] as string) ?? "aprovar";
    const precisaFila = autonomia === "aprovar" || autonomia === "sugere";
    await sb.from("agente_execucoes").update({
      saida, status: precisaFila ? "aguardando_aprovacao" : "concluida", custo_usd: custo, tokens_entrada: tin, tokens_saida: tout, duracao_ms: Date.now() - t0,
    }).eq("id", exec.id);

    let aprovacaoId: string | null = null;
    if (precisaFila) {
      const algumFalhou = Array.isArray(checagens) && (checagens as { ok: boolean }[]).some((c) => !c.ok);
      const { data: ap } = await sb.from("aprovacoes").insert({
        execucao_id: exec.id, agente_id: agenteId, cliente_id: clienteId, tipo: acao,
        titulo: String(saida.titulo ?? acao), resumo: String(saida.resumo ?? ""), conteudo: saida, checagens,
        prioridade: algumFalhou ? "alta" : "normal",
      }).select("id").single();
      aprovacaoId = ap?.id ?? null;
    } else if (autonomia === "avisa") {
      await sb.from("notificacoes").insert({ id: crypto.randomUUID().replace(/-/g, ""), data: { clienteId, tipo: "agente", agente: ag.nome, texto: `${ag.nome}: ${saida.titulo ?? acao}`, em: new Date().toISOString(), lida: false } });
    }
    return json({ execucao_id: exec.id, aprovacao_id: aprovacaoId, autonomia, saida, custo_usd: custo, checagens });
  } catch (e) {
    const msg = String((e as Error).message ?? e);
    await sb.from("agente_execucoes").update({ status: "erro", erro: msg, duracao_ms: Date.now() - t0 }).eq("id", exec.id);
    return json({ error: msg === "sem_chave" ? "sem_chave" : "ia_falhou", detalhe: msg }, msg === "sem_chave" ? 400 : 502);
  }
});
