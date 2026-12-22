import { Copy, FolderOpen } from "lucide-react";
import { plural } from "@/lib/format";
import type { PastaGravacao } from "@/lib/gravacao";
import { useToast } from "./ui";

/** Onde ficam os vídeos brutos de um Reels no Mac, e quantos já chegaram. */
export default function PastaMac({ g, ligado }: { g?: PastaGravacao; ligado: boolean }) {
  const toast = useToast();
  if (!g) return <span className="small muted">{ligado ? "A pasta deste vídeo aparece aqui em até 5 minutos depois que o roteiro é aprovado." : "A pasta deste vídeo é criada quando o Mac do Pedro ligar."}</span>;
  return <div className="row small" style={{ background: "var(--soft)", borderRadius: 12, padding: 10 }}>
    <FolderOpen size={16} aria-hidden="true" /><span className="grow" style={{ overflowWrap: "anywhere", flexBasis: 200 }}>No Mac do Pedro: <b>{g.pasta}</b></span>
    <span className={`pill ${g.videos ? "ok" : ""}`}>{g.videos ? plural(g.videos, "vídeo na pasta", "vídeos na pasta") : "Sem vídeos ainda"}</span>
    <button type="button" className="btn sm" onClick={async () => { try { await navigator.clipboard.writeText(g.pasta); toast("Caminho copiado. No Finder, use Ir para a Pasta."); } catch { toast("Selecione o caminho e copie."); } }}><Copy size={14} />Copiar caminho</button>
  </div>;
}
