import { useState } from "react";
import { Loader2, Pencil, Trash2 } from "lucide-react";
import { recarregar } from "@/lib/db";
import { mexerNoPost, type Envio } from "@/lib/publicar";
import { errMsg, useToast } from "./ui";

const TXT = {
  pt: { editar: "Editar texto", apagar: "Apagar", rotulo: "Texto do post no Facebook", salvar: "Salvar no Facebook", voltar: "Voltar", salvando: "Enviando…", aviso: "Muda só no Facebook, na hora, sem passar pelo Revisor. O texto do post aqui na plataforma continua igual.",
    certeza: "Apagar este post do Facebook? As curtidas e os comentários vão junto, e não dá para desfazer.", sim: "Apagar do Facebook", editado: "Texto trocado no Facebook.", apagado: "Post apagado do Facebook." },
  en: { editar: "Edit caption", apagar: "Delete", rotulo: "Caption on Facebook", salvar: "Save to Facebook", voltar: "Back", salvando: "Sending…", aviso: "The live Facebook post changes right away.",
    certeza: "Delete this post from Facebook? This cannot be undone.", sim: "Delete from Facebook", editado: "Caption updated on Facebook.", apagado: "Post deleted from Facebook." },
};

/** Editar e apagar um post que já está no Facebook. O Instagram não permite pela plataforma. */
export function MexerNoPost({ envio, lingua = "pt" }: { envio: Envio; lingua?: "pt" | "en" }) {
  const t = TXT[lingua], toast = useToast();
  const [modo, setModo] = useState<"editar" | "apagar" | null>(null);
  const [texto, setTexto] = useState(""), [busy, setBusy] = useState(false);
  if (envio.rede !== "facebook" || envio.status !== "publicado") return null;
  const fazer = async (acao: "editar" | "apagar") => {
    setBusy(true);
    try { await mexerNoPost(envio.id, acao, texto); toast(acao === "editar" ? t.editado : t.apagado); setModo(null); recarregar("meta_envios", "posts"); }
    catch (e) { toast(errMsg(e)); } finally { setBusy(false); }
  };
  if (!modo) return <div className="row"><button className="btn sm" onClick={() => { setTexto(envio.legenda ?? ""); setModo("editar"); }}><Pencil size={14} aria-hidden="true" />{t.editar}</button>
    <button className="btn sm danger" onClick={() => setModo("apagar")}><Trash2 size={14} aria-hidden="true" />{t.apagar}</button></div>;
  return (
    <div className="col" style={{ gap: 8 }}>
      {modo === "editar" ? <><label className="field">{t.rotulo}<textarea className="in" rows={5} maxLength={5000} value={texto} onChange={(e) => setTexto(e.target.value)} /></label><span className="small muted">{t.aviso}</span></> : <span className="small" role="alert">{t.certeza}</span>}
      <div className="row"><button className="btn sm" disabled={busy} onClick={() => setModo(null)}>{t.voltar}</button>
        <button className={`btn sm ${modo === "editar" ? "primary" : "danger"}`} disabled={busy || (modo === "editar" && (!texto.trim() || texto.trim() === envio.legenda?.trim()))} onClick={() => fazer(modo)}>{busy && <Loader2 size={14} className="spin" />}{busy ? t.salvando : modo === "editar" ? t.salvar : t.sim}</button></div>
    </div>
  );
}
