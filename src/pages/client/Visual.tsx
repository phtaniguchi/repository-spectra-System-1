import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Download, FileText, Link2, Plus, Send, Star, Trash2, Upload, X } from "lucide-react";
import { patchDoc, saveDoc, uploadFile, useDocs } from "@/lib/db";
import { blobUrl } from "@/lib/supabase";
import { useAprovacoes } from "@/lib/hooks";
import { fmtDateTime } from "@/lib/format";
import { pedirKitVisual, useMacs } from "@/lib/especialistas";
import type { AgentOutput } from "@/lib/agents";
import type { Arquivo, Cliente, KitVisual, MidiaItem } from "@/lib/types";
import { Bar, Empty, Field, errMsg, useToast } from "@/components/ui";
import { useCliente } from "./ClientLayout";

const USOS = ["Distorcer ou esticar o logo", "Aplicar o logo sobre fundo sem contraste", "Trocar as cores oficiais do logo", "Adicionar sombras, contornos ou efeitos",
  "Rotacionar ou inclinar o logo", "Usar fontes fora do sistema tipográfico", "Reduzir abaixo do tamanho mínimo", "Invadir a área de proteção"];
const SUBS = ["Direção", "Cores", "Tipografia", "Logo e elementos", "Composição", "Usos incorretos", "Propostas da IA"] as const;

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

