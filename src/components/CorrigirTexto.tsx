// Janela "Corrigir texto": os textos da arte de um lado, a arte mudando na hora do outro. Só o texto muda.
import { useEffect, useMemo, useRef, useState } from "react";
import { AlertTriangle, Loader2, RotateCcw } from "lucide-react";
import { blobUrl } from "@/lib/supabase";
import { recarregar } from "@/lib/db";
import { useAuth } from "@/lib/auth";
import { corrigirTexto, type Cartao } from "@/lib/fila";
import { plural } from "@/lib/format";
import { apertos, arrumarTexto, buscarArtes, cenaDaCapa, paginaDaPrevia, TAMANHO, temTextoEditavel, textosDaArte, trocarTextos, type ArteComTexto } from "@/lib/textoArte";
import type { Post } from "@/lib/types";
import { Modal, errMsg, useToast } from "./ui";

/** A arte de verdade, encolhida. A página abre sem nenhum código e só troca o corpo, para não piscar a cada letra. */
function Arte({ arte, html, cena, onAperto }: { arte: ArteComTexto; html: string; cena?: string; onAperto: (x: boolean) => void }) {
  const ref = useRef<HTMLIFrameElement>(null), caixa = useRef<HTMLDivElement>(null);
  const [w, h] = TAMANHO[arte.formato];
  const [escala, setEscala] = useState(0), [aberta, setAberta] = useState(0);
  const original = useMemo(() => paginaDaPrevia(arte.html, cena), [arte.html, cena]);
  const antes = useRef<number | null>(null), avisar = useRef(onAperto); avisar.current = onAperto;
  useEffect(() => {
    const o = new ResizeObserver(([e]) => setEscala(e.contentRect.width / w)); o.observe(caixa.current!);
    return () => o.disconnect();
  }, [w]);
  useEffect(() => { antes.current = null; }, [original]);
  useEffect(() => {
    const doc = ref.current?.contentDocument;
    if (!aberta || !doc?.body) return;
    let vale = true;
    void (async () => {
      await doc.fonts.ready;
      if (!vale) return;
      antes.current ??= apertos(doc, [w, h]); // a arte como veio, antes de qualquer troca
      doc.body.innerHTML = new DOMParser().parseFromString(paginaDaPrevia(html, cena), "text/html").body.innerHTML;
      await doc.fonts.ready;
      if (vale) avisar.current(apertos(doc, [w, h]) > antes.current);
    })();
    return () => { vale = false; };
  }, [aberta, html, cena, w, h]);
  return <div ref={caixa} className="ct-arte" style={{ aspectRatio: `${w}/${h}` }}>
    <iframe ref={ref} title={`Prévia: ${arte.nome}`} sandbox="allow-same-origin" srcDoc={original} tabIndex={-1} onLoad={() => setAberta((n) => n + 1)} style={{ width: w, height: h, transform: `scale(${escala})` }} /></div>;
}

