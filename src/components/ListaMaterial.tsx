// Posts com os textos aprovados que esperam as fotos, escolhidas pela equipe, para a arte começar.
import { ArrowRight, Clapperboard, Copy, FileText, Images } from "lucide-react";
import { fmtDay } from "@/lib/format";
import { textoGravacao } from "@/lib/gravacao";
import type { Arquivo, Doc, Post } from "@/lib/types";
import MaterialPost from "./MaterialPost";
import { Empty, useToast } from "./ui";

export default function ListaMaterial({ posts, arquivos, onAbrir }: { posts: Doc<Post>[]; arquivos: Doc<Arquivo>[]; onAbrir: (p: Doc<Post>) => void }) {
  const toast = useToast();
  const lista = [...posts].sort((a, b) => `${a.data ?? "9"}${a.hora ?? ""}`.localeCompare(`${b.data ?? "9"}${b.hora ?? ""}`));
  return (
    <section className="ap-grupo grava" data-tom="marca">
      <header><span aria-hidden="true"><Images size={20} /></span><div className="grow"><h2>Esperando material <i>{lista.length}</i></h2>
        <p>Estáticos e carrosséis com os textos aprovados, de todos os meses. Veja o roteiro e a direção, escolha as fotos, envie no post certo e confirme. Só então o Designer começa a arte.</p></div>
        {!!lista.length && <button className="btn" onClick={async () => { try { await navigator.clipboard.writeText(textoGravacao(lista)); toast("Lista copiada, com os roteiros."); } catch { toast("Não deu para copiar neste navegador."); } }}><Copy size={16} />Copiar lista com roteiros</button>}</header>
      {lista.map((p) => <article key={p.id} className="card">
        <div className="row"><h3 className="grow">{p.titulo || "Sem título"}</h3><span className="pill">{p.formato}</span>{p.data && <span className="pill violet">Vai ao ar em {fmtDay(p.data)}</span>}<button className="btn sm" onClick={() => onAbrir(p)}>Abrir o post<ArrowRight size={14} /></button></div>
        <div className="grid g2">
          <div className="grava-texto"><b><FileText size={14} aria-hidden="true" />Roteiro</b><div className="md" style={{ whiteSpace: "pre-wrap" }}>{p.etapas.roteiro.texto || "Sem roteiro escrito."}</div></div>
          <div className="grava-texto"><b><Clapperboard size={14} aria-hidden="true" />Direção</b><div className="md" style={{ whiteSpace: "pre-wrap" }}>{p.etapas.direcao.texto || "Sem direção escrita."}</div></div>
        </div>
        <MaterialPost postId={p.id} post={p} arquivos={arquivos} garantirSalvo={async () => p.id} />
      </article>)}
      {!lista.length && <Empty title="Nenhum post esperando material.">Quando os textos de um estático ou carrossel forem aprovados, ele aparece aqui.</Empty>}
    </section>
  );
}
