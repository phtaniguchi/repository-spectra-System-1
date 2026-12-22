// Pedidos ao Diretor: a equipe escreve em texto livre e ele, no Mac, decide quem faz.
// Botões com um só responsável possível (gerar calendário, ajuste de etapa…) usam pedirAoEspecialista: o repasse é por regra.
import { useRows } from "./db";
import { sb } from "./supabase";
import { mudarDemanda, pedirAoEspecialista } from "./especialistas";
import { anexosDe } from "./anexos";
import type { Demanda, MidiaItem } from "./types";

export const DIRETOR = "diretor";
type Resposta = { pergunta: string; resposta: string };
export const saidaDoDiretor = (d: Demanda) => (d.resultado ?? {}) as { resumo?: string; pergunta?: string; aviso?: string; memorias?: { categoria: string; texto: string }[] };
export const respostasDe = (d: Demanda) => (Array.isArray(d.entrada?.respostas) ? d.entrada.respostas : []) as Resposta[];

const tituloDe = (texto: string) => { const l = texto.trim().split("\n")[0]; return l.length > 90 ? `${l.slice(0, 88).trimEnd()}…` : l; };

export const pedirAoDiretor = (p: { texto: string; clienteId: string | null; postId?: string; anexos?: MidiaItem[]; prioridade?: Demanda["prioridade"]; entrada?: Record<string, unknown> }) =>
  pedirAoEspecialista({ agente_id: DIRETOR, tipo: "distribuir", cliente_id: p.clienteId, titulo: tituloDe(p.texto), instrucoes: p.texto.trim(), prioridade: p.prioridade ?? "normal",
    entrada: { ...p.entrada, ...(p.postId ? { post_id: p.postId } : {}), ...(p.anexos?.length ? { anexos: p.anexos } : {}) } });

export const avisoDeEnvio = (ligado: boolean) =>
  ligado ? "O Diretor recebeu. Ele repassa em até 5 minutos." : "Pedido guardado. O Diretor repassa quando o Mac do Pedro ligar.";

/** Responde à pergunta do Diretor: o mesmo pedido volta para a fila dele com a resposta. */
export async function responderAoDiretor(d: Demanda, resposta: string, novos: MidiaItem[] = []) {
  const anexos = [...anexosDe(d.entrada), ...novos];
  const respostas = [...respostasDe(d), { pergunta: saidaDoDiretor(d).pergunta ?? "", resposta: resposta.trim() }];
  const { data, error } = await sb.from("demandas").update({ entrada: { ...d.entrada, respostas, ...(anexos.length ? { anexos } : {}) }, status: "na_fila", atualizado_em: new Date().toISOString() })
    .eq("id", d.id).eq("status", "aguardando_resposta").select("id");
  if (error) throw error;
  if (!data?.length) throw new Error("este pedido já foi respondido");
}

/** Parte que ainda dá para tirar do agente. */
export const cancelavel = (d: Demanda) => ["na_fila", "aguardando_cota", "erro"].includes(d.status);

/** O Diretor mandou para o agente errado: tira o que ainda não começou e devolve a ele com a correção (ele aprende com isso). */
export async function corrigirDiretor(parte: Demanda, nomeAgente: string, correcao: string) {
  if (cancelavel(parte)) await mudarDemanda(parte.id, "cancelada");
  await pedirAoDiretor({ texto: parte.instrucoes, clienteId: parte.cliente_id, postId: typeof parte.entrada?.post_id === "string" ? parte.entrada.post_id : undefined, prioridade: parte.prioridade, anexos: anexosDe(parte.entrada),
    entrada: { correcao: { agente_errado: nomeAgente, tarefa: parte.titulo, o_que_a_pessoa_disse: correcao.trim() } } });
}

/** Perguntas do Diretor esperando resposta (contador do menu). */
export const usePerguntasDoDiretor = () =>
  useRows<Pick<Demanda, "id">>("demandas", (q) => q.select("id").eq("status", "aguardando_resposta").limit(50)).rows.length;
