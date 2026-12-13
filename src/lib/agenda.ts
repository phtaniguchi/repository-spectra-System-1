import type { Automacao } from "./types";

type G = Automacao["gatilho"];
export const DIAS_SEMANA = ["Domingo", "Segunda", "Terça", "Quarta", "Quinta", "Sexta", "Sábado"];

/** Texto curto da agenda: "Dia 20, 09:00", "Segunda, 08:30", "Todo dia, 07:00". */
export function textoAgenda(g: G) {
  const h = g.hora ?? "09:00";
  if (g.frequencia === "mensal") return `Dia ${g.dia ?? 1}, ${h}`;
  if (g.frequencia === "semanal") return `${DIAS_SEMANA[g.diaSemana ?? 1]}, ${h}`;
  if (g.frequencia === "diaria") return `Todo dia, ${h}`;
  return g.detalhe ?? "Sem horário";
}

/** Próxima execução (horário de Brasília, UTC−3), igual à regra do banco (agenda_ultima). */
export function proximaAgenda(g: G, agora = new Date()): Date | null {
  if (!g.frequencia) return null;
  const [hh, mm] = (g.hora ?? "09:00").split(":").map(Number);
  const sp = new Date(agora.getTime() - 3 * 3600_000); // relógio de Brasília em campos UTC
  for (let i = 0; i < 70; i++) {
    const d = new Date(Date.UTC(sp.getUTCFullYear(), sp.getUTCMonth(), sp.getUTCDate() + i, hh, mm));
    const ultimoDia = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate();
    const bate = g.frequencia === "diaria" || (g.frequencia === "semanal" && d.getUTCDay() === (g.diaSemana ?? 1))
      || (g.frequencia === "mensal" && d.getUTCDate() === Math.min(g.dia ?? 1, ultimoDia));
    const real = new Date(d.getTime() + 3 * 3600_000);
    if (bate && real > agora) return real;
  }
  return null;
}
