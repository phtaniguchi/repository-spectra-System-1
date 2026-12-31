// Os estilos de carrossel, com três telas de exemplo de cada um. Os exemplos são de uma marca inventada; a arte sai na marca do cliente.
import { Sparkles } from "lucide-react";
import { ESTILOS_CARROSSEL } from "@/lib/estiloCarrossel";
import { Seg } from "./ui";

export default function EscolherEstilo({ valor, onEscolher, sugerido, atual, semTroca }: {
  /** Vazio: automático. */ valor: string; onEscolher: (id: string) => void; /** O que o Redator indicou na direção. */ sugerido?: string; /** O estilo da arte que está sendo ajustada. */ atual?: string; /** No ajuste: a primeira opção é manter como está. */ semTroca?: boolean;
}) {
  return (
    <div className="ec-grade" role="group" aria-label="Estilo do carrossel">
      <button type="button" className="ec-b" aria-pressed={!valor} onClick={() => onEscolher("")}>
        <i className="ec-auto" aria-hidden="true"><Sparkles size={26} /></i><b>{semTroca ? "Manter como está" : "Automático"}</b>
        <span className="small muted">{semTroca ? "Só o que você escrever abaixo muda." : "Segue o modelo do cliente, se houver. Sem modelo, usa o estilo que combina com o texto e as fotos."}</span></button>
      {ESTILOS_CARROSSEL.map((e) => (
        <button key={e.id} type="button" className="ec-b" aria-pressed={valor === e.id} onClick={() => onEscolher(e.id)}>
          <img src={`/estilos-carrossel/${e.id}.jpg`} alt="" width={732} height={300} loading="lazy" /><b>{e.nome}</b><span className="small muted">{e.desc}</span>
          {atual === e.id ? <span className="pill">É o desta arte</span> : sugerido === e.id && <span className="pill violet">Sugestão do Redator</span>}</button>))}
    </div>
  );
}

/** Parado ou com movimento: a arte é a mesma, e cada tela vira também um vídeo curto com som. */
export function EscolherMovimento({ valor, onEscolher }: { valor: boolean; onEscolher: (x: boolean) => void }) {
  return (
    <div className="col" style={{ gap: 6, alignItems: "flex-start" }}><b className="small">Movimento</b>
      <Seg label="Movimento do carrossel" value={valor ? "sim" : "nao"} onChange={(k) => onEscolher(k === "sim")} options={[{ k: "nao", n: "Parado" }, { k: "sim", n: "Com movimento" }]} />
      <span className="small muted">{valor ? "Cada tela vira um vídeo de 5 segundos, com som. No Facebook, que só aceita imagens em carrossel, sai a versão parada." : "Cada tela é uma imagem."}</span></div>
  );
}
