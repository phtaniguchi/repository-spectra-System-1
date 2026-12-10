import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Download, Plus, Trash2, Upload } from "lucide-react";
import { saveDoc, uploadFile, useDocs } from "@/lib/db";
import { blobUrl } from "@/lib/supabase";
import { useAprovacoes } from "@/lib/hooks";
import { fmtDateTime } from "@/lib/format";
import type { Analise, Arquivo, KitVisual } from "@/lib/types";
import AgentButton from "@/components/AgentButton";
import { Bar, Empty, Field, Xp, errMsg, useToast } from "@/components/ui";
import { useCliente } from "./ClientLayout";

const USOS = ["Distorcer ou esticar o logo", "Aplicar o logo sobre fundo sem contraste", "Trocar as cores oficiais do logo", "Adicionar sombras, contornos ou efeitos",
  "Rotacionar ou inclinar o logo", "Usar fontes fora do sistema tipográfico", "Reduzir abaixo do tamanho mínimo", "Invadir a área de proteção"];
const SUBS = ["Direção", "Cores", "Tipografia", "Logo e elementos", "Composição", "Usos incorretos", "Propostas da IA"] as const;

export default function Visual() {
  const { cliente: c } = useCliente();
  const toast = useToast();
  const { items } = useDocs<KitVisual>("kits_visuais", [["clienteId", c.id]]);
  const { items: analises } = useDocs<Analise>("analises", [["clienteId", c.id]]);
  const { items: arquivos } = useDocs<Arquivo>("arquivos", [["clienteId", c.id]]);
  const { rows: aprov } = useAprovacoes();
  const doc = items[0];
  const [k, setK] = useState<KitVisual>({ clienteId: c.id, usosIncorretos: USOS, cores: [], fontes: [] });
  const [sub, setSub] = useState<(typeof SUBS)[number]>("Direção");
  const [fb, setFb] = useState("");
  const [dirty, setDirty] = useState(false);
  useEffect(() => { if (doc && !dirty) setK({ usosIncorretos: USOS, cores: [], fontes: [], ...doc }); }, [doc]); // eslint-disable-line react-hooks/exhaustive-deps
  const set = <K extends keyof KitVisual>(key: K, v: KitVisual[K]) => { setK((x) => ({ ...x, [key]: v })); setDirty(true); };
  const aprovada = analises.some((a) => a.aprovada);
  const propostas = aprov.filter((a) => a.cliente_id === c.id && a.agente_id === "designer");

  const secoes = [!!(k.essencia || k.tom), !!k.cores?.length, !!k.fontes?.length, !!(k.logoId || k.conceitoLogo), !!(k.grade || k.modelos), !!k.usosIncorretos?.length, propostas.some((p) => p.status === "aprovado")];
  const pronto = secoes.filter(Boolean).length;
  const salvar = async () => { try { await saveDoc<KitVisual>("kits_visuais", { ...k, clienteId: c.id }, doc?.id ?? `${c.id}-kit`); setDirty(false); toast("Kit salvo."); } catch (e) { toast(errMsg(e)); } };
  const baixar = (nome: string, conteudo: string, tipo: string) => { const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([conteudo], { type: tipo })); a.download = nome; a.click(); };
  const guia = () => baixar(`${c.nome} - Guia de marca.md`, [`# Guia de marca — ${c.nome}`, `## Direção\n${k.modo ?? ""}\n\nEssência: ${k.essencia ?? ""}\nPersonalidade: ${k.personalidade ?? ""}\nPosicionamento: ${k.posicionamento ?? ""}\nTom de voz: ${k.tom ?? ""}\nLinguagem: ${k.linguagem ?? ""}`,
    `## Cores\n${(k.cores ?? []).map((x) => `- ${x.nome ?? ""} ${x.hex} (${x.proporcao ?? 0}%)`).join("\n")}\n${k.hierarquiaCores ?? ""}`, `## Tipografia\n${(k.fontes ?? []).map((f) => `- ${f.familia} ${f.pesos ?? ""} — ${f.uso ?? ""}`).join("\n")}\n${k.escala ?? ""}`,
    `## Logo\n${k.conceitoLogo ?? ""}\nVersões: ${k.versoes ?? ""}\nÁrea de proteção: ${k.protecao ?? ""}\nTamanho mínimo: ${k.tamanhoMin ?? ""}`, `## Elementos e imagem\n${k.elementos ?? ""}\n${k.fotografia ?? ""}`,
    `## Composição\n${k.grade ?? ""}\n${k.alinhamento ?? ""}\n${k.quebras ?? ""}\n${k.modelos ?? ""}`, `## Usos incorretos\n${(k.usosIncorretos ?? []).map((u) => `- ${u}`).join("\n")}\n${k.observacoes ?? ""}`].join("\n\n"), "text/markdown");
  const ta = (key: keyof KitVisual, label: string, ph = "") => <Field label={label}><textarea className="ta" value={(k[key] as string) ?? ""} onChange={(e) => set(key, e.target.value as never)} placeholder={ph} /></Field>;
  const upload = async (f: File | undefined, onUp: (id: string) => void) => { if (!f) return; try { const u = await uploadFile(f); onUp(u.id); toast("Arquivo enviado."); } catch (e) { toast(errMsg(e)); } };

  return (
    <section className="card">
      <div className="row"><div className="grow"><p className="eb">DA ESTRATÉGIA À EXPRESSÃO</p><h2 className="h2">Visual — o sistema de marca de {c.nome}.</h2><p className="small muted" style={{ margin: 0 }}>Cada decisão, pronta para orientar a criação.</p></div>
        <button className="btn" onClick={guia}><Download size={16} />Baixar guia</button>
        <button className="btn" onClick={() => baixar(`${c.nome} - kit.json`, JSON.stringify(k, null, 2), "application/json")}>Dados do kit (JSON)</button>
        <button className="btn dark" onClick={salvar}>Salvar kit</button></div>

      <div className="row" style={{ alignItems: "stretch" }}>
        <div className="col" style={{ flex: "2 1 420px", background: "var(--soft)", borderRadius: 16, padding: 14 }}>
          <b>Criar e refinar — uma identidade com a história do cliente</b>
          <span className="small muted">Cadastro, briefing, serviços, escopo, análise aprovada e cérebro da marca entram como base. Envie o logo atual e referências quando houver.</span>
          <Field label="Feedback ou direcionamento para a IA"><textarea className="ta" value={fb} onChange={(e) => setFb(e.target.value)} placeholder="Ex.: mantenha o logo atual, direção mais acolhedora, ajuste a cor de destaque…" /></Field>
          <div className="row"><AgentButton agente="designer" acao="gerar_sistema_visual" clienteId={c.id} disabled={!aprovada} entrada={() => ({ kit_atual: k, feedback: fb })}>Gerar sistema visual</AgentButton>
            {!aprovada && <span className="small" style={{ color: "var(--amber-ink)" }}>Aprove uma análise no <Link to={`/clientes/${c.id}`}>Onboarding</Link> para orientar a geração. Você já pode editar e salvar à mão.</span>}</div>
          <span className="small muted">Usa os créditos de IA conectados. Logo e elementos são ações separadas; imagens são propostas para revisão.</span>
        </div>
        <div className="card dark" style={{ flex: "1 1 240px" }}>
          <span className="eb">KIT DE MARCA</span><span style={{ font: "600 22px var(--f-display)" }}>{pronto} de 7 seções</span>
          <div className="row nowrap" style={{ gap: 4 }}>{secoes.map((ok, i) => <span key={i} style={{ flex: 1, height: 8, borderRadius: 4, background: ok ? "var(--amber)" : "var(--ink-line)" }} />)}</div>
          <span className="small" style={{ color: "var(--on-dark-2)" }}>Kit completo destrava a conquista "Kit de marca".</span>
        </div>
      </div>

      <div className="row" role="tablist" style={{ gap: 6 }}>{SUBS.map((s, i) => <button key={s} role="tab" aria-selected={sub === s} className={`btn ${sub === s ? "dark" : ""}`} onClick={() => setSub(s)}>{secoes[i] ? "✓ " : ""}{s}</button>)}</div>

      {sub === "Direção" && <div className="grid g2">
        <div className="card soft" style={{ padding: 14 }}><b>Contexto visual</b>
          <Field label="Como vamos trabalhar a marca?"><select className="sel" value={k.modo ?? "Criar do zero"} onChange={(e) => set("modo", e.target.value as KitVisual["modo"])}><option>Criar do zero</option><option>Evoluir identidade atual</option><option>Preservar identidade atual</option></select></Field>
          {ta("referencias", "Referências e preferências", "Marcas, estilos e o que agrada nelas. Links ajudam como contexto.")}
          <div className="grid g2">{ta("manter", "O que deve ser mantido / obrigatório")}{ta("evitar", "O que evitar")}</div>
          <label className="btn" style={{ cursor: "pointer", borderStyle: "dashed" }}><Upload size={16} />Adicionar referência<input type="file" hidden accept="image/*" onChange={(e) => upload(e.target.files?.[0], (id) => set("referencias", `${k.referencias ?? ""}\n${blobUrl(id)}`.trim()))} /></label></div>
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
          <div className="row">{k.logoId && <img src={blobUrl(k.logoId)} alt="Logo atual" style={{ height: 56, background: "#fff", borderRadius: 8, padding: 6 }} />}
            <label className="btn" style={{ cursor: "pointer" }}><Upload size={16} />Enviar / substituir logo<input type="file" hidden accept="image/*" onChange={(e) => upload(e.target.files?.[0], (id) => set("logoId", id))} /></label></div>
          <Field label="Ou selecionar arquivo deste cliente"><select className="sel" value={k.logoId ?? ""} onChange={(e) => set("logoId", e.target.value || undefined)}><option value="">Sem logo selecionado</option>{arquivos.filter((a) => a.assetId && /image/.test(a.tipo ?? "")).map((a) => <option key={a.id} value={a.assetId}>{a.nome}</option>)}</select></Field>
          {ta("conceitoLogo", "Conceito do logo")}{ta("versoes", "Versões permitidas e contexto de uso")}{ta("protecao", "Área de proteção")}{ta("tamanhoMin", "Tamanho mínimo e teste de redução")}
          <AgentButton className="btn" agente="designer" acao="gerar_sistema_visual" clienteId={c.id} entrada={() => ({ foco: "logo", kit_atual: k, feedback: fb })}>Gerar / revisar logo</AgentButton></div>
        <div className="card soft" style={{ padding: 14 }}><b>Elementos e direção de imagem</b>{ta("elementos", "Elementos gráficos e padrões")}{ta("fotografia", "Fotografia, luz, cenários e tratamento")}
          <label className="btn" style={{ cursor: "pointer", borderStyle: "dashed" }}><Upload size={16} />Adicionar elemento<input type="file" hidden accept="image/*" onChange={(e) => upload(e.target.files?.[0], (id) => set("elementos", `${k.elementos ?? ""}\n${blobUrl(id)}`.trim()))} /></label>
          <AgentButton className="btn" agente="designer" acao="gerar_sistema_visual" clienteId={c.id} entrada={() => ({ foco: "elementos", kit_atual: k, feedback: fb })}>Gerar / revisar elementos</AgentButton></div>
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
        {propostas.map((p) => <div key={p.id} className="card soft" style={{ padding: 14 }}><div className="row"><b className="grow">{p.titulo}</b><span className="pill">{p.status}</span><span className="small muted">{fmtDateTime(p.criado_em)}</span></div><div className="md small">{String((p.conteudo as { resultado?: string }).resultado ?? "")}</div></div>)}
        {!propostas.length && <Empty title="As propostas de sistema visual, logo e elementos aparecerão aqui." />}
      </div>}
      {dirty && <div className="row" style={{ position: "sticky", bottom: 12, background: "var(--ink)", color: "#fff", borderRadius: 14, padding: "8px 8px 8px 16px" }}><span className="grow">Alterações no kit não salvas.</span><Xp>Kit completo destrava conquista</Xp><button className="btn amber" onClick={salvar}>Salvar kit</button></div>}
    </section>
  );
}
