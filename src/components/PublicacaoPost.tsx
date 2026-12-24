// O único lugar da tela do post que decide quando e como ele vai ao ar: data, hora e modo juntos.
import { useEffect, useRef } from "react";
import { CalendarClock, CheckCheck, ChevronDown, ChevronRight, CircleDashed, Hand, Lock, Send } from "lucide-react";
import { fmtDay } from "@/lib/format";
import type { Post } from "@/lib/types";

type Modo = NonNullable<Post["publicacao"]>;
const MODOS: Record<Modo, { I: typeof Send; d: string; cor: string }> = {
  "Não programado": { I: CircleDashed, d: "Fica só no calendário, sem publicar.", cor: "" },
  "Programação automática": { I: CalendarClock, d: "A plataforma publica no dia e horário marcados.", cor: "violet" },
  "Publicar agora": { I: Send, d: "Vai ao ar assim que você aprovar na fila.", cor: "violet" },
  "Programação manual": { I: Hand, d: "A equipe publica por fora. Aqui fica só o registro.", cor: "amber" },
  Publicado: { I: CheckCheck, d: "Marca que o post já está no ar.", cor: "ok" },
};
const GRUPOS: { n: string; modos: Modo[] }[] = [
  { n: "Pela plataforma · Instagram e Facebook", modos: ["Programação automática", "Publicar agora"] },
  { n: "Por fora", modos: ["Programação manual", "Publicado"] },
];

export default function PublicacaoPost({ post, programado, chamar, aberto, setAberto, onChange, onPublicar }: {
  post: Post; /** Já foi pedida: a data e o modo ficam travados. */ programado: boolean; /** Post aprovado e ainda sem destino: o botão chama a atenção. */ chamar: boolean;
  aberto: boolean; setAberto: (v: boolean) => void; onChange: (d: Partial<Post>) => void; onPublicar: (modo: "horario" | "ja") => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!aberto) return;
    const fora = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setAberto(false); };
    document.addEventListener("mousedown", fora);
    return () => document.removeEventListener("mousedown", fora);
  }, [aberto, setAberto]);

  const modo: Modo = programado ? "Programação automática" : post.publicacao ?? "Não programado";
  const { I, cor } = MODOS[modo];
  const quando = `${fmtDay(post.data)}${post.data && post.hora ? ` · ${post.hora}` : ""}`;
  const rosto = <><i data-cor={cor}><I size={18} aria-hidden="true" /></i><span><b>{modo}</b><small>{quando}</small></span></>;
  if (programado) return <div className="pb-botao travado" role="group" aria-label={`Publicação do conteúdo: ${modo}, ${quando}`}>{rosto}<Lock size={15} aria-hidden="true" /></div>;

  const escolher = (m: Modo) => {
    setAberto(false);
    // Estas duas passam pela janela: contas, revisão e aprovação final.
    if (m === "Programação automática") onPublicar("horario"); else if (m === "Publicar agora") onPublicar("ja"); else onChange({ publicacao: m });
  };
  const opcao = (m: Modo) => { const o = MODOS[m], janela = m === "Programação automática" || m === "Publicar agora"; return (
    <button key={m} type="button" className="pb-opcao" aria-pressed={modo === m} onClick={() => escolher(m)}>
      <i data-cor={o.cor}><o.I size={18} aria-hidden="true" /></i><span><b>{m}</b><small>{o.d}</small></span>{janela ? <ChevronRight size={16} aria-hidden="true" /> : <em aria-hidden="true" />}
    </button>); };

  return (
    <div className="pb" ref={ref}>
      <button type="button" className={`pb-botao ${chamar ? "chamar" : ""}`} aria-expanded={aberto} aria-label={`Publicação do conteúdo: ${modo}, ${quando}`} onClick={() => setAberto(!aberto)}>{rosto}<ChevronDown size={16} aria-hidden="true" /></button>
      {aberto && <div className="pb-painel" role="group" aria-label="Quando e como publicar">
        <div className="pb-data">
          <label>Data<input type="date" className="in" aria-label="Data do conteúdo" value={post.data ?? ""} onChange={(e) => onChange({ data: e.target.value, mes: e.target.value.slice(0, 7) })} /></label>
          <label>Horário<input type="time" className="in" aria-label="Horário do conteúdo" value={post.hora ?? ""} onChange={(e) => onChange({ hora: e.target.value })} /></label>
        </div>
        {opcao("Não programado")}
        {GRUPOS.map((g) => <div key={g.n} className="pb-grupo"><span>{g.n}</span>{g.modos.map(opcao)}</div>)}
        <p>Data e situação marcadas aqui valem depois de salvar o conteúdo.</p>
      </div>}
    </div>
  );
}
