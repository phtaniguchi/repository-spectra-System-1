// Andamento dos vídeos que estão subindo.
import { RotateCcw, X } from "lucide-react";
import { fmtSize } from "@/lib/format";
import { cancelarVideo, tentarDeNovo, type EnvioVideo } from "@/lib/videos";
import { Bar } from "./ui";

export function EnviosVideo({ envios }: { envios: EnvioVideo[] }) {
  return <>{envios.map((v) => { const pct = Math.floor((v.enviado / v.tamanho) * 100); return (
        <div key={v.chave} className="col" style={{ gap: 6, background: "#fff", borderRadius: 12, padding: 10 }}>
          <div className="row nowrap small"><span className="grow" style={{ overflowWrap: "anywhere" }}>{v.nome}</span><span className="muted">{v.estado === "fila" ? "Na fila" : v.estado === "erro" ? "Parou" : `${pct}% de ${fmtSize(v.tamanho)}`}</span>
            {v.estado === "erro" && <button type="button" className="btn sm" onClick={() => tentarDeNovo(v.chave)}><RotateCcw size={12} />Continuar</button>}
            <button type="button" className="btn sm icon" aria-label={`Cancelar o envio de ${v.nome}`} onClick={() => cancelarVideo(v.chave)}><X size={12} /></button></div>
          <Bar pct={pct} />
          {v.erro && <span className="small" style={{ color: "var(--danger)" }}>O envio parou: {v.erro}.</span>}
        </div>); })}</>;
}
