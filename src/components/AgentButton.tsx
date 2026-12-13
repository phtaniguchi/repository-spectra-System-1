import { useState, type ReactNode } from "react";
import { Bot, Loader2, Send } from "lucide-react";
import { ACOES, applyApproval, runAgent } from "@/lib/agents";
import { pedirAoEspecialista, rodaNoMac, useMacs } from "@/lib/especialistas";
import type { Aprovacao } from "@/lib/types";
import { errMsg, useToast } from "./ui";

/** Botão que pede um trabalho a um agente. Se o especialista existe no Mac, o pedido vai para o Mac (assinatura, sem
 *  crédito pago) e a entrega chega na fila de aprovação. Senão, roda pela IA conectada, conforme a autonomia. */
export default function AgentButton({ agente, acao, clienteId, entrada, children, className = "btn primary", disabled, onDone, title }: {
  agente: string; acao: string; clienteId: string | null; entrada: () => Record<string, unknown>; children: ReactNode;
  className?: string; disabled?: boolean; onDone?: () => void; title?: string;
}) {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const { online } = useMacs();
  const noMac = rodaNoMac(agente, acao);
  return (
    <button className={className} disabled={disabled || busy} title={title} onClick={async () => {
      setBusy(true);
      try {
        if (noMac) {
          const e = entrada();
          const pedido = [e.pedido, e.instrucao, e.tarefa, e.alteracoes].find((x) => typeof x === "string" && x.trim()) as string | undefined;
          await pedirAoEspecialista({ agente_id: agente, cliente_id: clienteId, tipo: acao, prioridade: "normal", titulo: ACOES[acao] ?? acao, instrucoes: pedido ?? ACOES[acao] ?? acao, entrada: e });
          toast(online.length ? "Pedido enviado ao especialista do Mac. A entrega chega na fila de aprovação em alguns minutos." : "Pedido na fila. O especialista começa quando o Mac do Pedro ligar.");
          onDone?.();
          return;
        }
        const r = await runAgent(agente, acao, clienteId, entrada());
        if (r.aprovacao_id) toast(`${r.saida.titulo ?? "Pronto"} — na fila de aprovação.`);
        else {
          // Autonomia "faz sozinho" ou "faz e avisa": aplica o resultado na hora
          const feito = await applyApproval({ id: r.execucao_id, execucao_id: r.execucao_id, agente_id: agente, cliente_id: clienteId, tipo: acao,
            titulo: r.saida.titulo ?? acao, resumo: r.saida.resumo ?? null, conteudo: r.saida as Record<string, unknown>, status: "aprovado",
            prioridade: "normal", feedback: null, decidido_por: null, decidido_em: null, criado_em: new Date().toISOString(), checagens: null } satisfies Aprovacao, true);
          toast(`${r.saida.titulo ?? "Pronto"} · ${feito}`);
        }
        onDone?.();
      } catch (e) { toast(errMsg(e)); } finally { setBusy(false); }
    }}>
      {busy ? <Loader2 size={16} className="spin" /> : noMac ? <Send size={16} /> : <Bot size={16} />}{busy ? (noMac ? "Enviando…" : "Agente trabalhando…") : children}
    </button>
  );
}
