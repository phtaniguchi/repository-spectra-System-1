export const TZ = "America/Sao_Paulo";
export const MESES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
export const MESES_CURTOS = ["jan.", "fev.", "mar.", "abr.", "mai.", "jun.", "jul.", "ago.", "set.", "out.", "nov.", "dez."];
export const DIAS = ["Domingo", "Segunda", "Terça", "Quarta", "Quinta", "Sexta", "Sábado"];

/** Data de hoje em Brasília, AAAA-MM-DD. */
export const today = () => new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(new Date());
export const thisMonth = () => today().slice(0, 7);

export const parseDay = (d: string) => { const [y, m, dd] = d.split("-").map(Number); return new Date(y, m - 1, dd, 12); };
export const isoDay = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
export const addDays = (d: string, n: number) => { const x = parseDay(d); x.setDate(x.getDate() + n); return isoDay(x); };
export const addMonths = (ym: string, n: number) => { const [y, m] = ym.split("-").map(Number); const x = new Date(y, m - 1 + n, 1); return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, "0")}`; };

export const fmtDay = (d?: string) => { if (!d) return "Sem data"; const x = parseDay(d); return `${String(x.getDate()).padStart(2, "0")} de ${MESES_CURTOS[x.getMonth()]}`; };
export const fmtMonth = (ym: string) => { const [y, m] = ym.split("-").map(Number); return `${MESES[m - 1]} de ${y}`; };
export const fmtLongToday = () => new Intl.DateTimeFormat("pt-BR", { timeZone: TZ, weekday: "long", day: "numeric", month: "long", year: "numeric" }).format(new Date());
export const fmtDateTime = (iso?: string | null) => iso ? new Intl.DateTimeFormat("pt-BR", { timeZone: TZ, day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" }).format(new Date(iso)) : "";
export const fmtHora = (d: Date | string) => new Intl.DateTimeFormat("pt-BR", { timeZone: TZ, hour: "2-digit", minute: "2-digit" }).format(new Date(d));
export const fmtBRL = (v?: number | "" | null) => new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(Number(v) || 0);
export const fmtUSD = (v?: number | null) => new Intl.NumberFormat("pt-BR", { style: "currency", currency: "USD", maximumFractionDigits: 2 }).format(Number(v) || 0);
export const fmtNum = (v: number) => new Intl.NumberFormat("pt-BR").format(v);
export const fmtSize = (b?: number) => !b ? "" : b >= 1e9 ? `${(b / 1e9).toFixed(1).replace(".", ",")} GB` : b > 1e6 ? `${(b / 1e6).toFixed(1).replace(".", ",")} MB` : `${Math.max(1, Math.round(b / 1e3))} KB`;

export const initials = (s?: string) => (s ?? "?").trim().split(/\s+/).filter((w) => w.length > 1 || /[A-ZÁ-Ú]/.test(w)).slice(0, 2).map((w) => w[0]).join("").toUpperCase() || "?";

export const plural = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`;

/** Semanas (dom–sáb) que tocam o mês, limitadas ao mês. */
export function weeksOfMonth(ym: string) {
  const [y, m] = ym.split("-").map(Number);
  const last = new Date(y, m, 0).getDate();
  const weeks: { ini: string; fim: string }[] = [];
  let d = 1;
  while (d <= last) {
    const dow = new Date(y, m - 1, d, 12).getDay();
    const end = Math.min(last, d + (6 - dow));
    weeks.push({ ini: `${ym}-${String(d).padStart(2, "0")}`, fim: `${ym}-${String(end).padStart(2, "0")}` });
    d = end + 1;
  }
  return weeks;
}

export const CORES_CLIENTE = ["#9372d4", "#5c91db", "#53ada0", "#dfa85c", "#df8186", "#cf7ca9", "#303744", "#91ad5f"];