export default function Visual() {
  const { cliente: c } = useCliente();
  const toast = useToast();
  const { items } = useDocs<KitVisual>("kits_visuais", [["clienteId", c.id]]);
  const { items: arquivos } = useDocs<Arquivo>("arquivos", [["clienteId", c.id]]);
  const { rows: aprov } = useAprovacoes();
  const doc = items[0];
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
  /** Logo novo no kit também vira a foto de perfil do cliente. Devolve se a foto mudou. */
  const gravar = async (kk: KitVisual) => {
    await saveDoc<KitVisual>("kits_visuais", { ...kk, clienteId: c.id }, doc?.id ?? `${c.id}-kit`); setK(kk); setDirty(false);
    if (!kk.logoId || kk.logoId === doc?.logoId || kk.logoId === c.fotoId) return false;
    await patchDoc<Cliente>("clientes", c.id, { fotoId: kk.logoId }); return true;
  };
  const salvar = async () => { try { toast(await gravar(k) ? "Kit salvo. O logo virou a foto de perfil do cliente." : "Kit salvo."); } catch (e) { toast(errMsg(e)); } };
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
      // Sem logo marcado, um arquivo chamado "logo" já entra como o logo.
      const logo = k.logoId ? undefined : novos.find((m) => /image/.test(m.tipo ?? "") && /logo/i.test(m.nome ?? ""));
      const foto = await gravar({ ...k, ...(logo ? { logoId: logo.id } : {}), arquivosMarca: [...(k.arquivosMarca ?? []), ...novos] });
      const novo = await pedirKitVisual(c.id, c.nome, "Arquivos da marca enviados: analise-os e preencha o kit visual conforme o modo escolhido.");
      toast(`${novos.length} arquivo(s) da marca enviados. ${foto ? "O logo virou a foto de perfil. " : ""}${novo ? "O Designer vai analisar e preencher o kit (depois da sua aprovação)." : "O pedido de análise que já está na fila vai usá-los."}`);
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

  const enviarLogo = async (f?: File) => {
    if (!f) return;
    try {
      const u = await uploadFile(f); const m = { id: u.id, nome: u.nome, tipo: u.tipo };
      await saveDoc<Arquivo>("arquivos", { clienteId: c.id, nome: u.nome, tipo: u.tipo, tamanho: u.tamanho, pasta: "Marca", assetId: u.id, em: new Date().toISOString() });
      await gravar({ ...k, logoId: u.id, arquivosMarca: [...(k.arquivosMarca ?? []), m] }); toast("Logo salvo. Ele também virou a foto de perfil do cliente.");
    } catch (e) { toast(errMsg(e)); }
  };

  return (
    <section className="card">
      <div className="row"><div className="grow"><p className="eb">DA ESTRATÉGIA À EXPRESSÃO</p><h2 className="h2">Visual — o sistema de marca de {c.nome}.</h2><p className="small muted" style={{ margin: 0 }}>Cada decisão, pronta para orientar a criação.</p></div>
        <button className="btn" onClick={guia}><Download size={16} />Baixar guia</button>
        <button className="btn" onClick={() => baixar(`${c.nome} - kit.json`, JSON.stringify(k, null, 2), "application/json")}>Dados do kit (JSON)</button>
        <button className="btn dark" onClick={salvar}>Salvar kit</button></div>

      <div className="row" style={{ alignItems: "stretch" }}>
        <div className="col" style={{ flex: "2 1 420px", background: "var(--soft)", borderRadius: 16, padding: 14 }}>
          <b>Criar e refinar — uma identidade com a história do cliente</b>
          <span className="small muted">O Designer do Mac usa cadastro, briefing, análise, cérebro da marca, este direcionamento, os arquivos da marca e as referências (só como direção). O kit é preenchido depois da sua aprovação na <Link to="/aprovacoes">fila</Link>.</span>
          <Field label="Direcionamento para o Designer" hint="Fica salvo no kit e é lido a cada pedido.">
            <textarea className="ta" value={k.direcionamento ?? ""} onChange={(e) => set("direcionamento", e.target.value)} placeholder="Ex.: mantenha o logo atual, direção mais acolhedora, ajuste a cor de destaque…" /></Field>
          <div className="row"><button className="btn primary" onClick={() => pedirKit("Criar o kit visual completo seguindo o modo, o direcionamento, os arquivos da marca e as referências.")}><Send size={16} />Gerar kit visual com o Designer</button>
            {!designerPronto && <span className="small" style={{ color: "var(--amber-ink)" }}>{online.length ? "O Designer não está pronto no Mac." : "Mac do Pedro desligado: o pedido fica na fila."}</span>}</div>
          <span className="small muted">Roda com a assinatura do Claude no Mac do Pedro (sem crédito pago). O pedido salva o kit antes.</span>
        </div>
        <div className="card dark" style={{ flex: "1 1 240px" }}>
          <span className="eb">KIT DE MARCA</span><span style={{ font: "600 22px var(--f-display)" }}>{pronto} de 7 seções</span>
          <div className="row nowrap" style={{ gap: 4 }}>{secoes.map((ok, i) => <span key={i} style={{ flex: 1, height: 8, borderRadius: 4, background: ok ? "var(--amber)" : "var(--ink-line)" }} />)}</div>
        </div>
      </div>

      <div className="row" role="tablist" style={{ gap: 6 }}>{SUBS.map((s, i) => <button key={s} role="tab" aria-selected={sub === s} className={`btn ${sub === s ? "dark" : ""}`} onClick={() => setSub(s)}>{secoes[i] ? "✓ " : ""}{s}</button>)}</div>

      {sub === "Direção" && <div className="grid g2">
        <div className="card soft" style={{ padding: 14 }}><b>Contexto visual</b>
          <Field label="Como vamos trabalhar a marca?" hint="Preservar: copia fielmente o que já existe. Evoluir: parte do existente e melhora. Criar do zero: os arquivos viram só pista.">
            <select className="sel" value={k.modo ?? "Criar do zero"} onChange={(e) => set("modo", e.target.value as KitVisual["modo"])}><option>Criar do zero</option><option>Evoluir identidade atual</option><option>Preservar identidade atual</option></select></Field>

          <div className="col" style={{ gap: 8, background: "#fff", border: "1px solid var(--line)", borderRadius: 12, padding: 12 }}>
            <b>Arquivos da marca existentes</b>
            <span className="small muted">Logo, manual ou kit de marca que o cliente já tem (imagem, SVG ou PDF). Ao enviar, o Designer analisa e preenche o kit; você aprova na fila.</span>
            {(k.arquivosMarca ?? []).length ? <div className="row" style={{ alignItems: "flex-start" }}>{(k.arquivosMarca ?? []).map((m) => (
              <Miniatura key={m.id} m={m}>
                {/image/.test(m.tipo ?? "") && <button className={`btn sm ${k.logoId === m.id ? "amber" : ""}`} aria-pressed={k.logoId === m.id} onClick={() => set("logoId", k.logoId === m.id ? undefined : m.id)}><Star size={12} />{k.logoId === m.id ? "Logo" : "É o logo"}</button>}
                <button className="btn sm icon" aria-label={`Tirar ${m.nome} do kit`} onClick={() => set("arquivosMarca", (k.arquivosMarca ?? []).filter((x) => x.id !== m.id))}><X size={12} /></button>
              </Miniatura>))}</div> : null}
            <label className="btn" style={{ cursor: "pointer", borderStyle: "dashed", alignSelf: "flex-start" }}><Upload size={16} />{enviando ? "Enviando…" : "Enviar arquivos da marca"}
              <input type="file" hidden multiple accept="image/*,.svg,application/pdf" disabled={enviando} onChange={(e) => { enviarMarca(e.target.files); e.target.value = ""; }} /></label>
          </div>

          <div className="col" style={{ gap: 8, background: "#fff", border: "1px solid var(--line)", borderRadius: 12, padding: 12 }}>
            <b>Referências</b>
            <span className="small muted">Servem só de direção (clima, contraste, estilo). O Designer nunca copia logo, paleta ou layout de uma referência.</span>
            {ta("referencias", "Referências e preferências", "Marcas, estilos e o que agrada nelas.")}
            <div className="row nowrap">
              <input className="in" aria-label="Link de referência" placeholder="Cole um link (site, Behance, Pinterest…)" value={novoLink} onChange={(e) => setNovoLink(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") addLink(); }} />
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
          <div className="grid g2">{ta("manter", "O que deve ser mantido / obrigatório")}{ta("evitar", "O que evitar")}</div></div>
        <div className="card soft" style={{ padding: 14 }}><b>Essência e voz</b>{ta("essencia", "Essência da marca")}{ta("personalidade", "Personalidade")}{ta("posicionamento", "Posicionamento")}{ta("tom", "Tom de voz")}{ta("linguagem", "Exemplos de linguagem: usar / evitar")}</div>
      </div>}

      {sub === "Cores" && <div className="col">
        <div className="row"><b className="grow">Paleta e hierarquia</b><button className="btn" onClick={() => set("cores", [...(k.cores ?? []), { hex: "#6A45C9", nome: "", proporcao: 0 }])}><Plus size={16} />Adicionar cor</button></div>
        <span className="small muted">Use códigos HEX. A proporção orienta a presença das cores. Para textos, busque contraste de pelo menos 4,5:1.</span>
        {(k.cores ?? []).map((cor, i) => (
          <div key={i} className="row nowrap">
            <input type="color" aria-label="Cor" value={cor.hex} onChange={(e) => set("cores", k.cores!.map((x, j) => j === i ? { ...x, hex: e.target.value } : x))} style={{ width: 48, height: 40, border: 0 }} />
            <input className="in" style={{ width: 120 }} aria-label="Código HEX" value={cor.hex} onChange={(e) => set("cores", k.cores!.map((x, j) => j === i ? { ...x, hex: e.target.value } : x))} />
            <input className="in" aria-label="Nome da cor" placeholder="Nome / uso" value={cor.nome ?? ""} onChange={(e) => set("cores", k.cores!.map((x, j) => j === i ? { ...x, nome: e.target.value } : x))} />
            <input className="in" type="number" style={{ width: 100 }} aria-label="Proporção %" value={cor.proporcao ?? 0} onChange={(e) => set("cores", k.cores!.map((x, j) => j === i ? { ...x, proporcao: Number(e.target.value) } : x))} />
            <button className="btn icon danger" aria-label="Remover cor" onClick={() => set("cores", k.cores!.filter((_, j) => j !== i))}><Trash2 size={16} /></button>
          </div>))}
        <div className="small">Distribuição atual: <b>{(k.cores ?? []).reduce((s, x) => s + (x.proporcao ?? 0), 0)}%</b></div>
        <Bar pct={(k.cores ?? []).reduce((s, x) => s + (x.proporcao ?? 0), 0)} />
        {ta("hierarquiaCores", "Hierarquia, combinações e fundos")}
      </div>}

      {sub === "Tipografia" && <div className="col">
        <div className="row"><b className="grow">Sistema tipográfico</b><button className="btn" onClick={() => set("fontes", [...(k.fontes ?? []), { familia: "" }])}><Plus size={16} />Adicionar família</button></div>
        <span className="small muted">Registre nomes exatos e pesos. Confira e instale a família indicada para reprodução fiel.</span>
        {(k.fontes ?? []).map((f, i) => (
          <div key={i} className="row nowrap">
            <input className="in" placeholder="Família" aria-label="Família" value={f.familia} onChange={(e) => set("fontes", k.fontes!.map((x, j) => j === i ? { ...x, familia: e.target.value } : x))} />
            <input className="in" placeholder="Pesos" aria-label="Pesos" value={f.pesos ?? ""} onChange={(e) => set("fontes", k.fontes!.map((x, j) => j === i ? { ...x, pesos: e.target.value } : x))} />
            <input className="in" placeholder="Uso (títulos, texto…)" aria-label="Uso" value={f.uso ?? ""} onChange={(e) => set("fontes", k.fontes!.map((x, j) => j === i ? { ...x, uso: e.target.value } : x))} />
            <span style={{ fontFamily: f.familia, fontSize: 20, minWidth: 60 }}>Aa</span>
            <button className="btn icon danger" aria-label="Remover família" onClick={() => set("fontes", k.fontes!.filter((_, j) => j !== i))}><Trash2 size={16} /></button>
          </div>))}
        {ta("escala", "Escala, entrelinha, pesos e hierarquia")}
      </div>}

      {sub === "Logo e elementos" && <div className="grid g2">
        <div className="card soft" style={{ padding: 14 }}><b>Logo e suas versões</b>
          <div className="row">{k.logoId ? <img src={blobUrl(k.logoId)} alt="Logo atual" style={{ height: 72, maxWidth: 220, objectFit: "contain", background: "#fff", borderRadius: 8, padding: 6 }} />
            : <span className="small muted">Nenhum logo marcado. Marque em Direção → Arquivos da marca ("É o logo") ou escolha abaixo.</span>}</div>
          <Field label="Logo"><select className="sel" value={k.logoId ?? ""} onChange={(e) => set("logoId", e.target.value || undefined)}><option value="">Sem logo selecionado</option>
            {imagensMarca.length ? <optgroup label="Arquivos da marca (Direção)">{imagensMarca.map((a) => <option key={a.id} value={a.id}>{a.nome}</option>)}</optgroup> : null}
            <optgroup label="Arquivos do cliente">{arquivos.filter((a) => a.assetId && /image/.test(a.tipo ?? "") && !imagensMarca.some((m) => m.id === a.assetId)).map((a) => <option key={a.id} value={a.assetId}>{a.nome}</option>)}</optgroup></select></Field>
          <label className="btn" style={{ cursor: "pointer", alignSelf: "flex-start" }}><Upload size={16} />Enviar outro arquivo de logo<input type="file" hidden accept="image/*,.svg" onChange={(e) => { enviarLogo(e.target.files?.[0]); e.target.value = ""; }} /></label>
          {ta("conceitoLogo", "Conceito do logo")}{ta("versoes", "Versões permitidas e contexto de uso")}{ta("protecao", "Área de proteção")}{ta("tamanhoMin", "Tamanho mínimo e teste de redução")}
          <button className="btn" onClick={() => pedirKit("Revisar o logo: versões, área de proteção, tamanho mínimo e conceito (sem desenhar símbolo novo).", "logo")}>Revisar logo com o Designer</button></div>
        <div className="card soft" style={{ padding: 14 }}><b>Elementos e direção de imagem</b>{ta("elementos", "Elementos gráficos e padrões")}{ta("fotografia", "Fotografia, luz, cenários e tratamento")}
          <label className="btn" style={{ cursor: "pointer", borderStyle: "dashed" }}><Upload size={16} />Adicionar elemento<input type="file" hidden accept="image/*" onChange={(e) => upload(e.target.files?.[0], (id) => set("elementos", `${k.elementos ?? ""}\n${blobUrl(id)}`.trim()))} /></label>
          <button className="btn" onClick={() => pedirKit("Criar ou revisar os elementos gráficos e a direção de fotografia.", "elementos")}>Gerar / revisar elementos com o Designer</button></div>
      </div>}

      {sub === "Composição" && <div className="grid g2">
        <div className="card soft" style={{ padding: 14 }}><b>Espaço e composição</b>{ta("grade", "Grade, margens, respiro e áreas seguras")}{ta("alinhamento", "Alinhamento de textos e elementos")}</div>
        <div className="card soft" style={{ padding: 14 }}><b>Texto e aplicações</b>{ta("quebras", "Quebras de linha, títulos e leitura")}{ta("modelos", "Modelos de aplicação em feed, stories e outros formatos")}</div>
        <span className="small muted">Estas diretrizes orientam os agentes e o designer. A dimensão final e a fonte instalada determinam as quebras reais.</span>
      </div>}

      {sub === "Usos incorretos" && <div className="col">
        <b>Usos incorretos</b><span className="small muted">Predefinição editável. Adapte às particularidades da marca.</span>
        {(k.usosIncorretos ?? []).map((u, i) => (
          <div key={i} className="row nowrap"><span className="pill">{String(i + 1).padStart(2, "0")}</span>
            <input className="in" aria-label={`Uso incorreto ${i + 1}`} value={u} onChange={(e) => set("usosIncorretos", k.usosIncorretos!.map((x, j) => j === i ? e.target.value : x))} />
            <button className="btn icon danger" aria-label="Remover regra" onClick={() => set("usosIncorretos", k.usosIncorretos!.filter((_, j) => j !== i))}><Trash2 size={16} /></button></div>))}
        <button className="btn" style={{ alignSelf: "flex-start" }} onClick={() => set("usosIncorretos", [...(k.usosIncorretos ?? []), ""])}><Plus size={16} />Adicionar regra</button>
        {ta("observacoes", "Observações e validações pendentes")}
      </div>}

      {sub === "Propostas da IA" && <div className="col">
        <b>Propostas da IA</b><span className="small muted">Gerar uma proposta não substitui o kit salvo. Aprove na fila e copie o que quiser adotar; se o kit mudou, peça uma revisão.</span>
        {propostas.map((p) => { const o = p.conteudo as AgentOutput; return (
          <div key={p.id} className="card soft" style={{ padding: 14 }}>
            <div className="row"><b className="grow">{p.titulo}</b><span className="pill">{p.status}</span><span className="small muted">{fmtDateTime(p.criado_em)}</span></div>
            {p.resumo && <p className="small" style={{ margin: 0 }}>{p.resumo}</p>}
            {o.artes?.length ? <div className="row">{o.artes.map((a) => <a key={a.id} href={blobUrl(a.id)} target="_blank" rel="noreferrer"><img src={blobUrl(a.id)} alt={a.nome} style={{ width: 160, borderRadius: 10, border: "1px solid var(--line)" }} /></a>)}</div> : null}
            {o.kit?.cores?.length ? <div className="row" style={{ gap: 4 }}>{o.kit.cores.map((x) => <span key={x.hex} title={`${x.nome ?? ""} ${x.hex}`} style={{ width: 28, height: 28, borderRadius: 6, background: x.hex, border: "1px solid var(--line)" }} />)}</div> : null}
            {o.resultado && <div className="md small">{o.resultado}</div>}
            {p.status === "pendente" && <Link className="small" to="/aprovacoes">Decidir na fila de aprovação</Link>}
          </div>); })}
        {!propostas.length && <Empty title="As propostas de sistema visual, logo e elementos aparecerão aqui." />}
      </div>}
      {dirty && <div className="row" style={{ position: "sticky", bottom: 12, background: "var(--ink)", color: "#fff", borderRadius: 14, padding: "8px 8px 8px 16px" }}><span className="grow">Alterações no kit não salvas.</span><button className="btn amber" onClick={salvar}>Salvar kit</button></div>}
    </section>
  );
}
