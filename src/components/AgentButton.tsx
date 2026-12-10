import { useState, type ReactNode } from "react";
import { Bot, Loader2 } from "lucide-react";
import { applyApproval, runAgent } from "@/lib/agents";
import type { Aprovacao } from "@/lib/types";
import { errMsg, useToast } from "./ui";

/** Botão que pede um trabalho a um agente. O resultado vai para a fila ou é concluído conforme a autonomia. */
export default function AgentButton({ agente, acao, clienteId, entrada, children, className = "btn primary", disabled, onDone, title }: {
  agente: string; acao: string; clienteId: string | null; entrada: () => Record<string, unknown>; children: ReactNode;
  className?: string; disabled?: boolean; onDone?: () => void; title?: string;
}) {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  return (
    <button className={className} disabled={disabled || busy} title={title} onClick={async () => {
      setBusy(true);
      try {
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
      {busy ? <Loader2 size={16} className="spin" /> : <Bot size={16} />}{busy ? "Agente trabalhando…" : children}
    </button>
  );
}
