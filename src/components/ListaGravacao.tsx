// Dia de gravação: todos os Reels com roteiro aprovado que ainda não têm vídeo.
import { Copy } from "lucide-react";
import { fmtDay } from "@/lib/format";
import { paraGravar, textoGravacao, useGravacoes } from "@/lib/gravacao";
import type { Arquivo, Doc, Post } from "@/lib/types";
import PastaMac from "./PastaMac";
import VideosBrutos from "./VideosBrutos";
import { Empty, useToast } from "./ui";

export default function ListaGravacao({ posts, arquivos, onAbrir }: { posts: Doc<Post>[]; arquivos: Doc<Arquivo>[]; onAbrir: (p: Doc<Post>) => void }) {
  const toast = useToast();
  const { pastas, ligado } = useGravacoes();
  const lista = posts.filter(paraGravar).sort((a, b) => `${a.data ?? "9"}${a.hora ?? ""}`.localeCompare(`${b.data ?? "9"}${b.hora ?? ""}`));
  return (
    <section className="card">
      <div className="row"><div className="grow"><h2 className="h2">Dia de gravação <span className="muted">{lista.length}</span></h2>
        <span className="small muted">Reels com roteiro aprovado que ainda não têm vídeo, de todos os meses. Grave e envie os vídeos aqui mesmo, no post de cada um.</span></div>
        {!!lista.length && <button className="btn" onClick={async () => { try { await navigator.clipboard.writeText(textoGravacao(lista)); toast("Lista copiada, com os roteiros."); } catch { toast("Não deu para copiar neste navegador."); } }}><Copy size={16} />Copiar lista com roteiros</button>}</div>
      {lista.map((p) => <article key={p.id} className="card soft" style={{ padding: 14 }}>
        <div className="row"><b className="grow" style={{ overflowWrap: "anywhere" }}>{p.titulo || "Sem título"}</b>{p.data && <span className="pill">Vai ao ar em {fmtDay(p.data)}</span>}<button className="btn sm" onClick={() => onAbrir(p)}>Abrir o post</button></div>
        <div className="grid g2">
          <div><b className="small">Roteiro</b><div className="md small" style={{ whiteSpace: "pre-wrap" }}>{p.etapas.roteiro.texto}</div></div>
          <div><b className="small">Como gravar</b><div className="md small" style={{ whiteSpace: "pre-wrap" }}>{p.etapas.direcao.texto || "Sem direção escrita."}</div></div>
        </div>
        <VideosBrutos clienteId={p.clienteId} postId={p.id} arquivos={arquivos} />
        {!!pastas[p.id]?.videos && <PastaMac g={pastas[p.id]} ligado={ligado} />}
      </article>)}
      {!lista.length && <Empty title="Nada para gravar agora.">Quando o roteiro de um Reels for aprovado, ele aparece aqui.</Empty>}
    </section>
  );
}
