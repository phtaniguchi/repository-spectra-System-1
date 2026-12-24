import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { BadgeCheck, ChartNoAxesColumn, Check, Compass, Download, Eye, FileText, AtSign, Lock, Megaphone, NotebookText, PencilLine, Send, Upload } from "lucide-react";
import { patchDoc, recarregar, saveDoc, uploadFile, useDocs } from "@/lib/db";
import { useTarefas } from "@/lib/hooks";
import { useEtapa } from "@/lib/etapa";
import { enderecoEtapa } from "@/lib/metrics";
import { fmtDateTime } from "@/lib/format";
import type { Analise, Concorrencia, KitVisual, MidiaItem } from "@/lib/types";
import { pedirAoEspecialista, useMacs } from "@/lib/especialistas";
import { EtapaBloqueada, EtapaTopo, QuadroTitulo } from "@/components/Etapa";
import { Empty, Field, Modal, Ring, errMsg, useToast } from "@/components/ui";
import Concorrentes from "@/components/Concorrentes";
import { arquivoHtml, estrategiaMd, mdHtml } from "@/lib/estrategia";
import { guardarEstrategia } from "@/lib/agents";
import BriefingEtapa from "./Briefing";
import Dates from "./Dates";
import Visual from "./Visual";
import { useCliente, useEtapaDaTrilha } from "./ClientLayout";

interface Materiais { clienteId: string; materiais: true; instagram?: string; perfil?: string; campanhas?: string; resultados?: string; complementos?: string; prints?: MidiaItem[]; temLogo?: "sim" | "nao" }

