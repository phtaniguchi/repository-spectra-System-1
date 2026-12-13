import { patchDoc } from "./db";
import type { Doc, Tarefa, GrupoTarefa } from "./types";

export type TarefaMensal = Tarefa & { mensal?: Record<string, { status: Tarefa["status"]; entrega?: Tarefa["entrega"]; concluidaEm?: string }> };

/** Como a tarefa aparece numa competência (AAAA-MM). Recorrentes têm status e entrega próprios a cada mês. */
export function naCompetencia(t: Doc<TarefaMensal>, mes: string): Doc<TarefaMensal> | null {
  if (!t.recorrencia) {
    if (t.arquivada) return null;
    // Pontuais: aparecem no mês da data, ou sempre se ainda abertas de meses anteriores
    if (!t.data) return t;
    if (t.data.slice(0, 7) === mes) return t;
    if (t.data.slice(0, 7) < mes && t.status !== "Concluída") return t;
    return null;
  }
  if (t.arquivada || t.recorrencia.desde > mes) return null;
  const [y, m] = mes.split("-").map(Number);
  const ultimo = new Date(y, m, 0).getDate();
  const dia = Math.min(t.recorrencia.dia, ultimo);
  const inst = t.mensal?.[mes];
  return { ...t, data: `${mes}-${String(dia).padStart(2, "0")}`, hora: t.recorrencia.hora, status: inst?.status ?? "A fazer", entrega: inst?.entrega ?? t.entrega, concluidaEm: inst?.concluidaEm, competencia: mes };
}

export async function setStatus(t: Doc<TarefaMensal>, status: Tarefa["status"], mes: string) {
  const concluidaEm = status === "Concluída" ? new Date().toISOString() : undefined;
  if (t.recorrencia) await patchDoc<TarefaMensal>("tarefas", t.id, { mensal: { ...(t.mensal ?? {}), [mes]: { ...(t.mensal?.[mes] ?? {}), status, concluidaEm } } });
  else await patchDoc<Tarefa>("tarefas", t.id, { status, concluidaEm });
}

export function icsFrom(tarefas: Doc<TarefaMensal>[], grupos: Doc<GrupoTarefa>[]) {
  const esc = (s: string) => s.replace(/[\\;,]/g, (m) => `\\${m}`).replace(/\n/g, "\\n");
  const dt = (d: string, h?: string) => `${d.replace(/-/g, "")}T${(h ?? "09:00").replace(":", "")}00`;
  const ev = tarefas.filter((t) => !t.arquivada && (t.data || t.recorrencia)).map((t) => {
    const g = grupos.find((x) => x.id === t.grupoId);
    const inicio = t.recorrencia ? `${t.recorrencia.desde}-${String(t.recorrencia.dia).padStart(2, "0")}` : t.data!;
    return ["BEGIN:VEVENT", `UID:${t.id}@spectra`, `DTSTART;TZID=America/Sao_Paulo:${dt(inicio, t.recorrencia?.hora ?? t.hora)}`, `SUMMARY:${esc(t.titulo)}`,
      `DESCRIPTION:${esc(`${g?.nome ?? ""} ${t.descricao ?? ""}`.trim())}`, t.recorrencia ? `RRULE:FREQ=MONTHLY;BYMONTHDAY=${t.recorrencia.dia}` : "",
      "BEGIN:VALARM", "ACTION:DISPLAY", `DESCRIPTION:${esc(t.titulo)}`, "TRIGGER:PT0M", "END:VALARM", "END:VEVENT"].filter(Boolean).join("\r\n");
  });
  return ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Spectra//Workspace//PT", ...ev, "END:VCALENDAR"].join("\r\n");
}

export function baixarIcs(conteudo: string, nome = "lembretes-spectra.ics") {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([conteudo], { type: "text/calendar" }));
  a.download = nome; a.click();
}
