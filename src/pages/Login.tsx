import { useState } from "react";
import { sb } from "@/lib/supabase";
import { useAuth } from "@/lib/auth";
import { Field } from "@/components/ui";
import { SpectraLine, SpectraLockup } from "@/components/Brand";

const Art = ({ title, accent, foot }: { title: string; accent: string; foot: string }) => (
  <div style={{ background: "var(--ink)", color: "#fff", padding: 40, display: "flex", flexDirection: "column", justifyContent: "space-between", minHeight: 320 }}>
    <div className="col" style={{ gap: 18, alignItems: "flex-start" }}><SpectraLockup size={92} title="Spectra — Aceleradora de resultados" /><SpectraLine width={220} /></div>
    <h1 style={{ fontSize: 44, lineHeight: 1.05 }}>{title}<br /><span style={{ color: "#c3aef7" }}>{accent}</span></h1>
    <span className="small" style={{ color: "var(--amber-light)" }}>{foot}</span>
  </div>
);

export default function Login() {
  const [mode, setMode] = useState<"entrar" | "ativar" | "esqueci">("entrar");
  const [email, setEmail] = useState("");
  const [senha, setSenha] = useState("");
  const [nome, setNome] = useState("");
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setMsg(null);
    setBusy(true);
    try {
      if (mode === "esqueci") {
        const { error } = await sb.auth.resetPasswordForEmail(email, { redirectTo: window.location.origin + "/" });
        setMsg(error ? "Não deu para enviar agora. Espere alguns minutos e tente de novo." : "Se esse e-mail tiver conta, chega um link para criar uma senha nova. Confira também o spam.");
      } else if (mode === "entrar") {
        const { error } = await sb.auth.signInWithPassword({ email, password: senha });
        if (error) setMsg("E-mail ou senha não conferem.");
      } else {
        if (senha.length < 12) { setMsg("A senha precisa ter pelo menos 12 caracteres."); return; }
        const { error } = await sb.auth.signUp({ email, password: senha, options: { data: { nome } } });
        if (error) setMsg(error.message);
        else setMsg("Conta criada. Se pedir confirmação, abra o link do e-mail; depois a administração libera seu acesso.");
      }
    } finally { setBusy(false); }
  };

  return (
    <div style={{ minHeight: "100vh", display: "flex", flexDirection: "column" }}>
      <div style={{ flex: 1, display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(320px, 1fr))" }}>
      <Art title="Seu trabalho," accent="em movimento." foot="Stay inspired, never stop creating." />
      <div style={{ display: "flex", alignItems: "center", justifyContent: "center", padding: 32, background: "var(--paper)" }}>
        <form onSubmit={submit} className="col" style={{ width: "min(420px,100%)", gap: 14 }}>
          <p className="eb">SPECTRA WORKSPACE</p>
          <h2 style={{ fontSize: 32 }}>{mode === "entrar" ? "Entrar na Spectra" : mode === "esqueci" ? "Criar senha nova" : "Ativar conta"}</h2>
          <p className="muted" style={{ margin: 0 }}>{mode === "entrar" ? "Acesse o espaço de trabalho da equipe." : mode === "esqueci" ? "Informe seu e-mail e enviamos um link para criar uma senha nova." : "Use o e-mail convidado e crie uma senha com pelo menos 12 caracteres."}</p>
          {mode === "ativar" && <Field label="Seu nome"><input className="in" value={nome} onChange={(e) => setNome(e.target.value)} required /></Field>}
          <Field label="E-mail"><input className="in" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} required /></Field>
          {mode !== "esqueci" && <Field label="Senha"><input className="in" type="password" autoComplete={mode === "entrar" ? "current-password" : "new-password"} value={senha} onChange={(e) => setSenha(e.target.value)} required minLength={mode === "ativar" ? 12 : undefined} /></Field>}
          {msg && <div role="alert" className="small" style={{ background: "var(--violet-soft)", color: "var(--violet-dark)", borderRadius: 12, padding: 10 }}>{msg}</div>}
          <button className="btn primary" disabled={busy}>{mode === "entrar" ? "Entrar" : mode === "esqueci" ? "Enviar link" : "Definir senha e entrar"}</button>
          {mode === "entrar" && <button type="button" className="btn ghost" style={{ border: 0, color: "var(--violet-ink)" }} onClick={() => { setMode("esqueci"); setMsg(null); }}>Esqueci minha senha</button>}
          <button type="button" className="btn ghost" style={{ border: 0, color: "var(--violet-ink)" }} onClick={() => { setMode(mode === "entrar" ? "ativar" : "entrar"); setMsg(null); }}>
            {mode === "entrar" ? "Tenho um convite" : "Voltar ao login"}
          </button>
        </form>
      </div>
      </div>
      <footer className="small muted" style={{ background: "var(--paper)", borderTop: "1px solid var(--line)", padding: "14px 24px", textAlign: "center", lineHeight: 1.7 }}>
        Spectra – Aceleradora de Resultados · Socorro/SP<br />
        Razão social: 65.438.116 PEDRO HENRIQUE PEREIRA TANIGUCHI · CNPJ: 65.438.116/0001-52<br />
        <a href="/privacidade">Política de privacidade</a> · <a href="/termos">Termos de uso</a>
      </footer>
    </div>
  );
}