type Situacao = "ok" | "agora" | "";
const NumeroParte = ({ n, st }: { n: number; st: Situacao }) => <span className="parte-n" data-st={st} aria-hidden="true">{st === "ok" ? <Check size={18} strokeWidth={3} /> : n}</span>;
/** Parte de uma etapa: número e linha que ligam uma parte à outra. A que já terminou pode ser recolhida (o que foi digitado continua lá). */
function Parte({ n, st, titulo, resumo, fechada, alternar, children }: { n: number; st: Situacao; titulo: string; resumo: string; fechada: boolean; alternar: () => void; children: React.ReactNode }) {
  const some = fechada && st === "ok";
  return <div className="parte" data-st={st} id={`parte-${n}`}><NumeroParte n={n} st={st} /><div className="parte-corpo">
    {st === "ok" && <div className="parte-feita"><span className="grow">{some ? <><b>{titulo}</b><small>{resumo}</small></> : <small>Parte concluída</small>}</span>
      <button className="btn sm" aria-expanded={!some} aria-label={`${some ? "Abrir" : "Recolher"} parte ${n}: ${titulo}`} onClick={alternar}>{some ? "Abrir" : "Recolher"}</button></div>}
    <div className="parte-corpo" style={some ? { display: "none" } : undefined}>{children}</div></div></div>;
}
/** Rola até uma parte, descontando a barra fixa do topo. */
const irParaParte = (n: number) => {
  const el = document.getElementById(`parte-${n}`);
  if (!el) return;
  el.style.scrollMarginTop = `${(document.querySelector("header")?.getBoundingClientRect().height ?? 0) + 14}px`;
  el.scrollIntoView({ block: "start", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
};

export default function Onboarding() {
  const { cliente: c, trilha, trilhaCarregando: carregando } = useCliente();
  const toast = useToast();
  const { items: tarefas } = useTarefas(c.id);
  const { items: kits } = useDocs<KitVisual>("kits_visuais", [["clienteId", c.id]]);
  const { items: docs, loading: docsLoading } = useDocs<Analise & { materiais?: boolean }>("analises", [["clienteId", c.id]]);
  const matDoc = docs.find((d) => d.materiais) as unknown as (Materiais & { id: string }) | undefined;
  const analises = docs.filter((d) => !d.materiais && !(d as { concorrencia?: boolean }).concorrencia && d.documento).sort((a, b) => (b.em ?? "").localeCompare(a.em ?? ""));
  const pesquisa = docs.find((d) => (d as { concorrencia?: boolean }).concorrencia) as unknown as Concorrencia | undefined;
  /** O estudo foi refeito depois que esta versão foi escrita. */
  const estudoNovo = (a: Analise) => !!pesquisa?.estudoEm && pesquisa.estudoEm > (a.escritaEm ?? a.em ?? "");
  const [m, setM] = useState<Materiais>({ clienteId: c.id, materiais: true, prints: [] });
  const [salvo, setSalvo] = useState(true);
  const [ver, setVer] = useState<string>("");
  const [alt, setAlt] = useState("");
  const [aberta, setAberta] = useState<Analise | null>(null);
  const [pedindo, setPedindo] = useState(false);
  const { online } = useMacs();
  /** Salva os materiais e pede a análise ao Estrategista do Mac (assinatura, sem crédito pago). */
  const pedirAnalise = async (titulo: string, instrucoes: string, entrada: Record<string, unknown>) => {
    setPedindo(true);
    try {
      await saveDoc("analises", { ...m, clienteId: c.id }, matDoc?.id ?? `${c.id}-materiais`); setSalvo(true);
      const { clienteId: _c, materiais: _m, prints: _p, ...campos } = m;
      await pedirAoEspecialista({ agente_id: "estrategista", cliente_id: c.id, tipo: "gerar_analise", prioridade: "normal", titulo: `${titulo}: ${c.nome}`, instrucoes,
        entrada: { ...entrada, materiais: campos, servicos: c.servicos } });
      toast(online.length ? "O Diretor repassou ao Estrategista. A análise chega na fila de aprovação em alguns minutos." : "Pedido na fila. O Estrategista começa quando o Mac do Pedro ligar.");
    } catch (e) { toast(errMsg(e)); } finally { setPedindo(false); }
  };
  // Atualiza os campos quando o documento muda (ex.: o Estrategista preencheu), sem apagar o que está sendo digitado.
  const matJson = JSON.stringify(matDoc ?? null);
  useEffect(() => { if (matDoc && salvo) setM({ ...matDoc }); }, [matJson]); // eslint-disable-line react-hooks/exhaustive-deps

  const done = trilha.filter((s) => s.ok).length;
  const etapa = useEtapaDaTrilha("04"), aprovada = analises.find((a) => a.aprovada);
  const { ref, aberto, setAberto } = useEtapa("analise", docsLoading || carregando, etapa.agora, etapa.liberada);
  /** Partes da etapa 04 recolhidas e cartões concluídos da trilha escondidos (este último fica lembrado neste aparelho). */
  const [fechadas, setFechadas] = useState<number[]>([]);
  const alternar = (n: number) => setFechadas((x) => (x.includes(n) ? x.filter((y) => y !== n) : [...x, n]));
  const [recolhidas, setRecolhidas] = useState(() => { try { return localStorage.getItem("trilha-recolhida") === "1"; } catch { return false; } });
  const recolher = (v: boolean) => { setRecolhidas(v); try { localStorage.setItem("trilha-recolhida", v ? "1" : "0"); } catch { /* sem armazenamento: vale só agora */ } };
  const set = <K extends keyof Materiais>(k: K, v: Materiais[K]) => { setM((x) => ({ ...x, [k]: v })); setSalvo(false); };
  const salvar = async () => {
    try { await saveDoc("analises", { ...m, clienteId: c.id }, matDoc?.id ?? `${c.id}-materiais`); setSalvo(true); toast("Materiais salvos."); } catch (e) { toast(errMsg(e)); }
  };
  const responderLogo = async (temLogo: "sim" | "nao") => {
    const novo = { ...m, clienteId: c.id, temLogo };
    try { await saveDoc("analises", novo, matDoc?.id ?? `${c.id}-materiais`); setM(novo); setSalvo(true); } catch (e) { toast(errMsg(e)); }
  };
  const addPrints = async (files: FileList | null) => {
    if (!files) return;
    const atuais = m.prints ?? [];
    if (atuais.length + files.length > 8) { toast("Até 8 prints por análise."); return; }
    try {
      const novos: MidiaItem[] = [];
      for (const f of Array.from(files)) { if (f.size > 5e6) { toast(`${f.name} passa de 5 MB.`); continue; } const u = await uploadFile(f); novos.push({ id: u.id, nome: u.nome, tipo: u.tipo }); }
      set("prints", [...atuais, ...novos]);
    } catch (e) { toast(errMsg(e)); }
  };
  const aprovar = async (a: Analise & { id: string }) => {
    try {
      for (const x of analises) if (x.aprovada && x.id !== a.id) await patchDoc("analises", x.id, { aprovada: false });
      await patchDoc("analises", a.id, { aprovada: true, desatualizada: false });
      await guardarEstrategia(c.id, a.promessa, a.oferta);
      recarregar("analises"); toast("Análise aprovada para os calendários.");
    } catch (e) { toast(errMsg(e)); }
  };
  const baixar = (a: Analise) => {
    const el = document.createElement("a");
    el.href = URL.createObjectURL(new Blob([arquivoHtml(`Estratégia de ${c.nome}`, estrategiaMd(c.nome, a, pesquisa))], { type: "text/html" }));
    el.download = `${c.nome} - Estratégia v${a.versao ?? 1}.html`; el.click();
  };
  const partes: [string, string, Situacao][] = [
    ["Pesquisa", "Concorrentes, mercado e nicho", pesquisa?.estudo ? "ok" : "agora"],
    ["Análise", "Público, mercado e tendências", analises.length ? "ok" : pesquisa?.estudo ? "agora" : ""],
    ["Arquivo único", "A estratégia em um documento", etapa.ok ? "ok" : analises.length ? "agora" : ""],
  ];
  const acoes: Record<string, string> = { "01": "Ver cadastro", "02": "Abrir tarefas", "03": "Abrir briefing", "04": "Abrir pesquisa e análise", "05": "Abrir Visual", "06": "Abrir datas", "07": "Abrir Conteúdo" };
  const trail = [
    ...trilha.map((s) => ({ ...s, st: carregando ? "…" : s.ok ? "Concluída" : s.agora ? "Agora" : s.liberada ? "Iniciada" : "Bloqueada", to: enderecoEtapa(c.id, s.k), a: acoes[s.k] })),
    { k: "08", n: "Estruturação de perfil", d: "Fluxo próprio na próxima etapa.", ok: false, st: "Em breve", a: "", to: "", depoisDe: undefined },
  ];
  const atual = trilha.find((s) => s.agora);

  return (
    <>
      <section className="card">
        <div className="row"><div className="grow" style={{ flex: "1 1 260px" }}><p className="eb">ESTRATÉGIA ANTES DA EXECUÇÃO · PREPARAÇÃO E DIAGNÓSTICO</p><h2 className="h2">Trilha de onboarding: {done} de {trilha.length} etapas concluídas</h2>
          <p className="small muted" style={{ margin: 0 }}>{atual ? `Agora: etapa ${atual.k}, ${atual.n}.${atual.k === "07" ? "" : " A próxima abre quando ela for concluída."}` : carregando ? "Carregando…" : "Tudo pronto. Você pode abrir qualquer etapa para consultar ou editar."}</p></div>
          {done > 0 && <button className="btn" aria-expanded={!recolhidas} onClick={() => recolher(!recolhidas)}>{recolhidas ? "Mostrar concluídas" : "Recolher concluídas"}</button>}
          <Ring pct={(done / trilha.length) * 100} /></div>
        {recolhidas && done > 0 && <div className="row" style={{ gap: 8 }} aria-label="Etapas concluídas">{trail.filter((s) => s.ok).map((s) => <Link key={s.k} to={s.to} className="feita"><Check size={13} strokeWidth={3} aria-hidden="true" />{s.k} {s.n}</Link>)}</div>}
        <ol className="grid g4" style={{ listStyle: "none", margin: 0, padding: 0, gap: 8 }}>
          {trail.filter((s) => !(recolhidas && s.ok)).map((s) => {
            const now = s.st === "Agora", lock = s.st === "Bloqueada" || s.st === "Em breve";
            return (
              <li key={s.k} className="col" style={{ borderRadius: 16, padding: 12, minHeight: 150, gap: 6, background: s.ok ? "#eef7f2" : now ? "var(--ink)" : lock ? "#f2f0ec" : "var(--violet-soft)", color: s.ok ? "var(--ok-ink)" : now ? "#fff" : lock ? "#6e6a7a" : "var(--violet-dark)" }}>
                <div className="row nowrap" style={{ justifyContent: "space-between" }}><span className="pill" style={{ background: s.ok ? "var(--ok)" : now ? "var(--amber)" : "#fff", color: s.ok ? "#fff" : undefined }}>{s.k}</span><span className="small row nowrap" style={{ fontWeight: 700, gap: 4 }}>{s.st === "Bloqueada" && <Lock size={12} aria-hidden="true" />}{s.st}</span></div>
                <b className="small" style={{ fontSize: 13 }}>{s.n}</b><span className="small" style={{ opacity: .85 }}>{s.d}</span>
                {lock ? s.depoisDe && <span className="small" style={{ marginTop: "auto" }}>Abre depois da etapa {s.depoisDe}</span>
                  : <Link to={s.to} className="small" style={{ marginTop: "auto", fontWeight: 700, color: now ? "var(--amber-light)" : "inherit" }}>{s.a}</Link>}
              </li>
            );
          })}
        </ol>
      </section>

      <BriefingEtapa key={c.id} />

      {!etapa.liberada ? <EtapaBloqueada refEl={ref} id="analise" n="04" titulo="Pesquisa e estratégia" falta={etapa.falta} depoisDe={etapa.depoisDe} to={enderecoEtapa(c.id, etapa.falta?.k ?? "")} /> :
      <section className="card etapa-on" data-etapa="04" id="analise" ref={ref}>
        <EtapaTopo icone={Compass} n="04" ok={etapa.ok} situacao={etapa.ok ? "CONCLUÍDA" : "EM ANDAMENTO"} titulo="Pesquisa e estratégia" acoes={<>
          {!salvo && <span className="pill warn">Alterações não salvas</span>}
          {aberto !== null && <button className="btn" aria-expanded={aberto} aria-controls="analise-campos" onClick={() => setAberto(!aberto)}>{aberto ? "Recolher" : "Ver e editar"}</button>}</>}>Uma etapa em três partes: a pesquisa alimenta a análise, e as duas saem juntas em um arquivo só.</EtapaTopo>
        {aberto === false && aprovada && <div className="et-resumo"><span className="et-etiqueta"><b>Estratégia v{aprovada.versao ?? 1}</b> aprovada</span>
          {aprovada.promessa && <p className="et-citacao">{aprovada.promessa}</p>}<button className="btn sm" onClick={() => setAberta(aprovada)}><Eye size={14} />Abrir arquivo</button></div>}
        {aberto && <div id="analise-campos" className="et-corpo">
        <nav className="partes-mapa" aria-label="Partes da etapa">{partes.map(([t, d, st], i) => <button key={t} type="button" onClick={() => { setFechadas(fechadas.filter((x) => x !== i + 1)); setTimeout(() => irParaParte(i + 1)); }}><NumeroParte n={i + 1} st={st} /><span><b>{t}</b><small>{d}</small></span></button>)}</nav>

        <Parte n={1} st={partes[0][2]} titulo={partes[0][0]} resumo={partes[0][1]} fechada={fechadas.includes(1)} alternar={() => alternar(1)}><Concorrentes clienteId={c.id} /></Parte>

        <Parte n={2} st={partes[1][2]} titulo={partes[1][0]} resumo={partes[1][1]} fechada={fechadas.includes(2)} alternar={() => alternar(2)}>
          <div className="parte-tit"><h3>Análise de público, mercado e tendências</h3><p>Complete o cenário atual do cliente. O Estrategista junta isto com a pesquisa acima.</p></div>
          <div className="quadro claro">
            <div className="row"><b className="grow">Já vem do projeto</b><Link className="btn sm" to={`/clientes/${c.id}#briefing`}>Ver briefing e contexto</Link></div>
            <dl className="fatos"><div><dt>Cliente</dt><dd>{c.nome}</dd></div><div><dt>Nicho</dt><dd>{c.segmento || "—"}</dd></div><div><dt>Serviços</dt><dd>{c.servicos?.join(", ") || "—"}</dd></div><div><dt>Escopo</dt><dd>{tarefas.length} tarefa(s) vinculada(s)</dd></div></dl>
          </div>
          <div className="grid g2">
            <div className="quadro"><QuadroTitulo icone={AtSign} titulo="Perfil atual" />
              <Field label="Instagram do cliente"><input className="in" value={m.instagram ?? ""} onChange={(e) => set("instagram", e.target.value)} placeholder="@cliente ou https://instagram.com/cliente" /></Field>
              <Field label="Situação do perfil"><textarea className="ta" value={m.perfil ?? ""} onChange={(e) => set("perfil", e.target.value)} placeholder="O que já funciona, dificuldades, frequência de publicação e referências…" /></Field>
              <div className="row" role="group" aria-label="O cliente tem logo?"><b className="small">O cliente tem logo?</b>
                {kits[0]?.logoId ? <span className="pill ok">Logo já enviado</span> : <>
                  {(["sim", "nao"] as const).map((k) => <button key={k} className={`chip ${m.temLogo === k ? "on" : ""}`} aria-pressed={m.temLogo === k} onClick={() => responderLogo(k)}>{k === "sim" ? "Sim" : "Não"}</button>)}
                  {m.temLogo === "sim" && (trilha[4].liberada ? <Link className="small" to={`/clientes/${c.id}#visual`}>Enviar o logo no Visual</Link> : <span className="small muted">Você envia o arquivo na etapa 05, assim que ela abrir.</span>)}</>}</div></div>
            <div className="quadro"><QuadroTitulo icone={Megaphone} titulo="Campanhas de tráfego" />
              <Field label="Situação atual das campanhas" style={{ flex: 1 }}><textarea className="ta" style={{ minHeight: 150, flex: 1 }} value={m.campanhas ?? ""} onChange={(e) => set("campanhas", e.target.value)} placeholder="Objetivos, canais, ofertas, orçamento, destino e dificuldades. Sem campanhas? Informe aqui." /></Field></div>
            <div className="quadro"><QuadroTitulo icone={ChartNoAxesColumn} titulo="Resultados atuais">Opcional</QuadroTitulo>
              <Field label="Métricas e período analisado"><textarea className="ta" value={m.resultados ?? ""} onChange={(e) => set("resultados", e.target.value)} placeholder="Ex.: últimos 30 dias, alcance, visitas, leads, investimento, CPL. Informe o período e a origem." /></Field></div>
            <div className="quadro"><QuadroTitulo icone={NotebookText} titulo="Complementos para a análise">Opcional</QuadroTitulo>
              <Field label="Observações e referências"><textarea className="ta" value={m.complementos ?? ""} onChange={(e) => set("complementos", e.target.value)} placeholder="Concorrentes, região atendida, links, prioridades e restrições…" /></Field></div>
          </div>
          <div className="row">
            <label className="btn" style={{ cursor: "pointer", whiteSpace: "normal", borderStyle: "dashed" }}><Upload size={16} />Adicionar prints (perfil, campanhas, métricas)<input type="file" hidden multiple accept="image/*" onChange={(e) => addPrints(e.target.files)} /></label>
            {(m.prints ?? []).map((p, i) => <span key={p.id} className="pill">{p.nome}<button aria-label={`Remover ${p.nome}`} style={{ border: 0, background: "none", cursor: "pointer" }} onClick={() => set("prints", m.prints!.filter((_, j) => j !== i))}>×</button></span>)}
            <span className="small muted">Até 8 prints, 5 MB cada.</span>
          </div>
          <div className="quadro cor">
            <span className="small" style={{ lineHeight: 1.55 }}>{pesquisa?.estudo ? "O arquivo sai com a pesquisa completa e a análise: público, mercado, concorrentes, oferta, três promessas, posicionamento e plano de ação." : "A pesquisa da parte 1 ainda não foi feita: sem ela, o arquivo sai só com a análise."} Roda no Mac do Pedro (assinatura), passa pelo Revisor e entra na fila. Ao aprovar, preenche os campos vazios acima.</span>
            <div className="et-linha" style={{ alignItems: "center" }}>
              <span className="small grow" style={{ fontWeight: 600, color: salvo ? "var(--ok-ink)" : "var(--amber-ink)" }}>{salvo ? "✓ Materiais salvos" : "Alterações não salvas"}</span>
              <button className="btn" onClick={salvar}>Salvar materiais</button>
              <button className="btn primary" disabled={pedindo} onClick={() => pedirAnalise("Análise estratégica", "Escrever a análise de público, mercado e tendências a partir da pesquisa e dos materiais, e preencher os campos da análise.", {})}><Send size={16} />Gerar arquivo de estratégia</button>
            </div>
          </div>
        </Parte>

        <Parte n={3} st={partes[2][2]} titulo={partes[2][0]} resumo={partes[2][1]} fechada={fechadas.includes(3)} alternar={() => alternar(3)}>
          <div className="parte-tit"><h3>Arquivo único de estratégia</h3><p>A pesquisa completa e a análise no mesmo documento. É interno: o cliente não vê.</p></div>
          <div className="col" style={{ gap: 12 }}>
            {analises.map((a) => (
              <article key={a.id} className="versao" data-ok={!!a.aprovada}>
                <span className="capa" aria-hidden="true">{a.aprovada ? <BadgeCheck size={22} /> : <FileText size={22} />}</span>
                <div className="col" style={{ gap: 4, flex: "1 1 240px", minWidth: 0 }}>
                  <div className="row" style={{ gap: 8 }}><b style={{ fontSize: 15 }}>Estratégia v{a.versao ?? 1}</b>{a.aprovada && <span className="pill ok">Aprovada</span>}<span className="small muted">{fmtDateTime(a.em)}</span></div>
                  {a.promessa && <span className="small"><b>Promessa escolhida:</b> {a.promessa}</span>}
                  {a.desatualizada && <span className="small" style={{ color: "var(--amber-ink)" }}>Versão anterior: os materiais ou o briefing foram alterados.</span>}
                  {(a.aprovada || a === analises[0]) && estudoNovo(a) && <span className="small" style={{ color: "var(--amber-ink)" }}>A pesquisa foi atualizada depois que esta análise foi escrita. Gere uma nova versão para ela usar os dados novos.</span>}
                </div>
                <div className="row" style={{ gap: 8 }}><button className="btn" onClick={() => setAberta(a)}><Eye size={16} />Abrir</button><button className="btn" onClick={() => baixar(a)}><Download size={16} />Baixar</button>{!a.aprovada && <button className="btn ok" onClick={() => aprovar(a)}>Aprovar para os calendários</button>}</div>
              </article>
            ))}
            {!analises.length && <Empty title="Nenhum arquivo ainda.">Gere o arquivo de estratégia; depois de aprovado na fila, ele aparece aqui.</Empty>}
            <span className="small muted">Aprovar a estratégia conclui esta etapa e libera a etapa 05.</span>
          </div>
          {analises.length > 0 && <div className="quadro claro">
            <QuadroTitulo icone={PencilLine} titulo="Pedir alterações">O agente recebe a versão escolhida, os materiais e os dados atuais e gera outra versão. A aprovada só muda quando você aprovar a nova.</QuadroTitulo>
            <Field label="Versão a revisar"><select className="sel" value={ver} onChange={(e) => setVer(e.target.value)}><option value="">Selecione uma análise concluída</option>{analises.map((a) => <option key={a.id} value={a.id}>v{a.versao ?? 1} · {fmtDateTime(a.em)}</option>)}</select></Field>
            <Field label="Alterações desejadas"><textarea className="ta" value={alt} onChange={(e) => setAlt(e.target.value)} placeholder="Ex.: priorize o público local, ajuste o tom de voz e aprofunde as oportunidades…" /></Field>
            <button className="btn" style={{ alignSelf: "flex-start", whiteSpace: "normal" }} disabled={pedindo || !ver || !alt.trim()} onClick={() => pedirAnalise("Nova versão da análise", alt, { versao_anterior: analises.find((a) => a.id === ver)?.documento, alteracoes: alt })}><Send size={16} />Gerar nova versão com alterações</button>
          </div>}
        </Parte>
        </div>}
      </section>}

      <Visual key={`v-${c.id}`} />

      <Dates key={`d-${c.id}`} />

      {aberta && <Modal size="mid" title={`Estratégia v${aberta.versao ?? 1}`} onClose={() => setAberta(null)}><div className="doc" dangerouslySetInnerHTML={{ __html: mdHtml(estrategiaMd(c.nome, aberta, pesquisa).replace(/^# .*\n+/, "")) }} /></Modal>}
    </>
  );
}
