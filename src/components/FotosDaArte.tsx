// As fotos da arte de um post: escolhidas sozinhas no banco do cliente, ou pela equipe. São elas que liberam a arte.
import { useState } from "react";
import { Link } from "react-router-dom";
import { Check, Images, Loader2, Sparkles } from "lucide-react";
import { plural } from "@/lib/format";
import { bancoDeFotos, confirmarMaterial, escolhendoFotos, fotosDoPost, materialMudou, MAX_FOTOS, pedeArte, pedirFotos, textosAprovados } from "@/lib/material";
import { blobUrl } from "@/lib/supabase";
import type { Arquivo, Demanda, Doc, MidiaItem, Post } from "@/lib/types";
import { estiloSugerido, nomeDoEstilo, temEstilo } from "@/lib/estiloCarrossel";
import EscolherEstilo, { EscolherMovimento } from "./EscolherEstilo";
import EscolherFotos from "./EscolherFotos";
import { errMsg, useToast } from "./ui";

export default function FotosDaArte({ post, postId, arquivos, demandas }: { post: Post; postId?: string; arquivos: Doc<Arquivo>[]; demandas: Demanda[] }) {
  const toast = useToast();
  const [indo, setIndo] = useState(false), [abre, setAbre] = useState(false);
  const [troca, setTroca] = useState<MidiaItem[] | null>(null), [novo, setEstilo] = useState<string | null>(null), [mexe, setMexe] = useState<boolean | null>(null);
  const banco = bancoDeFotos(arquivos), m = post.material, proprias = fotosDoPost(postId, arquivos);
  const doBanco = (troca ?? m?.fotos.filter((f) => f.banco) ?? []).filter((f) => !proprias.some((x) => x.id === f.id)), fotos = [...proprias, ...doBanco];
  const estilo = novo ?? m?.estilo ?? "", comEstilo = temEstilo(post) && pedeArte(post), movimento = mexe ?? !!m?.movimento;
  const mudou = !!m && materialMudou(m, fotos), valendo = !!m && !mudou, prontos = textosAprovados(post);
  const outro = comEstilo && !!m && (estilo !== (m.estilo ?? "") || movimento !== !!m.movimento);
  /** Com as fotos valendo e os textos aprovados, a arte já foi pedida: trocar aqui não mudaria mais nada. */
  const pedida = valendo && prontos, escolheEstilo = comEstilo && !!fotos.length && !pedida;
  const procurando = !m && escolhendoFotos(postId, demandas), falta = !m && !fotos.length && !procurando ? post.escolha?.falta : undefined;
  const pedir = async () => {
    setIndo(true);
    try { toast(await pedirFotos(post.clienteId, postId) ? "A escolha começou. As fotos aparecem aqui." : "Este post já não espera fotos."); } catch (e) { toast(errMsg(e)); } finally { setIndo(false); }
  };
  const confirmar = async () => {
    setIndo(true);
    try {
      await confirmarMaterial(postId!, fotos, temEstilo(post) ? estilo : undefined, temEstilo(post) && movimento); setEstilo(null); setMexe(null); setTroca(null); setAbre(false);
      toast(!pedeArte(post) ? "Fotos confirmadas." : prontos ? "Fotos confirmadas. A arte entrou na fila." : "Fotos confirmadas. A arte é pedida quando os textos forem aprovados.");
    } catch (e) { toast(errMsg(e)); } finally { setIndo(false); }
  };
  const situacao = valendo ? <><Check size={14} aria-hidden="true" /> {m!.agente !== undefined ? plural(m!.fotos.length, "foto escolhida no banco do cliente.", "fotos escolhidas no banco do cliente.") : `Confirmado: ${plural(m!.fotos.length, "foto", "fotos")} para a arte deste post.`}{comEstilo && ` Estilo: ${nomeDoEstilo(m!.estilo) ?? "automático"}, ${m!.movimento ? "com movimento" : "parado"}.`}{pedida && pedeArte(post) && " A arte está sendo feita com elas. Quando ela chegar em Aprovações, dá para trocar as fotos e o estilo no pedido de ajuste."}</>
    : mudou ? "As fotos mudaram depois da confirmação. Confirme de novo para valer."
    : fotos.length ? "Confira as fotos e confirme para a arte começar."
    : procurando ? <><Loader2 size={14} className="spin" aria-hidden="true" /> Procurando no banco do cliente as fotos que combinam com este post. Se preferir, escolha você.</>
    : falta ? "" : !banco.length ? <>Este cliente ainda não tem fotos no banco. Envie as da gravação de uma vez em <Link to={`/arquivos?cliente=${post.clienteId}`}>Arquivos</Link>: a escolha para cada post é automática.</>
    : prontos ? "A arte começa quando este post tiver fotos." : "Quando os textos forem aprovados, as fotos são escolhidas sozinhas no banco do cliente. Se quiser, escolha antes.";
  return (
    <div className="col fa" style={{ gap: 10 }} role="group" aria-label="Fotos da arte">
      <b>Fotos da arte{fotos.length ? ` · ${fotos.length}` : ""}</b>
      {situacao && <span className="small" role="status">{situacao}</span>}
      {falta && <div className="faixa warn" style={{ flexWrap: "nowrap" }}><Images size={15} aria-hidden="true" /><span><b>Faltou foto para este post.</b> {falta}</span></div>}
      {!!fotos.length && <div className="fa-fotos">{fotos.map((f) => <a key={f.id} href={blobUrl(f.id)} target="_blank" rel="noreferrer" title={f.nome}><img src={blobUrl(f.id)} alt={f.nome || "Foto da arte"} loading="lazy" /></a>)}</div>}
      {valendo && m!.agente && <span className="small muted">Por que estas: {m!.agente}</span>}
      {fotos.length > MAX_FOTOS && <span className="small" style={{ color: "var(--danger)" }}>Deixe até {MAX_FOTOS} fotos neste post para confirmar.</span>}
      {postId && !(pedida && pedeArte(post)) && <div className="row" style={{ gap: 6 }}>
        {prontos && pedeArte(post) && !m && !fotos.length && !procurando && !!banco.length && <button type="button" className="btn sm primary" disabled={indo} onClick={pedir}><Sparkles size={14} />{falta ? "Procurar de novo" : "Escolher automaticamente"}</button>}
        {!!banco.length && <button type="button" className="btn sm" aria-expanded={abre} onClick={() => setAbre(!abre)}><Images size={14} />{abre ? "Fechar o banco" : doBanco.length ? "Trocar fotos" : "Escolher no banco"}</button>}
      </div>}
      {abre && <EscolherFotos banco={banco} valor={doBanco} onMudar={setTroca} max={Math.max(0, MAX_FOTOS - proprias.length)} />}
      {escolheEstilo && !!postId && <><b className="small">Estilo do carrossel</b><span className="small muted">Os exemplos são de uma marca inventada. A arte sai com as cores, as letras e as fotos deste cliente.</span>
        <EscolherEstilo valor={estilo} onEscolher={setEstilo} sugerido={estiloSugerido(post.etapas.direcao.texto)} />
        <EscolherMovimento valor={movimento} onEscolher={setMexe} /></>}
      {valendo && escolheEstilo && outro && <button type="button" className="btn sm primary" style={{ alignSelf: "flex-start" }} disabled={indo} onClick={confirmar}><Check size={14} />Guardar esta escolha</button>}
      {!valendo && !!fotos.length && <button type="button" className="btn sm primary" style={{ alignSelf: "flex-start" }} disabled={indo || fotos.length > MAX_FOTOS} onClick={confirmar}><Check size={14} />Confirmar {plural(fotos.length, "foto", "fotos")}</button>}
    </div>
  );
}