export function Pending() {
  const { me, refresh } = useAuth();
  return (
    <div style={{ minHeight: "100vh", display: "flex", alignItems: "center", justifyContent: "center", padding: 24 }}>
      <div className="card" style={{ maxWidth: 480, textAlign: "center", alignItems: "center" }}>
        <p className="eb">QUASE LÁ</p>
        <h2 className="h2">{me?.suspenso ? "Seu acesso está suspenso." : "Aguardando liberação."}</h2>
        <p className="muted">{me?.suspenso ? "Fale com a administração da Spectra para reativar." : "A administração da Spectra precisa aprovar sua conta em Equipe e acessos. Assim que liberar, é só atualizar."}</p>
        <div className="row"><button className="btn primary" onClick={refresh}>Atualizar</button><button className="btn" onClick={() => sb.auth.signOut()}>Sair</button></div>
      </div>
    </div>
  );
}

export function NewPassword() {
  const { endRecovery } = useAuth();
  const [senha, setSenha] = useState("");
  const [conf, setConf] = useState("");
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (senha.length < 12) return setMsg("A senha precisa ter pelo menos 12 caracteres.");
    if (senha !== conf) return setMsg("As duas senhas não são iguais.");
    setBusy(true);
    const { error } = await sb.auth.updateUser({ password: senha });
    setBusy(false);
    if (error) return setMsg("O link expirou ou já foi usado. Peça um novo em \"Esqueci minha senha\".");
    history.replaceState(null, "", window.location.pathname);
    endRecovery();
  };
  return (
    <div style={{ minHeight: "100vh", display: "flex", alignItems: "center", justifyContent: "center", padding: 24, background: "var(--paper)" }}>
      <form onSubmit={submit} className="card col" style={{ width: "min(420px,100%)", gap: 14 }}>
        <p className="eb">SPECTRA WORKSPACE</p>
        <h2 style={{ fontSize: 28 }}>Crie sua senha nova</h2>
        <Field label="Senha nova (mínimo 12 caracteres)"><input className="in" type="password" autoComplete="new-password" value={senha} onChange={(e) => setSenha(e.target.value)} required minLength={12} /></Field>
        <Field label="Repita a senha"><input className="in" type="password" autoComplete="new-password" value={conf} onChange={(e) => setConf(e.target.value)} required minLength={12} /></Field>
        {msg && <div role="alert" className="small" style={{ background: "var(--violet-soft)", color: "var(--violet-dark)", borderRadius: 12, padding: 10 }}>{msg}</div>}
        <button className="btn primary" disabled={busy}>Salvar senha e entrar</button>
      </form>
    </div>
  );
}
