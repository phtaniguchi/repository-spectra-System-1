// Confirmação do material do post: é ela que libera a arte.
import { useState } from "react";
import { Check } from "lucide-react";
import { plural } from "@/lib/format";
import { confirmarMaterial, fotosDoPost, materialMudou, MAX_FOTOS, pedeArte, textosAprovados } from "@/lib/material";
import type { Arquivo, Doc, Post } from "@/lib/types";
import { estiloSugerido, nomeDoEstilo, temEstilo } from "@/lib/estiloCarrossel";
import EscolherEstilo, { EscolherMovimento } from "./EscolherEstilo";
import { errMsg, useToast } from "./ui";

export default function ConfirmarMaterial({ post, postId, arquivos }: { post: Post; postId: string; arquivos: Doc<Arquivo>[] }) {
  const toast = useToast();
  const [indo, setIndo] = useState(false);
  const fotos = fotosDoPost(postId, arquivos), m = post.material;
  const [novo, setEstilo] = useState<string | null>(null), [mexe, setMexe] = useState<boolean | null>(null);
  const estilo = novo ?? m?.estilo ?? "", comEstilo = temEstilo(post) && pedeArte(post), movimento = mexe ?? !!m?.movimento;
  const mudou = !!m && materialMudou(m, fotos), outro = comEstilo && !!m && (estilo !== (m.estilo ?? "") || movimento !== !!m.movimento), valendo = !!m && !mudou;
  // Com o material confirmado e os textos aprovados, a arte já foi pedida: trocar aqui não mudaria mais nada.
  const escolhe = comEstilo && !!fotos.length && !(valendo && textosAprovados(post));
  const confirmar = async () => {
    setIndo(true);
    try {
      await confirmarMaterial(postId, fotos, temEstilo(post) ? estilo : undefined, temEstilo(post) && movimento); setEstilo(null); setMexe(null);
      toast(!pedeArte(post) ? "Material confirmado." : textosAprovados(post) ? "Material confirmado. A arte vai para a fila do Designer." : "Material confirmado. A arte é pedida quando os textos forem aprovados.");
    } catch (e) { toast(errMsg(e)); } finally { setIndo(false); }
  };
  return (
    <div className="col" style={{ gap: 8 }} role="group" aria-label="Confirmação do material">
      <span className="small" role="status">{valendo ? <><Check size={13} aria-hidden="true" /> Confirmado: {plural(m!.fotos.length, "foto", "fotos")} para a arte deste post.{comEstilo && ` Estilo: ${nomeDoEstilo(m!.estilo) ?? "automático"}, ${m!.movimento ? "com movimento" : "parado"}.`}{comEstilo && !escolhe && " Dá para trocar o estilo e o movimento quando a arte chegar em Aprovações."}</>
        : !fotos.length ? "A arte só começa depois que as fotos deste post forem enviadas aqui." : mudou ? "As fotos mudaram depois da confirmação. Confirme de novo para valer." : "Enviou todas as fotos deste post? Confirme para a arte começar."}</span>
      {fotos.length > MAX_FOTOS && <span className="small" style={{ color: "var(--danger)" }}>Deixe até {MAX_FOTOS} fotos neste post para confirmar.</span>}
      {escolhe && <><b className="small">Estilo do carrossel</b><span className="small muted">Os exemplos são de uma marca inventada. A arte sai com as cores, as letras e as fotos deste cliente.</span>
        <EscolherEstilo valor={estilo} onEscolher={setEstilo} sugerido={estiloSugerido(post.etapas.direcao.texto)} />
        <EscolherMovimento valor={movimento} onEscolher={setMexe} /></>}
      {valendo && escolhe && outro && <button type="button" className="btn sm primary" style={{ alignSelf: "flex-start" }} disabled={indo} onClick={confirmar}><Check size={14} />Guardar esta escolha</button>}
      {!valendo && !!fotos.length && <button type="button" className="btn sm primary" style={{ alignSelf: "flex-start" }} disabled={indo || fotos.length > MAX_FOTOS} onClick={confirmar}><Check size={14} />Confirmar {plural(fotos.length, "foto", "fotos")}</button>}
    </div>
  );
}
