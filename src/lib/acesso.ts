import type { Perfil } from "./types";

/** Áreas da tela Equipe e acessos. O banco aplica as mesmas regras (função public.acesso). */
export type Area = "arquivos" | "tarefas" | "clientes" | "crm" | "agentes";
export type Exige = { area: Area } | { completo: true } | { financeiro: true } | { admin: true } | null;

/** Admin, acesso completo ou sem permissões definidas (padrão) = tudo, menos administrar a equipe. */
export const temCompleto = (me: Perfil | null) => !!me && me.papel !== "demonstracao" && (me.papel === "admin" || !me.permissoes || me.permissoes.completo === "sim");

export function pode(me: Perfil | null, area: Area, editar = false) {
  if (!me || me.suspenso || me.papel === "pendente" || me.papel === "demonstracao") return false;
  if (temCompleto(me)) return true;
  const n = me.permissoes?.[area];
  return n === "editar" || (!editar && n === "ver");
}

/** Valores da agência: o administrador sempre; os outros, conforme "Quem vê o Financeiro". O banco aplica a mesma regra (fin_ver, fin_lancar). */
export const veFinanceiro = (me: Perfil | null) => !!me && !me.suspenso && (me.papel === "admin" || me.financeiro === "ver" || me.financeiro === "lancar");
export const lancaFinanceiro = (me: Perfil | null) => !!me && !me.suspenso && (me.papel === "admin" || me.financeiro === "lancar");

/** O que cada endereço exige. */
export function exigeDaRota(pathname: string): Exige {
  if (pathname.startsWith("/equipe")) return { admin: true };
  if (/^\/(financeiro|margem)/.test(pathname)) return { financeiro: true };
  if (pathname.startsWith("/crm")) return { area: "crm" };
  if (pathname.startsWith("/clientes") || pathname.startsWith("/conteudo")) return { area: "clientes" };
  if (pathname.startsWith("/tarefas")) return { area: "tarefas" };
  if (pathname.startsWith("/arquivos")) return { area: "arquivos" };
  if (/^\/(aprovacoes|agentes|automacoes|execucoes)/.test(pathname)) return { area: "agentes" };
  return null;
}

/** "ok", "ver" (só visualizar) ou "nao". */
export function acessoDaRota(me: Perfil | null, pathname: string): "ok" | "ver" | "nao" {
  const e = exigeDaRota(pathname);
  if (!e) return "ok";
  if ("admin" in e) return me?.papel === "admin" ? "ok" : "nao";
  if ("financeiro" in e) return lancaFinanceiro(me) ? "ok" : veFinanceiro(me) ? "ver" : "nao";
  if ("completo" in e) return temCompleto(me) ? "ok" : "nao";
  return pode(me, e.area, true) ? "ok" : pode(me, e.area) ? "ver" : "nao";
}
