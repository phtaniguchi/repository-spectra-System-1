// Dia de gravação: todos os Reels com roteiro aprovado que ainda não têm vídeo.
import { ArrowRight, Clapperboard, Copy, FileText } from "lucide-react";
import { fmtDay } from "@/lib/format";
import { paraGravar, textoGravacao, useGravacoes } from "@/lib/gravacao";
import type { Arquivo, Doc, Post } from "@/lib/types";
import MaterialBruto from "./MaterialBruto";
import PastaMac from "./PastaMac";
import { Empty, useToast } from "./ui";

export default function ListaGravacao({ posts, arquivos, onAbrir }: { posts: Doc<Post>[]; arquivos: Doc<Arquivo>[]; onAbrir: (p: Doc<Post>) => void }) {
  const toast = useToast();
  const { pastas, ligado } = useGravacoes();
  const lista = posts.filter(paraGravar).sort((a, b) => `${a.data ?? "9"}${a.hora ?? ""}`.localeCompare(`${b.data ?? "9"}${b.hora ?? ""}`));
  return (
    <section className="ap-grupo grava" data-tom="marca">
      <header><span aria-hidden="true"><Clapperboard size={20} /></span><div className="grow"><h2>Dia de gravação <i>{lista.length}</i></h2>
        <p>Reels com roteiro aprovado que ainda não têm vídeo, de todos os meses. Grave e envie os vídeos aqui mesmo, no post de cada um, ou na pasta do post em Arquivos: dá no mesmo.</p></div>
        {!!lista.length && <button className="btn" onClick={async () => { try { await navigator.clipboard.writeText(textoGravacao(lista)); toast("Lista copiada, com os roteiros."); } catch { toast("Não deu para copiar neste navegador."); } }}><Copy size={16} />Copiar lista com roteiros</button>}</header>
      {lista.map((p) => <article key={p.id} className="card">
        <div className="row"><h3 className="grow">{p.titulo || "Sem título"}</h3>{p.data && <span className="pill violet">Vai ao ar em {fmtDay(p.data)}</span>}<button className="btn sm" onClick={() => onAbrir(p)}>Abrir o post<ArrowRight size={14} /></button></div>
        <div className="grid g2">
          <div className="grava-texto"><b><FileText size={14} aria-hidden="true" />Roteiro</b><div className="md" style={{ whiteSpace: "pre-wrap" }}>{p.etapas.roteiro.texto}</div></div>
          <div className="grava-texto"><b><Clapperboard size={14} aria-hidden="true" />Como gravar</b><div className="md" style={{ whiteSpace: "pre-wrap" }}>{p.etapas.direcao.texto || "Sem direção escrita."}</div></div>
        </div>
        <MaterialBruto clienteId={p.clienteId} postId={p.id} post={p} arquivos={arquivos} />
        {!!pastas[p.id]?.videos && <PastaMac g={pastas[p.id]} ligado={ligado} />}
      </article>)}
      {!lista.length && <Empty title="Nada para gravar agora.">Quando o roteiro de um Reels for aprovado, ele aparece aqui.</Empty>}
    </section>
  );
}
