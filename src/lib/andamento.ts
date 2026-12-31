// Andamento dos pedidos: do envio até a entrega chegar em Aprovações, para quem pediu acompanhar de qualquer tela.
import { useEffect, useMemo, useState } from "react";
import { recarregar, useRows } from "./db";
import { useAuth } from "./auth";
import { useAgentes } from "./hooks";
import { nomeAgente } from "./fila";
import { DIRETOR } from "./diretor";
import { useMacs } from "./especialistas";
import type { Aprovacao, Demanda } from "./types";

type Linha = Pick<Demanda, "id" | "agente_id" | "cliente_id" | "tipo" | "titulo" | "prioridade" | "status" | "tentativas" | "pego_em" | "entregue_em" | "erro" | "aprovacao_id" | "origem_id" | "criado_em" | "atualizado_em">
  & { automatico?: boolean | null; pergunta?: string | null; resumo?: string | null; aviso?: string | null; memorias?: unknown[] | null; amostra?: boolean | null; post?: string | null };
type NaFila = Pick<Demanda, "id" | "agente_id" | "prioridade" | "criado_em" | "status">;

/** andando = gira; parado = esperando algo de fora (Mac, limite, agente pausado); os outros três pedem um clique da pessoa. */
export type Estado = "andando" | "parado" | "pergunta" | "erro" | "pronto";
export interface Andamento {
  id: string; titulo: string; clienteId: string | null; estado: Estado; texto: string; criadoEm: string; automatico: boolean;
  /** 0 enviado, 1 em produção, 2 chegou. */
  passo: 0 | 1 | 2;
  fim: string;
  link?: { to: string; label: string };
  /** Pedido que volta para a fila em "Tentar de novo". */
  refazer?: string;
}

/** Entregas que vão direto para a tela do cliente, sem Aprovações. */
const DIRETO = ["estudar_concorrentes", "estruturar_perfil", "escolher_fotos"];
const HORA = 3600_000, DIA = 24 * HORA;
const COLUNAS = "id,agente_id,cliente_id,tipo,titulo,prioridade,status,tentativas,pego_em,entregue_em,erro,aprovacao_id,origem_id,criado_em,atualizado_em,"
  + "automatico:entrada->automatico,pergunta:resultado->>pergunta,resumo:resultado->>resumo,aviso:resultado->>aviso,memorias:resultado->memorias,amostra:resultado->amostra,post:entrada->>post_id";
const PESO = { alta: 0, normal: 1, baixa: 2 } as const;
const idade = (iso: string | null | undefined, agora: number) => (iso ? agora - new Date(iso).getTime() : Infinity);

type Contexto = { agora: number; ligado: boolean; prontos: Set<string>; pausados: Set<string>; fila: NaFila[]; nome: (id: string) => string; decididas: Set<string> };
type Situacao = Pick<Andamento, "estado" | "texto" | "passo" | "link" | "refazer">;

const PEDIDOS = { to: "/agentes/especialistas", label: "Ver pedido" };
const aprovacoes = (d: Linha) => ({ to: `/aprovacoes${d.cliente_id ? `?cliente=${d.cliente_id}` : ""}`, label: "Abrir em Aprovações" });

