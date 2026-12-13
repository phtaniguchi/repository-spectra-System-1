// Página pública /conectar/:token — o cliente conecta o próprio Facebook/Instagram sem passar senha para a Spectra.
import { useCallback, useEffect, useState } from "react";
import { useParams, useSearchParams } from "react-router-dom";
import { CheckCircle2 } from "lucide-react";
import { sb } from "@/lib/supabase";
import { conectarMeta, type ViaMeta } from "@/lib/meta";
import MetaEscolha from "@/components/MetaEscolha";
import { Facebook, Instagram } from "@/components/RedeIcone";
import { errMsg, useToast } from "@/components/ui";
import { SpectraMark, SpectraName } from "@/components/Brand";

interface Dados { cliente: { id: string; nome: string } | null; conexoes: { rede: string; nome?: string; usuario?: string; status: string }[] }

export default function Conectar() {
  const { token = "" } = useParams();
  const [params] = useSearchParams();
  const toast = useToast();
  const [d, setD] = useState<Dados | null | undefined>(undefined);
  const [estado, setEstado] = useState<string | null>(params.get("meta"));
  const [indo, setIndo] = useState<ViaMeta | null>(null);
  const load = useCallback(async () => {
    const { data, error } = await sb.rpc("meta_conectar_dados", { p_portal: token });
    setD(error ? null : (data as Dados | null));
  }, [token]);
  useEffect(() => { load(); }, [load]);
  if (d === undefined) return <div className="loading">Carregando…</div>;
  if (!d?.cliente) return <div className="loading">Este link não está mais ativo. Fale com a equipe da Spectra.</div>;
  const ir = async (via: ViaMeta) => {
    setIndo(via);
    try { await conectarMeta(d.cliente!.id, via, `/conectar/${token}`, token); } catch (e) { toast(errMsg(e)); setIndo(null); }
  };
  const ativas = d.conexoes.filter((c) => c.status === "ativa");
  return (
    <div style={{ minHeight: "100vh", background: "var(--paper)" }}>
      <header className="row" style={{ background: "var(--ink)", color: "#fff", padding: "16px 28px" }}>
        <SpectraMark size={30} title="Spectra" />
        <div className="col" style={{ gap: 6 }}><SpectraName size={15} /><div className="small" style={{ letterSpacing: ".2em", color: "#a9a3bd" }}>CONECTAR REDES</div></div>
      </header>
      <main className="main" style={{ margin: "0 auto", maxWidth: 640 }}>
        <section className="card">
          <p className="eb">{d.cliente.nome.toUpperCase()}</p>
          <h1 className="h2">Conecte suas redes à Spectra.</h1>
          <p className="muted" style={{ margin: 0 }}>Assim a equipe acompanha os resultados e publica os conteúdos que você aprovar. Você entra direto no Facebook ou no Instagram: <b>sua senha não passa pela Spectra</b>, e você pode remover o acesso quando quiser.</p>
          {ativas.map((c, i) => <div key={i} className="row" style={{ background: "var(--soft)", borderRadius: 12, padding: 10 }}><CheckCircle2 size={18} color="var(--ok, #2f7d5b)" /><b className="grow">{c.rede === "instagram" ? <Instagram size={14} /> : <Facebook size={14} />} {c.usuario ? `@${c.usuario}` : c.nome}</b><span className="small muted">conectada</span></div>)}
          <button className="btn primary" disabled={!!indo} onClick={() => ir("facebook")}><Facebook size={16} />{indo === "facebook" ? "Abrindo o Facebook…" : "Conectar pelo Facebook"}</button>
          <span className="small muted">Use esta opção se o seu Instagram está ligado a uma página do Facebook. Na tela do Facebook, marque a página e o Instagram da sua marca.</span>
          <button className="btn" disabled={!!indo} onClick={() => ir("instagram")}><Instagram size={16} />{indo === "instagram" ? "Abrindo o Instagram…" : "Conectar pelo Instagram"}</button>
          <span className="small muted">Para contas comerciais ou de criador do Instagram sem página do Facebook.</span>
          <span className="small muted">Dúvidas sobre os dados? Veja a <a href="/privacidade">política de privacidade</a>.</span>
        </section>
      </main>
      {estado && <MetaEscolha estado={estado} portal={token} onFim={() => { setEstado(null); setIndo(null); load(); }} />}
    </div>
  );
}
