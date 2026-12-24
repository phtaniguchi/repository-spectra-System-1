import { Check, Lock } from "lucide-react";
import { Link } from "react-router-dom";
import type { LucideIcon } from "lucide-react";
import type { ReactNode, Ref } from "react";

/** Cabeçalho das etapas do Onboarding: ícone com a cor da etapa, situação, título e ações. A cor vem de `data-etapa` na seção. */
export function EtapaTopo({ icone: Icone, n, situacao, ok, titulo, children, acoes }: { icone: LucideIcon; n: string; situacao: string; ok?: boolean; titulo: string; children: ReactNode; acoes?: ReactNode }) {
  return (
    <header className="et-topo">
      <span className="et-ic" aria-hidden="true"><Icone size={24} />{ok && <i><Check size={11} strokeWidth={3.5} /></i>}</span>
      <div className="et-tit"><p className="eb">ETAPA {n} · {situacao}</p><h2>{titulo}</h2><p>{children}</p></div>
      {acoes && <div className="et-acoes">{acoes}</div>}
    </header>
  );
}

/** Título de um quadro dentro da etapa. */
export function QuadroTitulo({ icone: Icone, titulo, children, acao }: { icone: LucideIcon; titulo: ReactNode; children?: ReactNode; acao?: ReactNode }) {
  return <div className="quadro-tit"><span aria-hidden="true"><Icone size={17} /></span><div><b>{titulo}</b>{children && <small>{children}</small>}</div>{acao}</div>;
}

/** Etapa que ainda não abriu: diz qual falta e leva até ela. */
export function EtapaBloqueada({ refEl, id, n, titulo, falta, depoisDe, to }: { refEl: Ref<HTMLElement>; id: string; n: string; titulo: string; falta?: { k: string; n: string }; depoisDe?: string; to: string }) {
  return (
    <section className="card etapa-on travada" data-etapa={n} id={id} ref={refEl}>
      <EtapaTopo icone={Lock} n={n} situacao="BLOQUEADA" titulo={titulo} acoes={falta && <Link className="btn" to={to}>Ir para a etapa {falta.k}</Link>}>
        {falta && (depoisDe === falta.k ? `Abre quando a etapa ${falta.k}, ${falta.n}, for concluída.` : `Abre depois da etapa ${depoisDe}. Agora falta concluir a etapa ${falta.k}, ${falta.n}.`)}</EtapaTopo>
    </section>
  );
}