/** Situação de um pedido sozinho, sem olhar as partes. */
function situacao(d: Linha, c: Contexto): Situacao {
  const diretor = d.agente_id === DIRETOR, quem = c.nome(d.agente_id);
  if (d.status === "erro") return { estado: "erro", passo: 1, texto: d.erro ?? "Deu erro.", refazer: d.id, link: PEDIDOS };
  if (d.status === "aguardando_resposta") return { estado: "pergunta", passo: 1, texto: `O Diretor pergunta: ${d.pergunta ?? "falta uma informação."}`, link: { ...PEDIDOS, label: "Responder" } };
  if (d.status === "entregue") {
    if (diretor) return { estado: "pronto", passo: 2, texto: [d.resumo, d.aviso].filter(Boolean).join(" ") || "O Diretor respondeu.", link: d.memorias?.length ? aprovacoes(d) : PEDIDOS };
    if (d.aprovacao_id) return { estado: "pronto", passo: 2, texto: "Chegou em Aprovações.", link: aprovacoes(d) };
    if (d.tipo === "editar_reels" && d.amostra && d.cliente_id) return { estado: "pronto", passo: 2, texto: "A amostra do vídeo está pronta, no material do post.", link: { to: `/clientes/${d.cliente_id}/conteudo?post=${d.post}`, label: "Abrir o post" } };
    if (d.tipo === "editar_reels") return { estado: "pronto", passo: 2, texto: "O vídeo editado chegou em Aprovações.", link: aprovacoes(d) };
    if (d.tipo === "escolher_fotos" && d.cliente_id) return { estado: "pronto", passo: 2, texto: d.resumo ?? "Fotos escolhidas.", link: { to: `/clientes/${d.cliente_id}/conteudo?ver=material`, label: "Ver os posts" } };
    return { estado: "pronto", passo: 2, texto: "Pronto.", link: d.tipo === "estruturar_perfil" && d.cliente_id ? { to: `/clientes/${d.cliente_id}#perfil`, label: "Ver o perfil" } : d.tipo === "estudar_concorrentes" && d.cliente_id ? { to: `/clientes/${d.cliente_id}#analise`, label: "Ver o estudo" } : PEDIDOS };
  }
  if (d.status === "aguardando_cota") return { estado: "parado", passo: 1, texto: "A assinatura do Claude chegou ao limite. O pedido está guardado e volta sozinho em até 1 hora, com o Mac ligado." };
  if (!c.ligado) return { estado: "parado", passo: d.status === "em_producao" ? 1 : 0, texto: d.status === "em_producao" ? "Parou no meio: o Mac do Pedro está desligado. Recomeça quando ele ligar." : "Pedido guardado. Começa quando o Mac do Pedro ligar." };
  if (d.status === "em_producao") return { estado: "andando", passo: 1, texto: diretor ? "O Diretor está lendo o pedido." : `${quem} está trabalhando.` };
  if (c.pausados.has(d.agente_id)) return { estado: "parado", passo: 0, texto: `${quem} está em pausa. O pedido começa quando for religado na Central de agentes.` };
  if (!c.prontos.has(d.agente_id)) return { estado: "parado", passo: 0, texto: `${quem} ainda não está instalado no Mac. O pedido fica guardado.` };
  if (d.erro && d.tentativas > 0) return { estado: "andando", passo: 0, texto: `Não deu certo na tentativa ${d.tentativas}. Vai tentar de novo sozinho.` };
  // O Diretor lê os pedidos dele antes dos outros, e o Editor de vídeo trabalha à parte: cada um só espera a própria fila.
  const vez = (a: string) => (a === DIRETOR || a === "editor_video" ? a : "");
  const antes = c.fila.filter((x) => x.id !== d.id && x.status === "na_fila" && vez(x.agente_id) === vez(d.agente_id) && !c.pausados.has(x.agente_id) && c.prontos.has(x.agente_id)
    && (PESO[x.prioridade] - PESO[d.prioridade] || x.criado_em.localeCompare(d.criado_em)) < 0).length;
  return { estado: "andando", passo: 0, texto: antes ? `Na fila, com ${antes} ${antes === 1 ? "pedido" : "pedidos"} na frente.` : c.fila.some((x) => x.status === "em_producao" && vez(x.agente_id) === vez(d.agente_id)) ? "Na fila. É o próximo, assim que o trabalho atual terminar." : "Na fila. Começa em até 5 minutos." };
}

/** Pedido ao Diretor já repassado: vale o conjunto das partes. */
function conjunto(d: Linha, partes: Linha[], c: Contexto): Situacao {
  const s = partes.map((p) => ({ p, s: situacao(p, c) }));
  const prontas = s.filter((x) => x.s.estado === "pronto").length, n = s.length;
  const conta = n > 1 ? `${prontas} de ${n} partes prontas. ` : "";
  const erro = s.find((x) => x.s.estado === "erro");
  if (erro) return { ...erro.s, texto: `${conta}${c.nome(erro.p.agente_id)}: ${erro.s.texto}` };
  if (prontas === n) {
    const p = partes.find((x) => x.aprovacao_id && !c.decididas.has(x.aprovacao_id));
    if (n === 1) return s[0].s;
    // Partes de clientes diferentes: abre Aprovações sem filtro.
    return { estado: "pronto", passo: 2, texto: `As ${n} partes chegaram.`, link: p ? aprovacoes({ ...d, cliente_id: partes.every((x) => x.cliente_id === p.cliente_id) ? p.cliente_id : null }) : PEDIDOS };
  }
  const abertas = s.filter((x) => x.s.estado !== "pronto");
  const x = abertas.find((a) => a.s.estado === "andando" && a.s.passo === 1) ?? abertas.find((a) => a.s.estado === "andando") ?? abertas[0];
  return { ...x.s, passo: 1, texto: `${conta}${x.s.passo === 0 && x.s.estado === "andando" ? `Repassado: ${c.nome(x.p.agente_id)}. ` : ""}${x.s.texto}`, link: prontas ? { to: "/aprovacoes", label: "Ver as prontas" } : undefined };
}