export default function CorrigirTexto({ post, postId, cartao, capa, onClose, onEnviado }: {
  /** O post como a pessoa está vendo, com a entrega que espera aprovação, se houver. */
  post: Post; postId: string; cartao?: Cartao; /** Corrige a capa do Reels, não as artes. */ capa?: boolean; onClose: () => void; onEnviado: () => void;
}) {
  const toast = useToast(), { me } = useAuth();
  const [artes, setArtes] = useState<ArteComTexto[] | null>(null), [erro, setErro] = useState("");
  const [vendo, setVendo] = useState(0), [cena, setCena] = useState<{ pronta: boolean; url?: string }>({ pronta: !capa });
  const [novos, setNovos] = useState<Record<string, string>>({}), [aperto, setAperto] = useState<Record<string, boolean>>({}), [ocupado, setOcupado] = useState(false);
  const m = post.etapas.midia, itens = capa ? (m.capa ? [m.capa] : []) : m.itens;
  const semPagina = itens.filter((x) => !temTextoEditavel(x)).length;
  useEffect(() => {
    let vale = true;
    buscarArtes(post.clienteId, itens, cartao?.etapas.midia).then(async (l) => {
      if (!vale) return; setArtes(l);
      if (capa && l[0]) { const url = await cenaDaCapa(l[0].html, m.capa!.video); if (vale) setCena({ pronta: true, url }); }
    }).catch((e) => vale && setErro(errMsg(e)));
    return () => { vale = false; };
    // As artes são as de quando a janela abriu: o envio confere se o post ainda é o mesmo.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const lidas = useMemo(() => (artes ?? []).map((a) => ({ a, textos: textosDaArte(a.html) })), [artes]);
  const trocasDe = (x: (typeof lidas)[number]) => x.textos.flatMap((t) => { const v = novos[`${x.a.id}/${t.i}`]; return v === undefined || arrumarTexto(v) === t.texto ? [] : [{ i: t.i, de: t.texto, para: arrumarTexto(v) }]; });
  const mudancas = lidas.map(trocasDe), total = mudancas.reduce((n, l) => n + l.length, 0);
  const atual = lidas[vendo];
  const fechar = () => { if (!ocupado) onClose(); };
  const enviar = async () => {
    setOcupado(true);
    try {
      await corrigirTexto({ postId, post, cartao, capa: !!capa, artes: artes!, trocas: lidas.flatMap((x, k) => mudancas[k].map((t) => ({ arte: x.a.id, ...t }))) }, me?.id);
      toast(`Correção enviada. ${capa ? "A capa" : "A arte"} volta para Aprovações com o texto novo.`); onEnviado();
    } catch (e) { toast(errMsg(e)); setOcupado(false); } finally { recarregar("posts", "aprovacoes", "demandas"); }
  };
  const apertadas = lidas.filter((x, k) => mudancas[k].length && aperto[x.a.id]);
  return (
    <Modal size="mid" title={capa ? "Corrigir o texto da capa" : "Corrigir o texto da arte"} sub="Só o texto muda. As cores, as fotos e o lugar de cada coisa continuam iguais." onClose={fechar}
      footer={<><span className="small muted grow">{total ? `${plural(total, "texto mudou", "textos mudaram")}.` : "Nada mudou ainda."}</span><button className="btn" disabled={ocupado} onClick={fechar}>Cancelar</button><button className="btn primary" disabled={!total || ocupado} onClick={enviar}>Enviar correção</button></>}>
      {erro ? <div className="empty">Não deu para abrir os textos: {erro}</div>
        : !artes ? <div className="empty"><Loader2 size={20} className="spin" aria-hidden="true" />Abrindo os textos da arte…</div>
        : !atual ? <div className="empty">Não encontrei os textos desta arte. Ela pode ser uma imagem enviada pronta. Use “Pedir ajuste”, em Aprovações.</div>
        : <>
          {lidas.length > 1 && <div className="ct-telas" role="tablist" aria-label="Telas do carrossel">{lidas.map((x, k) => <button key={x.a.id} type="button" role="tab" aria-selected={k === vendo} title={x.a.nome} onClick={() => setVendo(k)}>
            <img src={blobUrl(x.a.id)} alt="" /><span>Tela {itens.findIndex((y) => y.id === x.a.id) + 1}</span>{!!mudancas[k].length && <i>mudou</i>}</button>)}</div>}
          {semPagina > 0 && <span className="small muted">{plural(semPagina, "imagem foi enviada pronta e não dá", "imagens foram enviadas prontas e não dão")} para corrigir aqui.</span>}
          <div className="ct-corpo">
            <div className="col" style={{ gap: 8 }}>
              {cena.pronta ? <Arte key={atual.a.id} arte={atual.a} html={trocarTextos(atual.a.html, mudancas[vendo])} cena={cena.url} onAperto={(x) => setAperto((y) => (!!y[atual.a.id] === x ? y : { ...y, [atual.a.id]: x }))} /> : <div className="empty" style={{ minHeight: 320 }}><Loader2 size={20} className="spin" aria-hidden="true" />Buscando a cena do vídeo…</div>}
              {capa && cena.pronta && !cena.url && <span className="small muted">Não deu para mostrar a cena do vídeo aqui. Ela continua na capa.</span>}
            </div>
            <div className="col" style={{ gap: 14, minWidth: 0 }}>
              {!!apertadas.length && <div className="faixa warn ct-aviso" role="status"><AlertTriangle size={14} aria-hidden="true" /><span>O texto novo parece não caber{lidas.length > 1 ? ` na ${apertadas.map((x) => `tela ${itens.findIndex((y) => y.id === x.a.id) + 1}`).join(", ")}` : ""}. Confira na imagem e, se precisar, encurte.</span></div>}
              {!atual.textos.length && <div className="empty">Esta arte não tem texto.</div>}
              {atual.textos.map((t, n) => { const k = `${atual.a.id}/${t.i}`, v = novos[k] ?? t.texto, mudou = arrumarTexto(v) !== t.texto; return (
                <div key={k} className="field"><label htmlFor={`ct-${t.i}`}>Texto {n + 1}</label>
                  <textarea id={`ct-${t.i}`} className="ta ct-texto" data-mudou={mudou} rows={Math.max(v.split("\n").length, Math.ceil(v.length / 48))} maxLength={1000} spellCheck lang="pt-BR" disabled={ocupado} value={v} onChange={(e) => setNovos((x) => ({ ...x, [k]: e.target.value }))} />
                  {mudou && <span className="row small muted" style={{ gap: 6 }}><span className="grow">{arrumarTexto(v) ? "" : "Vazio: este texto sai da arte. "}Antes: {t.texto.replace(/\n/g, " / ")}</span><button type="button" className="btn sm ghost" aria-label={`Voltar o texto ${n + 1} como era`} onClick={() => setNovos(({ [k]: _, ...x }) => x)}><RotateCcw size={13} />Voltar</button></span>}
                </div>); })}
              <span className="small muted">Para mudar cor, foto ou posição, use “Pedir ajuste”, em Aprovações.</span>
            </div>
          </div></>}
    </Modal>);
}
