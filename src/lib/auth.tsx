import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import type { Session } from "@supabase/supabase-js";
import { sb } from "./supabase";
import type { Perfil } from "./types";

interface AuthState {
  session: Session | null;
  me: Perfil | null;
  team: Perfil[];
  loading: boolean;
  isAdmin: boolean;
  refresh: () => Promise<void>;
  recovery: boolean;
  endRecovery: () => void;
}
const Ctx = createContext<AuthState>({ session: null, me: null, team: [], loading: true, isAdmin: false, refresh: async () => {}, recovery: false, endRecovery: () => {} });

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [me, setMe] = useState<Perfil | null>(null);
  const [team, setTeam] = useState<Perfil[]>([]);
  const [loading, setLoading] = useState(true);
  // Chegou pelo link de "Esqueci minha senha": mostra a tela de nova senha
  const [recovery, setRecovery] = useState(() => window.location.hash.includes("type=recovery"));

  const load = async (s: Session | null) => {
    setSession(s);
    if (!s) { setMe(null); setTeam([]); setLoading(false); return; }
    const { data } = await sb.from("profiles").select("*").eq("id", s.user.id).maybeSingle();
    const eu = (data as Perfil) ?? null;
    if (eu && eu.papel !== "admin" && eu.papel !== "demonstracao") { const f = await sb.rpc("fin_acesso"); eu.financeiro = f.data === "ver" || f.data === "lancar" ? f.data : "nao"; }
    setMe(eu);
    const all = await sb.from("profiles").select("*");
    setTeam((all.data as Perfil[]) ?? []);
    setLoading(false);
  };

  useEffect(() => {
    sb.auth.getSession().then(({ data }) => load(data.session));
    // Não chamar o banco dentro do aviso de login (trava o Supabase); agenda para logo depois
    const { data } = sb.auth.onAuthStateChange((e, s) => { if (e === "PASSWORD_RECOVERY") setRecovery(true); setTimeout(() => load(s), 0); });
    return () => data.subscription.unsubscribe();
  }, []);

  return (
    <Ctx.Provider value={{ session, me, team, loading, isAdmin: me?.papel === "admin", refresh: () => load(session), recovery, endRecovery: () => setRecovery(false) }}>
      {children}
    </Ctx.Provider>
  );
}

export const useAuth = () => useContext(Ctx);
export const personName = (team: Perfil[], id?: string | null) => {
  const p = team.find((t) => t.id === id);
  return p ? p.nome || p.email : "Alguém";
};
