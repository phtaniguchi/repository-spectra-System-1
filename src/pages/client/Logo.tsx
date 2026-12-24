import { useState } from "react";
import { Link } from "react-router-dom";
import { Check, Download, FolderOpen, Loader2, Send, Sparkles, Star, Upload, X } from "lucide-react";
import { patchDoc, recarregar, saveDoc, uploadFile, useDocs } from "@/lib/db";
import { useEtapa } from "@/lib/etapa";
import { enderecoEtapa } from "@/lib/metrics";
import { blobUrl } from "@/lib/supabase";
import { useAprovacoes } from "@/lib/hooks";
import { STATUS_DEMANDA, pedirAoEspecialista, useDemandas, useMacs } from "@/lib/especialistas";
import type { Arquivo, KitVisual, MidiaItem } from "@/lib/types";
import { EtapaBloqueada, EtapaTopo, QuadroTitulo } from "@/components/Etapa";
import { LogoVer } from "@/components/LogoVer";
import { Field, errMsg, useToast } from "@/components/ui";
import { useCliente, useEtapaDaTrilha } from "./ClientLayout";

type TemLogo = "sim" | "nao";
const ANDANDO = ["na_fila", "em_producao", "aguardando_cota"];
const MAX_REFS = 5;

/** Etapa 05 do Onboarding: a logo que o cliente já tem ou a criação de uma, antes da identidade visual (#logo). */
export default function Logo() {
  const { cliente: c } = useCliente();
  const toast = useToast();
  const { items: kits, loading: l1 } = useDocs<KitVisual>("kits_visuais", [["clienteId", c.id]]);
  const { items: docs, loading: l2 } = useDocs<{ clienteId: string; materiais?: boolean; temLogo?: TemLogo }>("analises", [["clienteId", c.id]]);
  const { items: arquivos } = useDocs<Arquivo>("arquivos", [["clienteId", c.id]]);
  const { rows: demandas } = useDemandas(c.id);
  const { rows: aprov } = useAprovacoes();
  const { online, prontos } = useMacs();
  const k = kits[0], mat = docs.find((d) => d.materiais);
  const etapa = useEtapaDaTrilha("05");
  const { ref, aberto, setAberto } = useEtapa("logo", l1 || l2 || etapa.carregando, etapa.agora, etapa.liberada);
  const [busy, setBusy] = useState(false);
  const [trocar, setTrocar] = useState(false);
  const [escolha, setEscolha] = useState<TemLogo | undefined>();
  const [nome, setNome] = useState(c.nome);
  const [direcao, setDirecao] = useState("");
  const [refs, setRefs] = useState<MidiaItem[]>([]);

  const pedidos = demandas.filter((d) => d.tipo === "criar_logo" && d.status !== "cancelada");
  const andando = pedidos.find((d) => ANDANDO.includes(d.status));
  const escolher = aprov.some((a) => a.tipo === "criar_logo" && a.status === "pendente" && a.cliente_id === c.id);
  const tem = escolha ?? mat?.temLogo ?? (andando || escolher ? "nao" : undefined);
  const falta = !!k?.logoId && !etapa.ok; // criada pelo Designer, esperando o ok do cliente
  const imagens = arquivos.filter((a) => a.assetId && /image/.test(a.tipo ?? "") && a.assetId !== k?.logoId);

  const fazer = async (f: () => Promise<string | void>) => {
    setBusy(true);
    try { const t = await f(); if (t) toast(t); } catch (e) { toast(errMsg(e)); } finally { setBusy(false); recarregar("kits_visuais", "arquivos", "analises", "demandas"); }
  };
  const gravar = (p: Partial<KitVisual>) => (k ? patchDoc<KitVisual>("kits_visuais", k.id, p) : saveDoc<KitVisual>("kits_visuais", { clienteId: c.id, ...p }, `${c.id}-kit`));
  const responder = (v: TemLogo) => { setEscolha(v); fazer(async () => { if (mat) await patchDoc("analises", mat.id, { temLogo: v }); else await saveDoc("analises", { clienteId: c.id, materiais: true, prints: [], temLogo: v }, `${c.id}-materiais`); }); };
  const usar = async (id: string) => { await gravar({ logoId: id, logoOrigem: "enviada", logoConfirmada: true }); setTrocar(false); return "Logo salva. A identidade visual já pode usar."; };
  const enviar = (f?: File) => f && fazer(async () => {
    if (!/^image\//.test(f.type) && !/\.svg$/i.test(f.name)) throw new Error("Envie a logo em imagem (PNG, JPG ou SVG). O manual em PDF entra na etapa 06.");
    const u = await uploadFile(f);
    await saveDoc<Arquivo>("arquivos", { clienteId: c.id, nome: u.nome, tipo: u.tipo, tamanho: u.tamanho, pasta: "Marca", assetId: u.id, em: new Date().toISOString() });
    return usar(u.id);
  });
  const addRefs = (files: FileList | null) => { const l = Array.from(files ?? []).slice(0, MAX_REFS - refs.length); if (l.length) fazer(async () => { const n: MidiaItem[] = []; for (const f of l) { const u = await uploadFile(f); n.push({ id: u.id, nome: u.nome, tipo: u.tipo }); } setRefs((x) => [...x, ...n]); }); };
  const pedir = () => fazer(async () => {
    await pedirAoEspecialista({ agente_id: "designer", cliente_id: c.id, tipo: "criar_logo", prioridade: "normal", titulo: `Logo: ${c.nome}`,
      instrucoes: `Criar três opções de logo com o nome "${nome.trim()}".${direcao.trim() ? ` Direção da equipe: ${direcao.trim()}` : ""}`,
      entrada: { nome_na_logo: nome.trim(), direcao: direcao.trim(), ...(refs.length ? { anexos: refs } : {}) } });
    return online.length ? "O Diretor repassou ao Designer. As três opções chegam em Aprovações em alguns minutos." : "Pedido na fila. O Designer começa quando o Mac do Pedro ligar.";
  });

  if (!etapa.liberada) return <EtapaBloqueada refEl={ref} id="logo" n="05" titulo="Logo do cliente" falta={etapa.falta} depoisDe={etapa.depoisDe} to={enderecoEtapa(c.id, etapa.falta?.k ?? "")} />;

  return (
    <section className="card etapa-on" data-etapa="05" id="logo" ref={ref}>
      <EtapaTopo icone={Star} n="05" ok={etapa.ok} situacao={etapa.ok ? "CONCLUÍDA" : "EM ANDAMENTO"} titulo="Logo do cliente"
        acoes={aberto !== null && <button className="btn" aria-expanded={aberto} aria-controls="logo-campos" onClick={() => setAberto(!aberto)}>{aberto ? "Recolher" : "Ver e editar"}</button>}>
        {etapa.ok ? "A identidade visual parte desta logo." : falta ? "A equipe já escolheu. Falta o ok do cliente." : "A logo vem antes da identidade visual: envie a que o cliente já tem ou peça a criação de uma."}</EtapaTopo>

      {aberto === false && k?.logoId && <div className="et-resumo"><img src={blobUrl(k.logoId)} alt="Logo atual" style={{ height: 44, maxWidth: 160, objectFit: "contain" }} /></div>}

      {aberto && <div id="logo-campos" className="et-corpo">
        {k?.logoId && <div className="logo-atual"><LogoVer id={k.logoId} nome="Logo atual" grande />
          <div className="col" style={{ gap: 12 }}>
            {falta ? <><b>O cliente gostou desta logo?</b><span className="small muted">Abra o arquivo, mostre ao cliente e registre o ok dele aqui. Trocar depois obriga a refazer as artes.</span></>
              : <><b>Logo oficial do cliente</b><span className="small muted">Os agentes usam este arquivo nas artes. A foto de perfil continua sendo trocada em Editar cliente.</span></>}
            <div className="row">
              {falta && <button className="btn primary" disabled={busy} onClick={() => fazer(async () => { await gravar({ logoConfirmada: true }); return "Ok do cliente registrado. A identidade visual está liberada."; })}><Check size={16} />O cliente confirmou</button>}
              <a className="btn" href={blobUrl(k.logoId)} target="_blank" rel="noreferrer"><Download size={16} />Abrir arquivo</a>
              {!trocar && <button className="btn" onClick={() => setTrocar(true)}>Trocar logo</button>}</div>
          </div></div>}

        {escolher && <div className="row" style={{ background: "#fff8e8", borderRadius: 12, padding: 12 }}><span className="grow small"><b>As opções de logo estão prontas.</b> Escolha uma para seguir.</span><Link className="btn sm primary" to={`/aprovacoes?cliente=${c.id}`}>Escolher em Aprovações</Link></div>}
        {andando && <div className="row small" style={{ background: "var(--violet-soft)", borderRadius: 12, padding: 12, color: "var(--violet-dark)" }}>{online.length > 0 && andando.status !== "aguardando_cota" && <Loader2 size={16} className="spin" aria-hidden="true" />}<b>O Designer está com o pedido da logo</b><span className="pill">{STATUS_DEMANDA[andando.status][0]}</span></div>}
        {!andando && pedidos[0]?.status === "erro" && <div className="small" style={{ background: "var(--danger-soft)", borderRadius: 12, padding: 12 }}><b>A criação da logo não deu certo.</b> {pedidos[0].erro} Você pode pedir de novo.</div>}

        {(!k?.logoId || trocar) && <>
          <fieldset className="modos dois"><legend>O cliente já tem uma logo?</legend>
            {([["sim", "Sim, vou enviar", "O arquivo enviado vira a logo oficial na hora."], ["nao", "Não, precisa criar", "O Designer cria três opções, você escolhe e o cliente confirma."]] as const).map(([v, t, d]) =>
              <label key={v}>{t}<small>{d}</small><input type="radio" name={`tem-logo-${c.id}`} checked={tem === v} onChange={() => responder(v)} /></label>)}</fieldset>

          {tem === "sim" && <div className="quadro">
            <QuadroTitulo icone={FolderOpen} titulo="Enviar a logo">PNG com fundo transparente ou SVG ficam melhores nas artes. JPG também serve.</QuadroTitulo>
            <div className="et-linha">
              <label className="btn primary" style={{ cursor: "pointer" }}><Upload size={16} />{busy ? "Enviando…" : "Enviar arquivo da logo"}<input type="file" hidden accept="image/*,.svg" disabled={busy} onChange={(e) => { enviar(e.target.files?.[0]); e.target.value = ""; }} /></label>
              {!!imagens.length && <Field label="Ou use uma imagem que já está em Arquivos" style={{ flex: "1 1 240px" }}><select className="sel" value="" disabled={busy} onChange={(e) => { const id = e.target.value; if (id) fazer(() => usar(id)); }}><option value="">Escolher arquivo</option>{imagens.map((a) => <option key={a.id} value={a.assetId}>{a.nome}</option>)}</select></Field>}
            </div></div>}

          {tem === "nao" && !andando && !escolher && <div className="quadro cor">
            <QuadroTitulo icone={Sparkles} titulo="Pedir a criação da logo">O Designer parte do briefing e da estratégia aprovada. Ele trabalha com letras e formas simples, sem ilustrações.</QuadroTitulo>
            <Field label="Nome que aparece na logo"><input className="in" value={nome} onChange={(e) => setNome(e.target.value)} /></Field>
            <Field label="Direção para o Designer (opcional)"><textarea className="ta" value={direcao} onChange={(e) => setDirecao(e.target.value)} placeholder="Ex.: algo elegante e simples, evitar dourado, o cliente gosta de letra manuscrita…" /></Field>
            {!!refs.length && <div className="row">{refs.map((r) => <span key={r.id} className="et-etiqueta" style={{ background: "#fff" }}>{r.nome}<button aria-label={`Tirar ${r.nome}`} style={{ border: 0, background: "none", cursor: "pointer", display: "grid", padding: 4 }} onClick={() => setRefs(refs.filter((x) => x.id !== r.id))}><X size={12} /></button></span>)}</div>}
            <div className="et-linha" style={{ alignItems: "center" }}>
              <button className="btn primary" disabled={busy || !nome.trim()} onClick={pedir}><Send size={16} />Criar três opções de logo</button>
              {refs.length < MAX_REFS && <label className="btn" style={{ cursor: "pointer" }}><Upload size={16} />Adicionar referências<input type="file" hidden multiple accept="image/*" disabled={busy} onChange={(e) => { addRefs(e.target.files); e.target.value = ""; }} /></label>}
              <span className="small" style={{ flex: "1 1 220px" }}>{online.length && !prontos.has("designer") ? "O Designer não está pronto no Mac: o pedido fica na fila." : !online.length ? "Mac do Pedro desligado: o pedido fica na fila." : "Referências servem só de direção, nunca de cópia."}</span></div></div>}
          {trocar && <button className="btn" style={{ alignSelf: "flex-start" }} onClick={() => setTrocar(false)}>Cancelar troca</button>}
        </>}
      </div>}
    </section>
  );
}
