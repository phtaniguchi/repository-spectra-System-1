import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { AlignCenter, Check, Download, FileText, FolderOpen, Image, Images, LayoutGrid, Link2, MessageCircleHeart, Palette, Plus, Send, Shapes, ShieldCheck, Sparkles, Star, Trash2, Type, Upload, X } from "lucide-react";
import { recarregar, saveDoc, uploadFile, useDocs } from "@/lib/db";
import { useEtapa } from "@/lib/etapa";
import { enderecoEtapa } from "@/lib/metrics";
import { blobUrl } from "@/lib/supabase";
import { useAprovacoes } from "@/lib/hooks";
import { fmtDateTime } from "@/lib/format";
import { pedirKitVisual, useMacs } from "@/lib/especialistas";
import type { AgentOutput } from "@/lib/agents";
import type { Arquivo, KitVisual, MidiaItem } from "@/lib/types";
import { EtapaBloqueada, EtapaTopo, QuadroTitulo } from "@/components/Etapa";
import { Empty, Field, errMsg, useToast } from "@/components/ui";
import { useCliente, useEtapaDaTrilha } from "./ClientLayout";

const USOS = ["Distorcer ou esticar o logo", "Aplicar o logo sobre fundo sem contraste", "Trocar as cores oficiais do logo", "Adicionar sombras, contornos ou efeitos",
  "Rotacionar ou inclinar o logo", "Usar fontes fora do sistema tipográfico", "Reduzir abaixo do tamanho mínimo", "Invadir a área de proteção"];
const SUBS = ["Direção", "Cores", "Tipografia", "Logo e elementos", "Composição", "Usos incorretos", "Propostas da IA"] as const;

const MODOS = [["Criar do zero", "Os arquivos que já existem viram só pista."], ["Evoluir identidade atual", "Parte do que já existe e melhora."], ["Preservar identidade atual", "Copia fielmente o que já existe."]] as const;

/** A paleta em uma faixa, com cada cor ocupando a sua proporção. */
function Paleta({ cores, mini }: { cores: KitVisual["cores"]; mini?: boolean }) {
  return <div className={`paleta ${mini ? "mini" : ""}`} aria-hidden="true">{(cores ?? []).map((x, i) => <i key={i} style={{ background: x.hex, flex: Math.max(x.proporcao ?? 0, 4) }} />)}</div>;
}

/** Miniatura de arquivo (imagem ou PDF) com ações. */
function Miniatura({ m, children }: { m: MidiaItem; children?: React.ReactNode }) {
  const img = /image/.test(m.tipo ?? "");
  return (
    <div className="col" style={{ width: 120, gap: 4 }}>
      <a href={blobUrl(m.id)} target="_blank" rel="noreferrer" title={m.nome} style={{ display: "grid", placeItems: "center", width: 120, height: 96, borderRadius: 10, background: "#fff", border: "1px solid var(--line)", overflow: "hidden" }}>
        {img ? <img src={blobUrl(m.id)} alt={m.nome ?? ""} style={{ maxWidth: "100%", maxHeight: "100%", objectFit: "contain" }} /> : <FileText size={28} color="var(--muted)" />}
      </a>
      <span className="small muted" style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{m.nome}</span>
      <div className="row" style={{ gap: 4 }}>{children}</div>
    </div>
  );
}

