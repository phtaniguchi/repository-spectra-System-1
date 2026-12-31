import { useCallback, useEffect, useRef, useState } from "react";
import { comGancho } from "@/lib/ganchos";
import EscolherGancho from "./EscolherGancho";
import { Link } from "react-router-dom";
import { Bold, Bookmark, ChevronRight, Copy, CopyPlus, FileVideo, Inbox, Italic, Lock, MessageCircle, Send, SlidersHorizontal, Trash2, Type, Upload, X } from "lucide-react";
import { deleteDoc, getDoc, recarregar, saveDoc, uploadFile, useDocs } from "@/lib/db";
import { blobUrl } from "@/lib/supabase";
import { useAuth } from "@/lib/auth";
import { useClientes, useFila } from "@/lib/hooks";
import { comEntregaDeMidia, podeEnviar, retrato, situacaoGeral, situacoes } from "@/lib/fila";
import { fmtDateTime, plural } from "@/lib/format";
import { ETAPAS_POST, FORMATOS, REDES_POST, postStatus, resumoPortal, type Arquivo, type Doc, type EtapaKey, type Mensagem, type MidiaItem, type Post } from "@/lib/types";
import { clienteDecide, ROTULO_CLIENTE, situacaoCliente, useRespostas } from "@/lib/cliente";
import { ehImagem, passaDoLimite } from "@/lib/anexos";
import { useEnvios } from "@/lib/publicar";
import { ehArquivoDeVideo, enviarVideo, MAX_PRONTO_MB, useEnviosVideo } from "@/lib/videos";
import { semCapaVelha, situacaoCapa, videoDoReels } from "@/lib/capa";
import { temTextoEditavel } from "@/lib/textoArte";
import CorrigirTexto from "./CorrigirTexto";
import CapaReels from "./CapaReels";
import LinkPortal from "./LinkPortal";
import MaterialPost from "./MaterialPost";
import ModeloPost from "./ModeloPost";
import { semEdicaoVelha } from "@/lib/edicao";
import DirectorRequest from "./DirectorRequest";
import PublicacaoPost from "./PublicacaoPost";
import PublicarPost from "./PublicarPost";
import { CartoesEtapa, Previa, Selo } from "./PostVisual";
import { EnviosVideo } from "./EnviosVideo";
import { Avatar, Confirm, Field, Modal, errMsg, useToast } from "./ui";

function Editor({ value, onChange, label, ph }: { value: string; onChange: (v: string) => void; label: string; ph: string }) {
  const wrap = (m: string) => {
    const el = document.getElementById(`ed-${label}`) as HTMLTextAreaElement | null;
    if (!el) return;
    const { selectionStart: a, selectionEnd: b } = el;
    onChange(value.slice(0, a) + m + value.slice(a, b) + m + value.slice(b));
  };
  return (
    <div className="col" style={{ gap: 6 }}>
      <div className="row small muted" style={{ gap: 4 }}>
        <button type="button" className="btn sm icon" aria-label="Destacar texto em negrito" onClick={() => wrap("**")}><Bold size={14} /></button>
        <button type="button" className="btn sm icon" aria-label="Destacar texto em itálico" onClick={() => wrap("_")}><Italic size={14} /></button>
        Texto livre · Markdown<span className="grow" />
        <button type="button" className="btn sm" onClick={() => navigator.clipboard.writeText(value)}><Copy size={14} />Copiar</button>
      </div>
      <textarea id={`ed-${label}`} aria-label={label} className="ta" style={{ minHeight: 220 }} value={value} onChange={(e) => onChange(e.target.value)} placeholder={ph} />
      <span className="small muted">{value.length} caracteres</span>
    </div>
  );
}

