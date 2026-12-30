// Os três começos do mesmo Reels: a equipe marca um, e ele entra no alto do roteiro.
import { Check } from "lucide-react";
import { ganchoAtual, ganchosDoPost } from "@/lib/ganchos";
import type { Post } from "@/lib/types";

export default function EscolherGancho({ post, onEscolher, aviso }: { post: Post; /** Sem isto, só mostra. */ onEscolher?: (i: number) => void; aviso?: string }) {
  const opcoes = ganchosDoPost(post), atual = ganchoAtual(post);
  if (!opcoes.length) return null;
  return (
    <section className="gc" aria-label="Começo do vídeo">
      <div><b>Como o vídeo começa?</b><br /><span className="small muted">{onEscolher ? "Escolha um antes de gravar. Ele entra no alto do roteiro, e o resto do vídeo fica igual." : "O começo marcado é o que está no roteiro."}</span></div>
      <div className="gc-grade" role="group" aria-label="Começos">{opcoes.map((g, i) => (
        <button key={i} type="button" className="gc-b" aria-pressed={i === atual} disabled={!onEscolher} onClick={() => i !== atual && onEscolher?.(i)}>
          <span className="gc-topo"><span className="gc-n" aria-hidden="true">{i === atual ? <Check size={14} /> : i + 1}</span><span className="grow">{g.jeito ?? `Começo ${i + 1}`}</span>{i === 0 && <span className="pill violet">Sugestão</span>}</span>
          <strong>“{g.fala}”</strong>
          {g.cena && <span className="small"><b>Aparece:</b> {g.cena}</span>}
          {g.tela && <span className="small"><b>Na tela:</b> {g.tela}</span>}
        </button>))}</div>
      {atual < 0 && <span className="small muted">O começo do roteiro foi mudado à mão. Ao marcar um destes, ele entra no lugar.</span>}
      {aviso && <span className="small muted">{aviso}</span>}
    </section>);
}