/** Etapa 05 do Onboarding: o kit visual da marca (#visual). */
export default function Visual() {
  const { cliente: c } = useCliente();
  const toast = useToast();
  const { items, loading } = useDocs<KitVisual>("kits_visuais", [["clienteId", c.id]]);
  const { items: arquivos } = useDocs<Arquivo>("arquivos", [["clienteId", c.id]]);
  const { rows: aprov } = useAprovacoes();
  const doc = items[0];
  const etapa = useEtapaDaTrilha("05");
  const { ref, aberto, setAberto } = useEtapa("visual", loading || etapa.carregando, etapa.agora, etapa.liberada);
  const [k, setK] = useState<KitVisual>({ clienteId: c.id, usosIncorretos: USOS, cores: [], fontes: [] });
  const [sub, setSub] = useState<(typeof SUBS)[number]>("Direção");
  const [dirty, setDirty] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [novoLink, setNovoLink] = useState("");
  const { prontos, online } = useMacs();
  const designerPronto = prontos.has("designer");
  useEffect(() => { if (doc && !dirty) setK({ usosIncorretos: USOS, cores: [], fontes: [], ...doc }); }, [doc]); // eslint-disable-line react-hooks/exhaustive-deps
  const set = <K extends keyof KitVisual>(key: K, v: KitVisual[K]) => { setK((x) => ({ ...x, [key]: v })); setDirty(true); };
  const propostas = aprov.filter((a) => a.cliente_id === c.id && a.agente_id === "designer" && a.tipo !== "criar_arte");

  const secoes = [!!(k.essencia || k.tom), !!k.cores?.length, !!k.fontes?.length, !!(k.logoId || k.conceitoLogo), !!(k.grade || k.modelos), !!k.usosIncorretos?.length, propostas.some((p) => p.status === "aprovado")];
  const pronto = secoes.filter(Boolean).length;
  const gravar = async (kk: KitVisual) => { await saveDoc<KitVisual>("kits_visuais", { ...kk, clienteId: c.id }, doc?.id ?? `${c.id}-kit`); setK(kk); setDirty(false); recarregar("kits_visuais"); };
  const salvar = async () => { try { await gravar(k); toast("Kit salvo."); } catch (e) { toast(errMsg(e)); } };
  const avisoPedido = (novo: boolean) => novo ? (online.length ? "O Diretor repassou ao Designer. O kit chega na fila de aprovação em alguns minutos." : "Pedido na fila. O Designer começa quando o Mac do Pedro ligar.")
    : "Já existe um pedido de kit na fila: ele vai usar o que está salvo agora.";
  /** Salva o kit (o Designer lê o que está salvo) e pede o kit ao Designer do Mac. */
  const pedirKit = async (motivo: string, foco?: "logo" | "elementos") => {
    try { await gravar(k); toast(avisoPedido(await pedirKitVisual(c.id, c.nome, motivo, foco))); } catch (e) { toast(errMsg(e)); }
  };
  /** Arquivos oficiais da marca: vão para Arquivos (pasta Marca), entram no kit e já pedem a análise. */
  const enviarMarca = async (files: FileList | null) => {
    if (!files?.length) return;
    setEnviando(true);
    try {
      const novos: MidiaItem[] = [];
      for (const f of Array.from(files)) {
        const u = await uploadFile(f);
        novos.push({ id: u.id, nome: u.nome, tipo: u.tipo });
        await saveDoc<Arquivo>("arquivos", { clienteId: c.id, nome: u.nome, tipo: u.tipo, tamanho: u.tamanho, pasta: "Marca", assetId: u.id, em: new Date().toISOString() });
      }
      await gravar({ ...k, arquivosMarca: [...(k.arquivosMarca ?? []), ...novos] });
      const novo = await pedirKitVisual(c.id, c.nome, "Arquivos da marca enviados: analise-os e preencha o kit visual conforme o modo escolhido.");
      toast(`${novos.length} arquivo(s) da marca enviados. ${novo ? "O Designer vai analisar e preencher o kit (depois da sua aprovação)." : "O pedido de análise que já está na fila vai usá-los."}`);
    } catch (e) { toast(errMsg(e)); } finally { setEnviando(false); }
  };
  const enviarRefs = async (files: FileList | null) => {
    if (!files?.length) return;
    try {
      const novos: MidiaItem[] = [];
      for (const f of Array.from(files)) { const u = await uploadFile(f); novos.push({ id: u.id, nome: u.nome, tipo: u.tipo }); }
      set("refsArquivos", [...(k.refsArquivos ?? []), ...novos]); toast("Referências adicionadas. Salve o kit.");
    } catch (e) { toast(errMsg(e)); }
  };
  const addLink = () => {
    const links = novoLink.split(/\s+/).map((x) => x.trim()).filter((x) => /^https?:\/\/\S+\.\S+/.test(x));
    if (!links.length) { toast("Cole um endereço completo, começando com https://"); return; }
    set("refsLinks", [...new Set([...(k.refsLinks ?? []), ...links])].slice(0, 12)); setNovoLink("");
  };
  const imagensMarca = (k.arquivosMarca ?? []).filter((a) => /image/.test(a.tipo ?? ""));
  const baixar = (nome: string, conteudo: string, tipo: string) => { const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([conteudo], { type: tipo })); a.download = nome; a.click(); };
  const guia = () => baixar(`${c.nome} - Guia de marca.md`, [`# Guia de marca — ${c.nome}`, `## Direção\n${k.modo ?? ""}\n\nEssência: ${k.essencia ?? ""}\nPersonalidade: ${k.personalidade ?? ""}\nPosicionamento: ${k.posicionamento ?? ""}\nTom de voz: ${k.tom ?? ""}\nLinguagem: ${k.linguagem ?? ""}`,
    `## Cores\n${(k.cores ?? []).map((x) => `- ${x.nome ?? ""} ${x.hex} (${x.proporcao ?? 0}%)`).join("\n")}\n${k.hierarquiaCores ?? ""}`, `## Tipografia\n${(k.fontes ?? []).map((f) => `- ${f.familia} ${f.pesos ?? ""} — ${f.uso ?? ""}`).join("\n")}\n${k.escala ?? ""}`,
    `## Logo\n${k.conceitoLogo ?? ""}\nVersões: ${k.versoes ?? ""}\nÁrea de proteção: ${k.protecao ?? ""}\nTamanho mínimo: ${k.tamanhoMin ?? ""}`, `## Elementos e imagem\n${k.elementos ?? ""}\n${k.fotografia ?? ""}`,
    `## Composição\n${k.grade ?? ""}\n${k.alinhamento ?? ""}\n${k.quebras ?? ""}\n${k.modelos ?? ""}`, `## Usos incorretos\n${(k.usosIncorretos ?? []).map((u) => `- ${u}`).join("\n")}\n${k.observacoes ?? ""}`].join("\n\n"), "text/markdown");
  const ta = (key: keyof KitVisual, label: string, ph = "") => <Field label={label}><textarea className="ta" value={(k[key] as string) ?? ""} onChange={(e) => set(key, e.target.value as never)} placeholder={ph} /></Field>;
  const upload = async (f: File | undefined, onUp: (id: string) => void) => { if (!f) return; try { const u = await uploadFile(f); onUp(u.id); toast("Arquivo enviado."); } catch (e) { toast(errMsg(e)); } };

  const somaCores = (k.cores ?? []).reduce((s, x) => s + (x.proporcao ?? 0), 0);

  if (!etapa.liberada) return <EtapaBloqueada refEl={ref} id="visual" n="05" titulo="Identidade e padrão visual" falta={etapa.falta} depoisDe={etapa.depoisDe} to={enderecoEtapa(c.id, etapa.falta?.k ?? "")} />;

  return (
    <section className="card etapa-on" data-etapa="05" id="visual" ref={ref}>
      <EtapaTopo icone={Palette} n="05" ok={etapa.ok} situacao={etapa.ok ? "CONCLUÍDA" : "EM ANDAMENTO"} titulo="Identidade e padrão visual" acoes={<>
        {aberto !== null && <button className="btn" aria-expanded={aberto} aria-controls="visual-campos" onClick={() => setAberto(!aberto)}>{aberto ? "Recolher" : "Ver e editar"}</button>}
        {aberto && <button className="btn dark" onClick={salvar}>Salvar kit</button>}</>}>
        {loading ? "Carregando…" : doc ? `Kit de marca com ${pronto} de 7 seções preenchidas.${etapa.ok ? "" : " A etapa conclui com cores, fontes e logo."}` : "O kit de marca ainda não foi criado."}</EtapaTopo>

      {aberto === false && !!(k.cores?.length || k.fontes?.length || k.logoId) && <div className="et-resumo">
        {k.logoId && <img src={blobUrl(k.logoId)} alt="Logo atual" style={{ height: 36, maxWidth: 110, objectFit: "contain" }} />}
        {!!k.cores?.length && <Paleta cores={k.cores} mini />}
        {(k.fontes ?? []).filter((f) => f.familia).slice(0, 3).map((f) => <span key={f.familia} className="et-etiqueta" style={{ fontFamily: f.familia }}>{f.familia}</span>)}</div>}

      {aberto && <div id="visual-campos" className="et-corpo">
      <div className="marca-previa">
        <div className="marca-logo">{k.logoId ? <img src={blobUrl(k.logoId)} alt="Logo atual" /> : <><Image size={26} aria-hidden="true" />Sem logo marcado</>}</div>
        <div>{k.cores?.length ? <><Paleta cores={k.cores} /><div className="paleta-nomes">{k.cores.map((x, i) => <span key={i}><b>{x.nome || x.hex}</b> {x.proporcao ? `${x.proporcao}%` : ""}</span>)}</div></> : <span className="small muted">As cores da marca aparecem aqui.</span>}
          <div style={{ marginTop: "auto" }}><div className="kit-passos" aria-hidden="true">{secoes.map((ok, i) => <i key={i} data-ok={ok} />)}</div></div>
          <div className="row" style={{ gap: 8 }}><span className="small" style={{ flex: "1 1 140px" }}><b>{pronto} de 7</b> seções preenchidas</span>
            <button className="btn sm" onClick={guia}><Download size={14} />Baixar guia</button>
            <button className="btn sm ghost" onClick={() => baixar(`${c.nome} - kit.json`, JSON.stringify(k, null, 2), "application/json")}>Dados do kit (JSON)</button></div></div>
        <div>{(k.fontes ?? []).some((f) => f.familia) ? k.fontes!.filter((f) => f.familia).slice(0, 3).map((f, i) => <div key={i} className="marca-fonte" style={{ fontFamily: f.familia }}>{f.familia}<small>{[f.uso, f.pesos].filter(Boolean).join(" · ")}</small></div>) : <span className="small muted">As fontes da marca aparecem aqui.</span>}</div>
      </div>

      <div className="quadro cor">
        <QuadroTitulo icone={Sparkles} titulo="Criar e refinar: uma identidade com a história do cliente">O Designer do Mac usa cadastro, briefing, análise, cérebro da marca, este direcionamento, os arquivos da marca e as referências (só como direção). O kit é preenchido depois da sua aprovação na <Link to="/aprovacoes">fila</Link>.</QuadroTitulo>
        <Field label="Direcionamento para o Designer" hint="Fica salvo no kit e é lido a cada pedido.">
          <textarea className="ta" value={k.direcionamento ?? ""} onChange={(e) => set("direcionamento", e.target.value)} placeholder="Ex.: mantenha o logo atual, direção mais acolhedora, ajuste a cor de destaque…" /></Field>
        <div className="et-linha" style={{ alignItems: "center" }}><button className="btn primary" onClick={() => pedirKit("Criar o kit visual completo seguindo o modo, o direcionamento, os arquivos da marca e as referências.")}><Send size={16} />Gerar kit visual com o Designer</button>
          <span className="small" style={{ flex: "1 1 240px" }}>Roda com a assinatura do Claude no Mac do Pedro (sem crédito pago). O pedido salva o kit antes.</span>
          {!designerPronto && <span className="pill warn" style={{ whiteSpace: "normal" }}>{online.length ? "O Designer não está pronto no Mac." : "Mac do Pedro desligado: o pedido fica na fila."}</span>}</div>
      </div>

      <div className="abas" role="tablist" aria-label="Seções do kit">{SUBS.map((s, i) => <button key={s} type="button" role="tab" aria-selected={sub === s} onClick={() => setSub(s)}>{s}{secoes[i] && <i className="feito" title="Preenchida"><Check size={12} strokeWidth={3} aria-hidden="true" /></i>}</button>)}</div>

      {sub === "Direção" && <div className="col" style={{ gap: 16 }}>
        <fieldset className="modos"><legend>Como vamos trabalhar a marca?</legend>
          {MODOS.map(([m, d]) => <label key={m}>{m}<small>{d}</small><input type="radio" name={`modo-${c.id}`} checked={(k.modo ?? "Criar do zero") === m} onChange={() => set("modo", m as KitVisual["modo"])} /></label>)}</fieldset>
        <div className="grid g2" style={{ alignItems: "start" }}>
        <div className="col" style={{ gap: 14 }}>
          <div className="quadro">
            <QuadroTitulo icone={FolderOpen} titulo="Arquivos da marca existentes">Logo, manual ou kit de marca que o cliente já tem (imagem, SVG ou PDF). Ao enviar, o Designer analisa e preenche o kit; você aprova na fila.</QuadroTitulo>
            {(k.arquivosMarca ?? []).length ? <div className="row" style={{ alignItems: "flex-start" }}>{(k.arquivosMarca ?? []).map((m) => (
              <Miniatura key={m.id} m={m}>
                {/image/.test(m.tipo ?? "") && <button className={`btn sm ${k.logoId === m.id ? "amber" : ""}`} aria-pressed={k.logoId === m.id} onClick={() => set("logoId", k.logoId === m.id ? undefined : m.id)}><Star size={12} />{k.logoId === m.id ? "Logo" : "É o logo"}</button>}
                <button className="btn sm icon" aria-label={`Tirar ${m.nome} do kit`} onClick={() => set("arquivosMarca", (k.arquivosMarca ?? []).filter((x) => x.id !== m.id))}><X size={12} /></button>
              </Miniatura>))}</div> : null}
            <label className="btn" style={{ cursor: "pointer", borderStyle: "dashed", alignSelf: "flex-start" }}><Upload size={16} />{enviando ? "Enviando…" : "Enviar arquivos da marca"}
              <input type="file" hidden multiple accept="image/*,.svg,application/pdf" disabled={enviando} onChange={(e) => { enviarMarca(e.target.files); e.target.value = ""; }} /></label>
          </div>

          <div className="quadro">
            <QuadroTitulo icone={Images} titulo="Referências">Servem só de direção (clima, contraste, estilo). O Designer nunca copia logo, paleta ou layout de uma referência.</QuadroTitulo>
            {ta("referencias", "Referências e preferências", "Marcas, estilos e o que agrada nelas.")}
            <div className="et-linha">
              <input className="in" style={{ flex: "1 1 200px", width: 0 }} aria-label="Link de referência" placeholder="Cole um link (site, Behance, Pinterest…)" value={novoLink} onChange={(e) => setNovoLink(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") addLink(); }} />
              <button className="btn" onClick={addLink}><Link2 size={16} />Adicionar link</button></div>
            {(k.refsLinks ?? []).map((l) => (
              <div key={l} className="row nowrap small"><Link2 size={14} color="var(--muted)" /><a className="grow" href={l} target="_blank" rel="noreferrer" style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{l}</a>
                <button className="btn sm icon" aria-label="Remover link" onClick={() => set("refsLinks", (k.refsLinks ?? []).filter((x) => x !== l))}><X size={12} /></button></div>))}
            {(k.refsArquivos ?? []).length ? <div className="row" style={{ alignItems: "flex-start" }}>{(k.refsArquivos ?? []).map((m) => (
              <Miniatura key={m.id} m={m}><button className="btn sm icon" aria-label={`Remover ${m.nome}`} onClick={() => set("refsArquivos", (k.refsArquivos ?? []).filter((x) => x.id !== m.id))}><X size={12} /></button></Miniatura>))}</div> : null}
            <label className="btn" style={{ cursor: "pointer", borderStyle: "dashed", alignSelf: "flex-start" }}><Upload size={16} />Adicionar arquivos de referência
              <input type="file" hidden multiple accept="image/*,application/pdf" onChange={(e) => { enviarRefs(e.target.files); e.target.value = ""; }} /></label>
            <span className="small muted">Sites que pedem login (Instagram, Pinterest) podem não abrir para o Designer; nesse caso envie um print como arquivo.</span>
          </div>
          <div className="quadro"><QuadroTitulo icone={ShieldCheck} titulo="Limites da marca" />{ta("manter", "O que deve ser mantido / obrigatório")}{ta("evitar", "O que evitar")}</div>
        </div>
        <div className="col" style={{ gap: 14 }}>
          <div className="quadro"><QuadroTitulo icone={MessageCircleHeart} titulo="Essência e voz" />{ta("essencia", "Essência da marca")}{ta("personalidade", "Personalidade")}{ta("posicionamento", "Posicionamento")}{ta("tom", "Tom de voz")}{ta("linguagem", "Exemplos de linguagem: usar / evitar")}</div>
        </div></div>
      </div>}

      {sub === "Cores" && <div className="col" style={{ gap: 16 }}>
        <QuadroTitulo icone={Palette} titulo="Paleta e hierarquia" acao={<button className="btn" onClick={() => set("cores", [...(k.cores ?? []), { hex: "#6A45C9", nome: "", proporcao: 0 }])}><Plus size={16} />Adicionar cor</button>}>Use códigos HEX. A proporção orienta a presença das cores. Para textos, busque contraste de pelo menos 4,5:1.</QuadroTitulo>
        {!!k.cores?.length && <div className="cores">{k.cores.map((cor, i) => (
          <div key={i} className="cor-cartao">
            <input type="color" aria-label="Cor" value={cor.hex} onChange={(e) => set("cores", k.cores!.map((x, j) => j === i ? { ...x, hex: e.target.value } : x))} />
            <div>
              <input className="in" aria-label="Nome da cor" placeholder="Nome / uso" value={cor.nome ?? ""} onChange={(e) => set("cores", k.cores!.map((x, j) => j === i ? { ...x, nome: e.target.value } : x))} />
              <input className="in" aria-label="Código HEX" value={cor.hex} onChange={(e) => set("cores", k.cores!.map((x, j) => j === i ? { ...x, hex: e.target.value } : x))} />
              <div className="row nowrap" style={{ gap: 6 }}><input className="in" type="number" aria-label="Proporção %" value={cor.proporcao ?? 0} onChange={(e) => set("cores", k.cores!.map((x, j) => j === i ? { ...x, proporcao: Number(e.target.value) } : x))} /><span className="muted">%</span>
                <button className="lixo" aria-label="Remover cor" onClick={() => set("cores", k.cores!.filter((_, j) => j !== i))}><Trash2 size={16} /></button></div>
            </div>
          </div>))}</div>}
        <div className="small">Distribuição atual: <b style={{ color: somaCores === 100 || !k.cores?.length ? undefined : "var(--amber-ink)" }}>{somaCores}%</b>{!!k.cores?.length && somaCores !== 100 && <span className="muted"> · o ideal é somar 100%</span>}</div>
        {ta("hierarquiaCores", "Hierarquia, combinações e fundos")}
      </div>}

      {sub === "Tipografia" && <div className="col" style={{ gap: 16 }}>
        <QuadroTitulo icone={Type} titulo="Sistema tipográfico" acao={<button className="btn" onClick={() => set("fontes", [...(k.fontes ?? []), { familia: "" }])}><Plus size={16} />Adicionar família</button>}>Registre nomes exatos e pesos. A amostra só aparece na fonte certa se ela estiver instalada neste computador.</QuadroTitulo>
        {(k.fontes ?? []).map((f, i) => (
          <div key={i} className="tipo">
            <span style={{ fontFamily: f.familia }} aria-hidden="true">Aa</span>
            <Field label="Família"><input className="in" value={f.familia} onChange={(e) => set("fontes", k.fontes!.map((x, j) => j === i ? { ...x, familia: e.target.value } : x))} /></Field>
            <Field label="Pesos"><input className="in" value={f.pesos ?? ""} onChange={(e) => set("fontes", k.fontes!.map((x, j) => j === i ? { ...x, pesos: e.target.value } : x))} /></Field>
            <Field label="Uso"><input className="in" placeholder="Títulos, texto…" value={f.uso ?? ""} onChange={(e) => set("fontes", k.fontes!.map((x, j) => j === i ? { ...x, uso: e.target.value } : x))} /></Field>
            <button className="lixo" aria-label="Remover família" onClick={() => set("fontes", k.fontes!.filter((_, j) => j !== i))}><Trash2 size={16} /></button>
          </div>))}
        {ta("escala", "Escala, entrelinha, pesos e hierarquia")}
      </div>}

      {sub === "Logo e elementos" && <div className="grid g2">
        <div className="quadro"><QuadroTitulo icone={Star} titulo="Logo e suas versões" />
          <div className="row">{k.logoId ? <img src={blobUrl(k.logoId)} alt="Logo atual" style={{ height: 72, maxWidth: 220, objectFit: "contain", background: "#fff", borderRadius: 8, padding: 6 }} />
            : <span className="small muted">Nenhum logo marcado. Marque em Direção → Arquivos da marca ("É o logo") ou escolha abaixo.</span>}</div>
          <Field label="Logo"><select className="sel" value={k.logoId ?? ""} onChange={(e) => set("logoId", e.target.value || undefined)}><option value="">Sem logo selecionado</option>
            {imagensMarca.length ? <optgroup label="Arquivos da marca (Direção)">{imagensMarca.map((a) => <option key={a.id} value={a.id}>{a.nome}</option>)}</optgroup> : null}
            <optgroup label="Arquivos do cliente">{arquivos.filter((a) => a.assetId && /image/.test(a.tipo ?? "") && !imagensMarca.some((m) => m.id === a.assetId)).map((a) => <option key={a.id} value={a.assetId}>{a.nome}</option>)}</optgroup></select></Field>
          <label className="btn" style={{ cursor: "pointer", alignSelf: "flex-start" }}><Upload size={16} />Enviar outro arquivo de logo<input type="file" hidden accept="image/*,.svg" onChange={(e) => upload(e.target.files?.[0], (id) => set("logoId", id))} /></label>
          {ta("conceitoLogo", "Conceito do logo")}{ta("versoes", "Versões permitidas e contexto de uso")}{ta("protecao", "Área de proteção")}{ta("tamanhoMin", "Tamanho mínimo e teste de redução")}
          <button className="btn" onClick={() => pedirKit("Revisar o logo: versões, área de proteção, tamanho mínimo e conceito (sem desenhar símbolo novo).", "logo")}>Revisar logo com o Designer</button></div>
        <div className="quadro"><QuadroTitulo icone={Shapes} titulo="Elementos e direção de imagem" />{ta("elementos", "Elementos gráficos e padrões")}{ta("fotografia", "Fotografia, luz, cenários e tratamento")}
          <label className="btn" style={{ cursor: "pointer", borderStyle: "dashed" }}><Upload size={16} />Adicionar elemento<input type="file" hidden accept="image/*" onChange={(e) => upload(e.target.files?.[0], (id) => set("elementos", `${k.elementos ?? ""}\n${blobUrl(id)}`.trim()))} /></label>
          <button className="btn" onClick={() => pedirKit("Criar ou revisar os elementos gráficos e a direção de fotografia.", "elementos")}>Gerar / revisar elementos com o Designer</button></div>
      </div>}

      {sub === "Composição" && <div className="grid g2">
        <div className="quadro"><QuadroTitulo icone={LayoutGrid} titulo="Espaço e composição" />{ta("grade", "Grade, margens, respiro e áreas seguras")}{ta("alinhamento", "Alinhamento de textos e elementos")}</div>
        <div className="quadro"><QuadroTitulo icone={AlignCenter} titulo="Texto e aplicações" />{ta("quebras", "Quebras de linha, títulos e leitura")}{ta("modelos", "Modelos de aplicação em feed, stories e outros formatos")}</div>
        <span className="small muted">Estas diretrizes orientam os agentes e o designer. A dimensão final e a fonte instalada determinam as quebras reais.</span>
      </div>}

      {sub === "Usos incorretos" && <div className="col">
        <QuadroTitulo icone={X} titulo="Usos incorretos">Predefinição editável. Adapte às particularidades da marca.</QuadroTitulo>
        {(k.usosIncorretos ?? []).map((u, i) => (
          <div key={i} className="row nowrap"><span className="pill">{String(i + 1).padStart(2, "0")}</span>
            <input className="in" aria-label={`Uso incorreto ${i + 1}`} value={u} onChange={(e) => set("usosIncorretos", k.usosIncorretos!.map((x, j) => j === i ? e.target.value : x))} />
            <button className="lixo" aria-label="Remover regra" onClick={() => set("usosIncorretos", k.usosIncorretos!.filter((_, j) => j !== i))}><Trash2 size={16} /></button></div>))}
        <button className="btn" style={{ alignSelf: "flex-start" }} onClick={() => set("usosIncorretos", [...(k.usosIncorretos ?? []), ""])}><Plus size={16} />Adicionar regra</button>
        {ta("observacoes", "Observações e validações pendentes")}
      </div>}

      {sub === "Propostas da IA" && <div className="col">
        <QuadroTitulo icone={Sparkles} titulo="Propostas da IA">Gerar uma proposta não substitui o kit salvo. Aprove na fila e copie o que quiser adotar; se o kit mudou, peça uma revisão.</QuadroTitulo>
        {propostas.map((p) => { const o = p.conteudo as AgentOutput; return (
          <div key={p.id} className="quadro">
            <div className="row"><b className="grow">{p.titulo}</b><span className="pill">{p.status}</span><span className="small muted">{fmtDateTime(p.criado_em)}</span></div>
            {p.resumo && <p className="small" style={{ margin: 0 }}>{p.resumo}</p>}
            {o.artes?.length ? <div className="row">{o.artes.map((a) => <a key={a.id} href={blobUrl(a.id)} target="_blank" rel="noreferrer"><img src={blobUrl(a.id)} alt={a.nome} style={{ width: 160, borderRadius: 10, border: "1px solid var(--line)" }} /></a>)}</div> : null}
            {o.kit?.cores?.length ? <div className="row" style={{ gap: 4 }}>{o.kit.cores.map((x) => <span key={x.hex} title={`${x.nome ?? ""} ${x.hex}`} style={{ width: 28, height: 28, borderRadius: 6, background: x.hex, border: "1px solid var(--line)" }} />)}</div> : null}
            {o.resultado && <div className="md small">{o.resultado}</div>}
            {p.status === "pendente" && <Link className="small" to="/aprovacoes">Decidir na fila de aprovação</Link>}
          </div>); })}
        {!propostas.length && <Empty title="As propostas de sistema visual, logo e elementos aparecerão aqui." />}
      </div>}
      </div>}
      {dirty && <div className="row" style={{ position: "sticky", bottom: 12, background: "var(--ink)", color: "#fff", borderRadius: 14, padding: "8px 8px 8px 16px" }}><span className="grow">Alterações no kit não salvas.</span><button className="btn amber" onClick={salvar}>Salvar kit</button></div>}
    </section>
  );
}
