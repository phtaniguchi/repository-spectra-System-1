// Peças visuais do post, usadas na tela do post e na aba de Aprovações.
import { useEffect, useState, type ReactNode } from "react";
import { CalendarDays, Check, ChevronLeft, ChevronRight, Clapperboard, FileText, Hourglass, Image, Lightbulb, MessageSquareText, Pencil, Sparkles, Circle } from "lucide-react";
import { blobUrl } from "@/lib/supabase";
import { SITUACAO, type Situacao } from "@/lib/fila";
import { ETAPAS_POST, type EtapaKey, type Post } from "@/lib/types";

export const ICONE_ETAPA: Record<EtapaKey, typeof Image> = { tema: Lightbulb, roteiro: FileText, direcao: Clapperboard, midia: Image, legenda: MessageSquareText };
export const SINAL: Record<Situacao, typeof Image> = { Aprovado: Check, "Em aprovação": Hourglass, "Em produção": Sparkles, "Em ajuste": Pencil, "A fazer": Circle };

export function Selo({ s, children }: { s: Situacao; children?: ReactNode }) {
  const I = SINAL[s];
  return <span className={`pill ${SITUACAO[s].pill}`}><I size={11} aria-hidden="true" />{children ?? s}</span>;
}

/** Os cinco cartões de etapa, cada um com a sua situação. */
export function CartoesEtapa({ valor, situacao, onChange, mudou }: { valor: EtapaKey; situacao: Record<EtapaKey, Situacao>; onChange: (k: EtapaKey) => void; mudou?: (k: EtapaKey) => boolean }) {
  return (
    <div className="etapas" role="tablist" aria-label="Etapas do post">
      {ETAPAS_POST.map((e) => { const I = ICONE_ETAPA[e.k]; return (
        <button key={e.k} type="button" role="tab" aria-selected={valor === e.k} className="etapa" data-s={situacao[e.k]} onClick={() => onChange(e.k)}>
          <span className="etapa-ic"><I size={17} aria-hidden="true" /></span>
          <b>{e.n}{mudou?.(e.k) && <span title="Mudança ainda não salva" style={{ color: "var(--violet)" }}> •</span>}</b>
          <Selo s={situacao[e.k]} />
        </button>); })}
    </div>
  );
}

/** A arte grande, como no feed. Carrossel passa com as setas; vídeo toca aqui mesmo. */
export function Previa({ post }: { post: Post }) {
  const { itens, capaId } = post.etapas.midia;
  const [i, setI] = useState(0);
  const chave = itens.map((m) => m.id).join();
  useEffect(() => setI(0), [chave]);
  const m = itens[Math.min(i, itens.length - 1)];
  const video = m && (/^video\//.test(m.tipo ?? "") || /\.(mp4|mov|m4v)$/i.test(m.id));
  const emPe = post.canal === "Stories" || post.formato === "Reels";
  return (
    <figure className="previa" style={{ aspectRatio: emPe ? "9/16" : "4/5" }}>
      {!m ? <div className="previa-vazia"><span className="etapa-ic" style={{ width: 54, height: 54 }}><Image size={24} aria-hidden="true" /></span><b>{post.titulo || "Post sem título"}</b><span className="small">A arte aparece aqui quando ficar pronta.</span></div>
        : m.video ? <video key={m.video} src={blobUrl(m.video)} controls loop playsInline preload="metadata" poster={blobUrl(m.id)} aria-label={`${m.nome || "Tela do carrossel"}, com movimento`} />
        : video ? <video key={m.id} src={blobUrl(m.id)} controls preload="metadata" poster={capaId && capaId !== m.id ? blobUrl(capaId) : undefined} aria-label={m.nome || "Vídeo do post"} />
        : <a href={blobUrl(m.id)} target="_blank" rel="noreferrer" title="Abrir em tamanho real"><img src={blobUrl(m.id)} alt={m.nome || "Arte do post"} /></a>}
      {itens.length > 1 && <>
        <button type="button" className="previa-seta" style={{ left: 10 }} aria-label="Mídia anterior" disabled={i === 0} onClick={() => setI(i - 1)}><ChevronLeft size={18} /></button>
        <button type="button" className="previa-seta" style={{ right: 10 }} aria-label="Próxima mídia" disabled={i >= itens.length - 1} onClick={() => setI(i + 1)}><ChevronRight size={18} /></button>
        <figcaption>{i + 1}/{itens.length}</figcaption></>}
    </figure>
  );
}

export const dataCurta = (p: Post) => (p.data ? `${p.data.slice(8)}/${p.data.slice(5, 7)}/${p.data.slice(0, 4)}${p.hora ? ` às ${p.hora}` : ""}` : "Sem data");
export const PilulaData = ({ p }: { p: Post }) => <span className="pilula-data"><CalendarDays size={14} aria-hidden="true" />{dataCurta(p)}</span>;
export const capaDoPost = (p: Post) => p.etapas.midia.capaId ?? p.etapas.midia.itens.find((m) => /image/.test(m.tipo ?? ""))?.id;
