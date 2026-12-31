// Painel "Usar como modelo", na tela do post aprovado.
import { useState } from "react";
import { deixarDeUsar, modeloEmUso, tipoDeModelo, usarComoModelo } from "@/lib/modelo";
import { postStatus, type Doc, type Post } from "@/lib/types";
import { Field, errMsg, useToast } from "./ui";

const NOME: Record<string, [string, string]> = { Estático: ["posts estáticos", "de post estático"], Carrossel: ["carrosséis", "de carrossel"], Reels: ["Reels", "de Reels"], Stories: ["Stories", "de Stories"] };

export default function ModeloPost({ post, posts, cliente, onPronto }: { post: Doc<Post>; posts: Doc<Post>[]; cliente?: string; onPronto: () => void }) {
  const toast = useToast();
  const [nota, setNota] = useState(post.modelo?.nota ?? "");
  const [ocupado, setOcupado] = useState(false);
  const tipo = tipoDeModelo(post), [varios, um] = NOME[tipo], atual = modeloEmUso(posts, tipo);
  const outro = atual && atual.id !== post.id ? atual : undefined;
  const fazer = async (f: () => Promise<void>, msg: string) => {
    setOcupado(true);
    try { await f(); toast(msg); onPronto(); } catch (e) { toast(errMsg(e)); } finally { setOcupado(false); }
  };
  return <>
    <span className="small">{post.modelo ? "Este é o modelo" : "Gostou deste post? Ele pode virar o modelo"} {um}{cliente ? ` de ${cliente}` : ""}.</span>
    <span className="small muted">Os próximos {varios} seguem {tipo === "Reels" ? "o jeito do roteiro, da legenda e da capa" : tipo === "Stories" ? "o jeito do texto e o visual da arte" : "o jeito do texto e da legenda e o visual da arte"}. O assunto, as frases e as fotos são sempre novos.{tipo === "Reels" && " A edição do vídeo continua no jeito de editar do cliente."}</span>
    {post.modelo && postStatus(post) !== "Aprovado" && <span className="small" style={{ background: "#fff", borderRadius: 10, padding: 8 }}>Este post está com etapa por aprovar. Até lá, os próximos não seguem o modelo.</span>}
    {outro && <span className="small" style={{ background: "#fff", borderRadius: 10, padding: 8 }}>Hoje o modelo é <b>{outro.titulo || "outro post"}</b>. Este entra no lugar dele.</span>}
    <Field label="O que os próximos devem repetir? (opcional)"><textarea className="ta" maxLength={600} value={nota} onChange={(e) => setNota(e.target.value)} placeholder="Ex.: o título grande em cima e a legenda curta." /></Field>
    {post.modelo ? <>
      <button className="btn sm dark" disabled={ocupado || nota.trim() === (post.modelo.nota ?? "")} onClick={() => fazer(() => usarComoModelo(post, nota, posts), "Recado do modelo salvo.")}>Salvar recado</button>
      <button className="btn sm" disabled={ocupado} onClick={() => fazer(() => deixarDeUsar(post.id), "Este post deixou de ser modelo.")}>Deixar de usar</button>
    </> : <button className="btn sm primary" disabled={ocupado} onClick={() => fazer(() => usarComoModelo(post, nota, posts), `Pronto. Os próximos ${varios} seguem este jeito.`)}>Confirmar</button>}
    <span className="small muted">Vale para o que for pedido daqui em diante. O que já está pronto não muda.</span>
  </>;
}