export default function PostEditor({ post, onClose, onNext }: { post: Doc<Post> | Post; onClose: () => void; onNext?: () => void }) {
  const { me } = useAuth();
  const toast = useToast();
  const { ativos: clientes } = useClientes();
  const [id, setId] = useState((post as Doc<Post>).id as string | undefined);
  const [p, setP] = useState<Post>(post);
  // Como o post estava quando abriu (ou no último salvar): mostra o que a pessoa mudou aqui.
  const base = useRef<Post>(post);
  const { cartoes, demandas, posts } = useFila(p.clienteId);
  const vivo = posts.find((x) => x.id === id);
  const entregue = comEntregaDeMidia(p, id, cartoes);
  const situacao = situacoes(vivo ?? p, id, cartoes, demandas);
  const geral = situacaoGeral(situacao);
  const { respostas } = useRespostas(p.clienteId);
  const resposta = id ? respostas.get(id) : undefined;
  const doCliente = situacaoCliente(vivo ?? p, resposta);
  const podeModelo = !!vivo && (postStatus(vivo) === "Aprovado" || !!vivo.modelo);
  const capa = situacaoCapa(vivo ?? p, id, cartoes, demandas);
  const noPortal = !!vivo && clienteDecide(vivo, !!cartoes.find((c) => c.postId === id)?.entregas.length || capa.s === "fazendo");
  const mudou = (k: EtapaKey) => retrato(p, k) !== retrato(base.current, k);
  const programado = (vivo ?? p).publicacao === "Programação automática";
  const [etapa, setEtapa] = useState<EtapaKey>("tema");
  const [painel, setPainel] = useState<null | "formato" | "notas" | "replicar" | "modelo">(null);
  const [nota, setNota] = useState("");
  const [rep, setRep] = useState<string[]>([]);
  const [repMidia, setRepMidia] = useState(false);
  const [del, setDel] = useState(false);
  const [publicar, setPublicar] = useState<{ id: string; modo?: "horario" | "ja" } | null>(null);
  const [diretor, setDiretor] = useState<string | null>(null);
  const [corrigir, setCorrigir] = useState<null | "arte" | "capa">(null);
  // Estável entre as teclas digitadas: a janela devolve o foco ao primeiro campo quando esta função muda.
  const fechar = useCallback(() => { if (!publicar && !diretor && !corrigir) onClose(); }, [publicar, diretor, corrigir, onClose]);
  // Esc e clique fora fecham primeiro o painel de publicação, se estiver aberto.
  const [quando, setQuando] = useState(false);
  const recuar = useCallback(() => { if (quando) setQuando(false); else fechar(); }, [quando, fechar]);
  const { rows: envios } = useEnvios(id ?? "");
  const temEnvio = envios.some((e) => e.status !== "cancelado");
  const [arrastando, setArrastando] = useState(false);
  const { items: notas } = useDocs<Mensagem>("mensagens", [["clienteId", p.clienteId]]);
  const { items: biblioteca } = useDocs<Arquivo>("arquivos", [["clienteId", p.clienteId]]);
  const subindo = useEnviosVideo(id, true);
  // Mídia que chegou ao post com a janela aberta (arte aprovada, vídeo que terminou de subir) entra aqui sem apagar o que a pessoa mudou.
  const chegou = vivo?.etapas.midia;
  useEffect(() => {
    if (!chegou) return;
    // Arte trocada por uma versão nova: com a mídia sem mudança aqui, vale a do banco inteira, na mesma ordem.
    if (base.current.etapas.midia.itens.some((x) => temTextoEditavel(x) && !chegou.itens.some((y) => y.id === x.id))) {
      const igual = (x: Post) => retrato(x, "midia") === retrato(base.current, "midia"), trocar = (x: Post): Post => ({ ...x, etapas: { ...x.etapas, midia: { ...chegou, status: x.etapas.midia.status } } });
      if (igual(p)) { base.current = trocar(base.current); setP(trocar); return; }
    }
    // Capa aprovada com a janela aberta: entra, a não ser que a pessoa tenha trocado a capa ou o vídeo aqui.
    const antes = base.current.etapas.midia.capa?.id, nova = chegou.capa;
    if (nova && nova.id !== antes) {
      const por = (x: Post): Post => x.etapas.midia.capa?.id !== antes || !x.etapas.midia.itens.some((y) => y.id === nova.video) ? x : { ...x, etapas: { ...x.etapas, midia: { ...x.etapas.midia, capa: nova, capaId: nova.id } } };
      base.current = por(base.current); setP(por);
    }
    const novos = chegou.itens.filter((x) => !base.current.etapas.midia.itens.some((y) => y.id === x.id));
    if (!novos.length) return;
    const juntar = (x: Post): Post => ({ ...x, etapas: { ...x.etapas, midia: { ...x.etapas.midia, itens: [...semEdicaoVelha(x.etapas.midia.itens, chegou.itens, id, demandas), ...novos.filter((n) => !x.etapas.midia.itens.some((y) => y.id === n.id))] } } });
    base.current = juntar(base.current); setP(juntar);
  }, [chegou]);
  const cli = clientes.find((c) => c.id === p.clienteId);
  const comDiretor = demandas.some((d) => d.tipo === "distribuir" && !!id && d.entrada?.post_id === id && ["na_fila", "em_producao", "aguardando_cota"].includes(d.status));
  const reels = videoDoReels(p);
  // Corrigir só o texto da arte que já está no post. A que espera decisão se corrige em Aprovações.
  const podeCorrigir = !!vivo && !programado && vivo.publicacao !== "Publicado" && !entregue.entrega && situacao.midia !== "Em produção" && !mudou("midia");
  const setE = <K extends EtapaKey>(k: K, patch: Partial<Post["etapas"][K]>) => setP((x) => ({ ...x, etapas: { ...x.etapas, [k]: k === "midia" ? semCapaVelha({ ...x.etapas.midia, ...patch } as Post["etapas"]["midia"]) : { ...x.etapas[k], ...patch } } }));
  const meta = ETAPAS_POST.find((e) => e.k === etapa)!;

  /** Salva sem passar por cima do que foi decidido em Aprovações enquanto a janela estava aberta. */
  const salvar = async (fechar = true, enviar = false) => {
    if (!p.etapas.tema.texto.trim() && !p.titulo.trim()) { toast("Defina o tema do conteúdo."); setEtapa("tema"); return null; }
    try {
      const agora = id ? await getDoc<Post>("posts", id) : null;
      const naFila = cartoes.find((c) => c.postId === id && !!id)?.etapas ?? {};
      const etapas = { ...p.etapas } as Post["etapas"];
      let foram = 0;
      for (const { k } of ETAPAS_POST) {
        const alterada = !agora || mudou(k);
        const s = agora?.etapas[k].status ?? "Rascunho";
        let novo = s;
        // Mexeu no que já estava aprovado ou em ajuste: volta para Aprovações.
        if (alterada && s !== "Rascunho") novo = podeEnviar(p, k) ? "Em aprovação" : "Rascunho";
        if (enviar && s !== "Aprovado" && !(k in naFila) && podeEnviar(p, k)) novo = "Em aprovação";
        if (novo === "Em aprovação" && s !== "Em aprovação") foram++;
        Object.assign(etapas, { [k]: { ...(alterada ? p.etapas[k] : agora!.etapas[k]), status: novo } });
      }
      // Vídeo que terminou de subir ou arte aprovada enquanto a pessoa mexia na mídia: não se perde ao salvar.
      const chegaram = (agora?.etapas.midia.itens ?? []).filter((x) => ![...base.current.etapas.midia.itens, ...etapas.midia.itens].some((y) => y.id === x.id));
      if (chegaram.length) etapas.midia = { ...etapas.midia, itens: [...etapas.midia.itens, ...chegaram] };
      if (agora) etapas.midia = { ...etapas.midia, itens: semEdicaoVelha(etapas.midia.itens, agora.etapas.midia.itens, id, demandas) };
      const capaNova = agora?.etapas.midia.capa, capaAntes = base.current.etapas.midia.capa?.id;
      if (capaNova && capaNova.id !== capaAntes && etapas.midia.capa?.id === capaAntes) etapas.midia = { ...etapas.midia, capa: capaNova, capaId: capaNova.id };
      etapas.midia = semCapaVelha(etapas.midia);
      const publicacao = agora && p.publicacao === base.current.publicacao ? agora.publicacao : p.publicacao;
      const body: Post = { ...p, etapas, publicacao, titulo: p.titulo || p.etapas.tema.texto.slice(0, 80), mes: p.data?.slice(0, 7), status: agora?.status, material: agora?.material ?? null, escolha: agora?.escolha ?? null, modelo: agora?.modelo ?? null };
      body.status = resumoPortal(body);
      const novoId = await saveDoc<Post>("posts", body, id);
      base.current = body; setP(body); setId(novoId); recarregar("posts");
      toast(foram ? `Salvo. ${plural(foram, "etapa foi", "etapas foram")} para Aprovações.` : enviar ? "Salvo. Nenhuma etapa nova para enviar." : "Conteúdo salvo.");
      if (fechar) onClose();
      return novoId;
    } catch (e) { toast(errMsg(e)); return null; }
  };
  const addMidia = async (files: File[]) => {
    try {
      const novos: MidiaItem[] = [];
      for (const f of Array.from(files)) {
        // vídeo pronto que não cabe no Storage sobe em pedaços e entra na mídia quando termina
        if (ehArquivoDeVideo(f) && passaDoLimite(f)) {
          const max = MAX_PRONTO_MB[p.canal];
          if (f.size > max * 1024 * 1024) { toast(`${f.name} passa de ${max} MB, o limite do Instagram para ${p.canal === "Stories" ? "story" : "Reels"}.`); continue; }
          if (!/\.(mp4|mov)$/i.test(f.name)) { toast(`${f.name} precisa ser MP4 ou MOV.`); continue; }
          const alvo = id ?? await salvar(false); if (!alvo) return;
          const m = enviarVideo(f, p.clienteId, alvo, true); if (m) toast(m); continue;
        }
        const motivo = passaDoLimite(f); if (motivo) { toast(motivo); continue; }
        const u = await uploadFile(f); novos.push({ id: u.id, nome: u.nome, tipo: u.tipo });
        await saveDoc<Arquivo>("arquivos", { clienteId: p.clienteId, nome: u.nome, tipo: u.tipo, tamanho: u.tamanho, pasta: "Usados", assetId: u.id, em: new Date().toISOString() });
      }
      if (novos.length) setP((x) => ({ ...x, etapas: { ...x.etapas, midia: { ...x.etapas.midia, itens: [...x.etapas.midia.itens, ...novos] } } }));
    } catch (e) { toast(errMsg(e)); }
  };
  const enviarNota = async () => {
    if (!id) { toast("Salve o conteúdo primeiro para registrar mensagens internas."); return; }
    if (!nota.trim()) return;
    await saveDoc<Mensagem>("mensagens", { clienteId: p.clienteId, postId: id, texto: nota.trim(), por: me?.id ?? "", porNome: me?.nome ?? me?.email, em: new Date().toISOString() });
    setNota("");
  };
  const replicar = async () => {
    try {
      for (const cid of rep) {
        const copia: Post = { ...p, clienteId: cid, publicacao: "Não programado", status: "Rascunho", material: null, escolha: null, modelo: null,
          etapas: Object.fromEntries(ETAPAS_POST.map((e) => [e.k, { ...p.etapas[e.k], status: "Rascunho", ...(e.k !== "midia" ? {} : !repMidia ? { itens: [], capaId: undefined, capa: undefined } : p.etapas.midia.capa ? { capaId: undefined, capa: undefined } : {}) /* a capa leva a logo deste cliente */ }])) as Post["etapas"] };
        await saveDoc<Post>("posts", copia);
      }
      toast(`Replicado para ${rep.length} cliente(s) como rascunho.`); setPainel(null); setRep([]);
    } catch (e) { toast(errMsg(e)); }
  };

  // Há etapa pronta que ainda não foi para Aprovações? (mesma regra do salvar)
  const naFila = cartoes.find((c) => c.postId === id && !!id)?.etapas ?? {};
  const paraEnviar = !!(id || p.etapas.tema.texto.trim()) && ETAPAS_POST.some(({ k }) => !["Aprovado", "Em aprovação"].includes((vivo ?? p).etapas[k].status) && !(k in naFila) && podeEnviar(p, k));
  const alternar = (x: NonNullable<typeof painel>) => setPainel(painel === x ? null : x);
  const daBiblioteca = biblioteca.filter((a) => a.assetId && (!a.postId || a.postId !== id) && !p.etapas.midia.itens.some((m) => m.id === a.assetId)).slice(0, 12);

  // A janela de publicar abre por cima, fora desta (Esc fecha só a de cima).
  const janelaPublicar = publicar && <PublicarPost id={publicar.id} post={p} modoInicial={publicar.modo} onClose={() => setPublicar(null)} onPedido={() => setP((x) => ({ ...x, publicacao: "Programação automática" }))}
    onData={(d) => { base.current = { ...base.current, ...d }; setP((x) => ({ ...x, ...d })); }} />;
  const abrirPublicar = async (modo: "horario" | "ja") => { const salvo = await salvar(false); if (salvo) setPublicar({ id: salvo, modo }); };

  // O Diretor lê o post que está salvo.
  const falarComDiretor = async () => { const salvo = await salvar(false); if (salvo) setDiretor(salvo); };

  return (<>
    <Modal size="post" solto title={`${p.titulo || "Novo conteúdo"}.`} onClose={recuar}>
      <header className="post-topo">
        <Avatar name={cli?.nome} color={cli?.cor} photo={cli?.fotoId} size={40} />
        <div className="grow" style={{ flexBasis: 220 }}><span className="small muted">{cli?.nome} · {p.canal} · {p.formato}</span><h2>{p.titulo || "Novo conteúdo"}</h2></div>
        <Selo s={geral} />{doCliente && <span className={`pill ${ROTULO_CLIENTE[doCliente][1]}`}>{ROTULO_CLIENTE[doCliente][0]}</span>}
        <PublicacaoPost post={p} programado={programado} chamar={geral === "Aprovado" && (p.publicacao ?? "Não programado") === "Não programado"} aberto={quando} setAberto={setQuando} onChange={(d) => setP((x) => ({ ...x, ...d }))} onPublicar={abrirPublicar} />
        {onNext && id && <button className="btn" aria-label="Salvar e abrir o próximo conteúdo" title="Salva este e abre o próximo do calendário" onClick={async () => { if (await salvar(false)) onNext(); }}>Próximo post<ChevronRight size={16} /></button>}
        <button className="btn icon" aria-label="Fechar janela" onClick={fechar}><X size={18} /></button>
      </header>
      {programado && <div className="faixa"><Lock size={14} aria-hidden="true" /><span className="grow">A caminho das redes. Para mudar a data, cancele antes esta programação.</span><button className="btn sm" onClick={() => id && setPublicar({ id })}>Ver ou cancelar</button></div>}
      {!programado && geral === "Em aprovação" && <div className="faixa warn"><Inbox size={14} aria-hidden="true" /><span className="grow">{noPortal ? "Este post espera aprovação: a de vocês, na aba Aprovações, ou a do cliente, no portal. Vale a primeira." : "Este post tem etapas esperando decisão. Aprovar e pedir ajuste acontece na aba Aprovações."}</span>{noPortal && <LinkPortal clienteId={p.clienteId} />}<Link className="btn sm" to={`/aprovacoes?post=${id}`}>Abrir em Aprovações</Link></div>}
      {!programado && doCliente === "ajuste" && resposta?.nota && <div className="faixa warn"><MessageCircle size={14} aria-hidden="true" /><span>O cliente pediu: “{resposta.nota}”</span></div>}
      {!programado && geral === "Aprovado" && p.publicacao !== "Publicado" && !temEnvio && <div className="faixa ok">{doCliente === "aprovou" ? "Aprovado pelo cliente." : "Post aprovado."} <span className="grow">Agora escolha, no botão de publicação aqui em cima, quando ele vai para as redes.</span></div>}
      {!programado && temEnvio && <div className="faixa"><Send size={14} aria-hidden="true" /><span className="grow">Este post já tem publicação nas redes.</span><button className="btn sm" onClick={() => id && setPublicar({ id })}>Ver publicações</button></div>}

      <div className={`post-corpo ${painel ? "com-painel" : ""}`}>
        <div className="col" style={{ gap: 14 }}>
          <Previa post={entregue.post} />
          <button className="btn sm" disabled={!id && !p.etapas.tema.texto.trim()} onClick={falarComDiretor} title={id || p.etapas.tema.texto.trim() ? "Salva o post e abre o pedido" : "Defina o tema antes"}><Send size={14} />Falar com o Diretor</button>
          {comDiretor && <span className="small muted">O Diretor está com um pedido sobre este post.</span>}
        </div>

        <div className="col" style={{ gap: 18, minWidth: 0 }}>
          <CartoesEtapa valor={etapa} situacao={situacao} onChange={setEtapa} mudou={mudou} />
          <h3 style={{ fontSize: 20 }}>{meta.t}</h3>
          {etapa === "tema" && <>
            <Field label="Tema do conteúdo *"><input className="in" value={p.etapas.tema.texto} onChange={(e) => { setE("tema", { texto: e.target.value }); setP((x) => ({ ...x, titulo: e.target.value.slice(0, 80) })); }} placeholder="Qual história vamos contar?" /></Field>
            <div className="field">Links de referência
              {p.etapas.tema.refs.map((r, i) => <input key={i} className="in" aria-label={`Referência ${i + 1}`} value={r} onChange={(e) => setE("tema", { refs: p.etapas.tema.refs.map((x, j) => j === i ? e.target.value : x) })} placeholder={`Cole o ${i + 1}º link de referência…`} />)}
              <button type="button" className="btn sm" style={{ alignSelf: "flex-start" }} onClick={() => setE("tema", { refs: [...p.etapas.tema.refs, ""] })}>+ Adicionar referência</button></div>
            <Field label="Tags (separadas por vírgula)"><input className="in" value={(p.tags ?? []).join(", ")} onChange={(e) => setP({ ...p, tags: e.target.value.split(",").map((t) => t.trim()).filter(Boolean) })} placeholder="Campanha, produto, bastidores…" /></Field>
          </>}
          {etapa === "roteiro" && <EscolherGancho post={p} onEscolher={programado ? undefined : (i) => setE("roteiro", { texto: comGancho(p, i).etapas.roteiro.texto })} aviso={(vivo ?? p).etapas.roteiro.status === "Aprovado" ? "O roteiro já foi aprovado. Se trocar o começo e salvar, ele volta para Aprovações." : undefined} />}
          {etapa === "roteiro" && <Editor label="Roteiro completo" value={p.etapas.roteiro.texto} onChange={(v) => setE("roteiro", { texto: v })} ph={"Slide 1 / Cena 1 — Texto completo…\n\nSlide 2 / Cena 2 — Desenvolvimento…\n\nEncerramento / CTA…"} />}
          {etapa === "direcao" && <>
            <Editor label="Direção de gravação e fotografia" value={p.etapas.direcao.texto} onChange={(v) => setE("direcao", { texto: v })} ph={"Gravação: ambiente, enquadramento, falas e movimentos.\n\nFotografia: luz, composição, produtos e detalhes.\n\nDesign: hierarquia, estilo, cores e referências."} />
            <Field label="Direção de edição"><textarea className="ta" value={p.etapas.direcao.edicao ?? ""} onChange={(e) => setE("direcao", { edicao: e.target.value })} placeholder="Cortes, ritmo, B-roll, grafismos e sincronização com a fala." /></Field>
          </>}
          {etapa === "midia" && <>
            <MaterialPost postId={id} post={vivo ? { ...p, etapas: { ...p.etapas, roteiro: vivo.etapas.roteiro, midia: { ...p.etapas.midia, status: vivo.etapas.midia.status } }, material: vivo.material, escolha: vivo.escolha, titulo: vivo.titulo, data: vivo.data } : p} arquivos={biblioteca} demandas={demandas} garantirSalvo={() => salvar(false)} onUsar={(m) => setE("midia", { itens: [...p.etapas.midia.itens, m] })} />
            <section className="col card soft" style={{ padding: 14 }} aria-label="Material pronto deste post">
            <div className="row"><b className="grow">Material pronto{p.etapas.midia.itens.length ? ` · ${p.etapas.midia.itens.length}` : ""}</b>{podeCorrigir && !reels && p.etapas.midia.itens.some(temTextoEditavel) && <button type="button" className="btn sm" title="Troca só o texto da arte, sem refazer o resto" onClick={() => setCorrigir("arte")}><Type size={14} />Corrigir texto</button>}{!!p.etapas.midia.itens.length && !reels && <span className="small muted">Capa geral: clique em ★</span>}</div>
              <span className="small muted">{p.formato === "Reels" ? "O vídeo editado, como vai para as redes. A capa é feita com uma cena dele." : "A arte final, como vai para as redes. A do Designer entra aqui sozinha quando é aprovada."}</span>
              {entregue.entrega && entregue.entrega.tipo !== "criar_capa" && <div className="faixa warn"><Inbox size={14} aria-hidden="true" /><span className="grow">A arte do Designer chegou e já aparece na prévia ao lado. Ela entra no post quando for aprovada.</span><Link className="btn sm" to="/aprovacoes">Abrir Aprovações</Link></div>}
            <div className="row">{p.etapas.midia.itens.map((m, i) => (
              <div key={m.id} style={{ position: "relative", width: 110 }}>
                {/image/.test(m.tipo ?? "") ? <img src={blobUrl(m.id)} alt="" style={{ width: 110, height: 138, objectFit: "cover", borderRadius: 10, border: p.etapas.midia.capaId === m.id ? "3px solid var(--amber)" : undefined }} />
                  : <div className="empty" style={{ width: 110, height: 138, padding: 6 }}>{m.nome}</div>}
                <div className="row nowrap" style={{ position: "absolute", top: 4, right: 4, gap: 2 }}>
                  {!reels && <button className="btn sm icon" aria-label="Usar como capa" onClick={() => setE("midia", { capaId: m.id })}>★</button>}
                  <button className="btn sm icon" aria-label="Remover mídia" onClick={() => setE("midia", { itens: p.etapas.midia.itens.filter((_, j) => j !== i) })}><X size={12} /></button></div>
              </div>))}</div>
            {p.formato === "Reels" && p.canal !== "Stories" && (p.etapas.midia.itens.length > 1
              ? <div className="faixa warn"><Inbox size={14} aria-hidden="true" /><span>Com mais de uma mídia, este post sai como carrossel, sem capa. Para sair como Reels, deixe só o vídeo.</span></div>
              : <CapaReels sit={reels && vivo && videoDoReels(vivo)?.id === reels.id ? capa : reels ? { s: "nenhuma" } : { s: "sem_video" }} video={reels} salvo={reels && vivo && videoDoReels(vivo)?.id === reels.id ? vivo : undefined}
                  capa={p.etapas.midia.capa} onCapa={(c) => setE("midia", { capa: c, capaId: c?.id })} onTexto={podeCorrigir && p.etapas.midia.capa && temTextoEditavel(p.etapas.midia.capa) ? () => setCorrigir("capa") : undefined} />)}
            <label className={`empty solta ${arrastando ? "on" : ""}`} onDragOver={(e) => { e.preventDefault(); setArrastando(true); }} onDragLeave={() => setArrastando(false)}
              onDrop={(e) => { e.preventDefault(); setArrastando(false); void addMidia(Array.from(e.dataTransfer.files).filter((f) => /^(image|video)\//.test(f.type) || ehArquivoDeVideo(f))); }}>
              <Upload size={20} /><b>Clique ou arraste os arquivos aqui</b>{`Imagens até 25 MB e vídeos MP4 ou MOV até ${MAX_PRONTO_MB[p.canal]} MB.`}<input type="file" hidden multiple accept="image/*,video/*" onChange={(e) => { const l = Array.from(e.target.files ?? []); e.target.value = ""; void addMidia(l); }} /></label>
            {!!subindo.length && <><EnviosVideo envios={subindo} /><span className="small muted">O vídeo entra no post quando terminar. Pode continuar usando a plataforma, mas não feche esta página.</span></>}
            {!!daBiblioteca.length && <div className="col"><b className="small">Ou escolha da biblioteca do cliente</b><div className="pb-biblio">{daBiblioteca.map((a) => (
              <button key={a.id} type="button" title={a.nome} aria-label={`Usar ${a.nome} na mídia`} onClick={() => setE("midia", { itens: [...p.etapas.midia.itens, { id: a.assetId!, nome: a.nome, tipo: a.tipo }] })}>
                {ehImagem(a as never) ? <img src={blobUrl(a.assetId!)} alt="" loading="lazy" /> : <i><FileVideo size={20} aria-hidden="true" /></i>}<span>{a.nome}</span></button>))}</div></div>}
            </section>
          </>}
          {etapa === "legenda" && <Editor label="Legenda" value={p.etapas.legenda.texto} onChange={(v) => setE("legenda", { texto: v })} ph="Escreva a legenda completa, mensagem principal e chamada para ação…" />}
        </div>

        {painel && (
          <aside className="col card soft" style={{ padding: 14 }}>
            <div className="row"><b className="grow">{painel === "formato" ? "Formato e redes" : painel === "notas" ? "Notas internas do post" : painel === "modelo" ? "Modelo para os próximos" : "Replicar conteúdo"}</b><button className="btn sm icon" aria-label="Fechar painel lateral" onClick={() => setPainel(null)}><X size={14} /></button></div>
            {painel === "formato" && <>
              <Field label="Canal do conteúdo"><select className="sel" value={p.canal} onChange={(e) => setP({ ...p, canal: e.target.value as Post["canal"] })}><option>Feed</option><option>Stories</option></select></Field>
              <div className="field">Formato do conteúdo{FORMATOS.map((f) => <label key={f} className="row small"><input type="radio" name="fmt" checked={p.formato === f} onChange={() => setP({ ...p, formato: f })} />{f} <span className="muted">{f === "Estático" ? "Mídia única" : f === "Carrossel" ? "Múltiplos slides" : "Vídeo vertical"}</span></label>)}</div>
              <div className="field">Redes sociais{REDES_POST.map((r) => <label key={r} className="row small"><input type="checkbox" checked={p.redes.includes(r)} onChange={(e) => setP({ ...p, redes: e.target.checked ? [...p.redes, r] : p.redes.filter((x) => x !== r) })} />{r}</label>)}</div>
              <span className="small muted">Esta seleção define os canais do planejamento. Para publicar no Instagram e no Facebook, use o botão de publicação, no topo do post; as outras redes continuam manuais.</span>
            </>}
            {painel === "notas" && <>
              <span className="small muted">Alinhamentos da equipe. Não aparecem no portal do cliente.</span>
              {notas.filter((n) => n.postId && n.postId === id).map((n) => <div key={n.id} className="small" style={{ background: "#fff", borderRadius: 10, padding: 8 }}><b>{n.porNome}</b> · {fmtDateTime(n.em)}<div>{n.texto}</div></div>)}
              {!id && <span className="small">Salve o conteúdo primeiro para registrar mensagens internas.</span>}
              <textarea className="ta" value={nota} onChange={(e) => setNota(e.target.value)} placeholder="O que a equipe precisa saber?" /><button className="btn sm dark" onClick={enviarNota}>Enviar mensagem</button>
            </>}
            {painel === "modelo" && vivo && <ModeloPost key={vivo.modelo?.em ?? ""} post={vivo} posts={posts} cliente={cli?.nome} onPronto={() => setPainel(null)} />}
            {painel === "replicar" && <>
              <span className="small muted">Escolha os clientes que receberão uma cópia como rascunho. Aprovações e programação não são copiadas.</span>
              {clientes.map((c) => <label key={c.id} className="row small"><input type="checkbox" disabled={c.id === p.clienteId} checked={c.id === p.clienteId || rep.includes(c.id)} onChange={(e) => setRep(e.target.checked ? [...rep, c.id] : rep.filter((x) => x !== c.id))} />{c.nome}{c.id === p.clienteId && <span className="muted"> (atual)</span>}</label>)}
              <label className="row small"><input type="checkbox" checked={repMidia} onChange={(e) => setRepMidia(e.target.checked)} />Copiar também as mídias</label>
              <button className="btn sm primary" disabled={!rep.length} onClick={replicar}>Replicar ({rep.length})</button>
            </>}
          </aside>
        )}
      </div>
      <footer className="post-pe">
        <div className="pe-ferramentas" role="group" aria-label="Ferramentas do post">
          <button className="btn ghost" aria-pressed={painel === "formato"} onClick={() => alternar("formato")}><SlidersHorizontal size={17} />Formato e redes</button>
          <button className="btn ghost" title="Mensagens da equipe. O cliente não vê." aria-pressed={painel === "notas"} onClick={() => alternar("notas")}><MessageCircle size={17} />Notas internas</button>
          <button className="btn ghost" title="Copia este post para outros clientes" aria-pressed={painel === "replicar"} onClick={() => alternar("replicar")}><CopyPlus size={17} />Replicar</button>
          {podeModelo && <button className="btn ghost" title="Os próximos posts deste tipo seguem o jeito deste" aria-pressed={painel === "modelo"} onClick={() => alternar("modelo")}><Bookmark size={17} fill={vivo?.modelo ? "currentColor" : "none"} />{vivo?.modelo ? "É o modelo" : "Usar como modelo"}</button>}
          {id && <button className="btn ghost danger" aria-label="Excluir conteúdo" onClick={() => setDel(true)}><Trash2 size={17} />Excluir</button>}
        </div>
        <span className="grow" />
        <button className={`btn ${paraEnviar ? "" : "primary"}`} title="Guarda o que você mudou e fecha" onClick={() => salvar()}>Salvar conteúdo</button>
        <button className={`btn ${paraEnviar ? "primary" : ""}`} onClick={() => salvar(false, true)} disabled={!paraEnviar} title={paraEnviar ? "Salva e manda para a aba Aprovações as etapas prontas que ainda não foram" : "Nenhuma etapa nova para enviar"}><Inbox size={16} />Enviar para aprovação</button>
      </footer>
      {del && id && <Confirm danger text="Excluir este conteúdo?" yes="Excluir conteúdo" onNo={() => setDel(false)} onYes={async () => { await deleteDoc("posts", id); toast("Conteúdo excluído."); onClose(); }} />}
    </Modal>
    {janelaPublicar}
    {corrigir && vivo && <CorrigirTexto post={vivo} postId={vivo.id} capa={corrigir === "capa"} onClose={() => setCorrigir(null)} onEnviado={() => setCorrigir(null)} />}
    {diretor && <DirectorRequest clienteId={p.clienteId} post={{ id: diretor, titulo: p.titulo, temTexto: !!(p.etapas.roteiro.texto || p.etapas.legenda.texto).trim(), video: p.formato === "Reels" }} onClose={() => setDiretor(null)} />}
  </>);
}
