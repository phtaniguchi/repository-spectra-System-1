import { blobUrl } from "@/lib/supabase";
import type { AgentOutput } from "@/lib/agents";

/** A logo sobre fundo claro e escuro, para conferir a leitura nos dois. */
export function LogoVer({ id, nome, grande }: { id: string; nome: string; grande?: boolean }) {
  return <div className={`logo-ver ${grande ? "grande" : ""}`}><span><img src={blobUrl(id)} alt={nome} /></span><span><img src={blobUrl(id)} alt="" /></span></div>;
}

/** Em Aprovações: a equipe escolhe uma das opções criadas pelo Designer. */
export function EscolherLogo({ id, lista, valor, onChange, pendente }: { id: string; lista: NonNullable<AgentOutput["artes"]>; valor: string; onChange: (v: string) => void; pendente: boolean }) {
  return (
    <fieldset style={{ border: 0, padding: 0, margin: 0, minWidth: 0 }}>
      <legend style={{ fontWeight: 700, marginBottom: 8 }}>{pendente ? "Escolha a logo do cliente" : "Opções de logo"}</legend>
      <div className="logo-opcoes">{lista.map((x) => (
        <label key={x.id} className="escolha" data-on={valor === x.id} style={{ cursor: pendente ? "pointer" : undefined }}>
          <LogoVer id={x.id} nome={x.nome} />
          <span className="row nowrap" style={{ alignItems: "flex-start", gap: 10 }}>{pendente && <input type="radio" name={`logo-${id}`} checked={valor === x.id} onChange={() => onChange(x.id)} style={{ width: 20, height: 20, margin: 0, flex: "none", accentColor: "var(--c)" }} />}
            <span className="col" style={{ gap: 4 }}><b>{x.nome}</b>{x.conceito && <span className="small muted">{x.conceito}</span>}<a className="small" href={blobUrl(x.id)} target="_blank" rel="noreferrer">Abrir em tamanho real</a></span></span>
        </label>))}</div>
      {pendente && <p className="small muted" style={{ margin: "10px 0 0" }}>A escolhida vira a logo do cliente no Onboarding. Lá você registra o ok do cliente para concluir a etapa.</p>}
    </fieldset>
  );
}