export function montarAndamento(linhas: Linha[], c: Contexto): Andamento[] {
  const ids = new Set(linhas.map((d) => d.id));
  const saida: Andamento[] = [];
  for (const d of linhas) {
    if (d.status === "cancelada" || (d.origem_id && ids.has(d.origem_id))) continue;
    const todas = linhas.filter((x) => x.origem_id === d.id), partes = todas.filter((x) => x.status !== "cancelada");
    if (todas.length && !partes.length) continue; // todas as partes foram canceladas
    const s = d.status === "entregue" && partes.length ? conjunto(d, partes, c) : situacao(d, c);
    const grupo = partes.length ? partes : [d];
    const ultima = Math.min(...grupo.map((x) => idade(x.entregue_em ?? x.atualizado_em, c.agora)));
    // O que ficou pronto sai da lista quando tudo foi decidido, ou depois de um dia. Erro antigo também não fica para sempre.
    if (s.estado === "pronto" && (ultima > DIA || (grupo.some((x) => x.aprovacao_id) && grupo.every((x) => !x.aprovacao_id || c.decididas.has(x.aprovacao_id))))) continue;
    if (s.estado === "erro" && ultima > 3 * DIA) continue;
    saida.push({ ...s, id: d.id, titulo: d.titulo, clienteId: d.cliente_id, criadoEm: d.criado_em, automatico: !!d.automatico,
      fim: !grupo.some((x) => x.aprovacao_id || x.tipo === "editar_reels") && (s.passo === 2 || grupo.every((x) => DIRETO.includes(x.tipo))) ? "Pronto" : "Em Aprovações" });
  }
  const ordem: Record<Estado, number> = { pergunta: 0, erro: 1, pronto: 2, andando: 3, parado: 3 };
  return saida.sort((a, b) => ordem[a.estado] - ordem[b.estado] || b.criadoEm.localeCompare(a.criadoEm));
}

/** Os pedidos de quem está usando a plataforma. Vêm do banco: continuam ali ao trocar de tela, recarregar ou voltar depois. */
export function useAndamento() {
  const { me } = useAuth();
  const { online, prontos, loading: l1 } = useMacs();
  const { rows: agentes } = useAgentes();
  const [agora, setAgora] = useState(Date.now());
  const [desde] = useState(() => new Date(Date.now() - 14 * DIA).toISOString());
  const [vez, setVez] = useState(0);
  const { rows, loading: l2, error } = useRows<Linha>("demandas", (q) => q.select(COLUNAS).eq("criado_por", me?.id ?? "").gte("criado_em", desde).order("criado_em", { ascending: false }).limit(100), [me?.id, vez]);
  const { rows: fila } = useRows<NaFila>("demandas", (q) => q.select("id,agente_id,prioridade,criado_em,status").in("status", ["na_fila", "em_producao"]).limit(200), [vez]);
  const entregas = rows.flatMap((d) => (d.aprovacao_id && idade(d.entregue_em, agora) < DIA * 14 ? [d.aprovacao_id] : [])).sort().join(",");
  const { rows: aprov } = useRows<Pick<Aprovacao, "id" | "status">>("aprovacoes", (q) => q.select("id,status").in("id", entregas ? entregas.split(",") : []), [entregas, vez]);

  const itens = useMemo(() => montarAndamento(rows, {
    agora, prontos, fila, ligado: online.length > 0, pausados: new Set(agentes.filter((a) => !a.ativo).map((a) => a.id)),
    nome: (id) => agentes.find((a) => a.id === id)?.nome ?? nomeAgente(id), 
    // Entrega que acabou de chegar pode ainda não ter vindo na consulta: conta como pendente nos primeiros minutos.
    decididas: new Set(rows.filter((d) => d.aprovacao_id && !aprov.some((a) => a.id === d.aprovacao_id && a.status === "pendente") && (idade(d.entregue_em, agora) > 120_000 || aprov.some((a) => a.id === d.aprovacao_id))).map((d) => d.aprovacao_id!)),
  }), [rows, fila, aprov, agentes, online.length, [...prontos].join(), agora]); // eslint-disable-line react-hooks/exhaustive-deps

  // O aviso do banco pode se perder (aba dormindo, internet caindo): confere de novo ao voltar e, com algo em aberto, a cada minuto.
  const aberto = itens.some((x) => x.estado === "andando" || x.estado === "parado");
  useEffect(() => {
    const conferir = () => { if (document.hidden) return; setAgora(Date.now()); setVez((v) => v + 1); recarregar("especialistas_batimento"); };
    const t = aberto ? setInterval(conferir, 60_000) : undefined;
    document.addEventListener("visibilitychange", conferir);
    return () => { clearInterval(t); document.removeEventListener("visibilitychange", conferir); };
  }, [aberto]);
  return { itens, agora, carregando: l1 || l2, falhou: !!error };
}
