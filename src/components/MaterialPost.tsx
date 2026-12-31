// Material de um post: o que foi gravado para o Reels, ou as fotos que vão para a arte. Tudo fica em Arquivos, na pasta do post.
import { Link } from "react-router-dom";
import { plural } from "@/lib/format";
import { useGravacoes } from "@/lib/gravacao";
import { pastaDoPost, prontoAprovado } from "@/lib/material";
import type { Arquivo, Demanda, Doc, MidiaItem, Post } from "@/lib/types";
import EdicaoReels from "./EdicaoReels";
import FotosDaArte from "./FotosDaArte";
import MaterialBruto from "./MaterialBruto";
import PastaMac from "./PastaMac";

export default function MaterialPost({ postId, post, arquivos, demandas, garantirSalvo, onUsar }: {
  postId?: string; post: Post; arquivos: Doc<Arquivo>[]; demandas: Demanda[]; garantirSalvo: () => Promise<string | null>; onUsar?: (m: MidiaItem) => void;
}) {
  const { pastas, ligado } = useGravacoes();
  const video = post.formato === "Reels";
  if (postId && prontoAprovado(post)) {
    const n = arquivos.filter((a) => a.postId === postId && !a.pastaFixa).length;
    return n ? <p className="small muted" role="note" style={{ margin: 0 }}>O material bruto ({plural(n, "arquivo", "arquivos")}) está em Arquivos, na pasta <Link to={`/arquivos?cliente=${post.clienteId}&post=${postId}`}>{pastaDoPost(post)}</Link>.</p> : null;
  }
  return (
    <section className="col card soft" style={{ padding: 14 }} aria-label="Material deste post">
      {!video && <FotosDaArte post={post} postId={postId} arquivos={arquivos} demandas={demandas} />}
      <MaterialBruto clienteId={post.clienteId} postId={postId} post={post} arquivos={arquivos} garantirSalvo={garantirSalvo} onUsar={onUsar}
        nota={video ? "O que foi gravado para este Reels. Não vai para as redes nem para o portal enquanto você não puser na mídia." : "Só se este post precisa de uma foto própria. As fotos da gravação vão todas de uma vez para Arquivos."} />
      {video && <>{postId && !!pastas[postId]?.videos && <PastaMac g={pastas[postId]} ligado={ligado} />}
        {postId && post.canal !== "Stories" && <EdicaoReels post={post} postId={postId} arquivos={arquivos} />}</>}
    </section>
  );
}
