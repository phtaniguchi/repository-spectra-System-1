import { useState } from "react";
import { AtSign, Bookmark, Copy, Grid3x3, Loader2, PencilLine, Play, RotateCcw, Send, Sparkles, SquareUser, Undo2, Layers, TriangleAlert } from "lucide-react";
import { patchDoc, recarregar, useDocs } from "@/lib/db";
import { useEtapa } from "@/lib/etapa";
import { enderecoEtapa } from "@/lib/metrics";
import { blobUrl } from "@/lib/supabase";
import { fmtDateTime } from "@/lib/format";
import { STATUS_DEMANDA, pedirAoEspecialista, useDemandas, useMacs } from "@/lib/especialistas";
import type { KitVisual, PerfilInstagram, PerfilMontado } from "@/lib/types";
import { EtapaBloqueada, EtapaTopo, QuadroTitulo } from "@/components/Etapa";
import { Field, Modal, errMsg, useToast } from "@/components/ui";
import { useCliente, useEtapaDaTrilha } from "./ClientLayout";

const ANDANDO = ["na_fila", "em_producao", "aguardando_cota"];
const MAX_BIO = 150, MAX_DESTAQUE = 15;
type Imagem = { id: string; titulo: string; texto?: string; capa?: boolean };

/** O perfil como apareceria no Instagram. Números de seguidores ficam em traço: a projeção não inventa. */
function Projecao({ p, nome, handle, fotoId, abrir }: { p: PerfilMontado; nome: string; handle?: string; fotoId?: string | null; abrir: (x: Imagem) => void }) {
  return (
    <div className="ig" aria-label="Projeção do perfil no Instagram">
      <div className="ig-barra"><b>{handle?.replace(/^@/, "") || nome}</b></div>
      <div className="ig-topo">
        <span className="ig-foto" style={{ background: p.fundoLogo ?? "#fff" }}>{fotoId ? <img src={blobUrl(fotoId)} alt="Foto de perfil com a logo" /> : <b aria-hidden="true">{nome.slice(0, 1)}</b>}</span>
        <dl className="ig-num"><div><dd>{p.posts.length}</dd><dt>posts</dt></div><div><dd>—</dd><dt>seguidores</dt></div><div><dd>—</dd><dt>seguindo</dt></div></dl>
      </div>
      <div className="ig-bio"><b>{p.nome || nome}</b><p>{p.bio}</p></div>
      <div className="ig-botoes" aria-hidden="true"><span>Seguir</span><span>Mensagem</span></div>
      <ul className="ig-destaques" aria-label="Destaques">{p.destaques.map((d, i) => <li key={i}><button type="button" onClick={() => abrir({ id: d.capaId, titulo: d.nome, texto: d.ideia, capa: true })} aria-label={`Ver a capa do destaque ${d.nome}`}><span><img src={blobUrl(d.capaId)} alt="" loading="lazy" /></span>{d.nome}</button></li>)}</ul>
      <div className="ig-abas" aria-hidden="true"><Grid3x3 size={20} /><Play size={20} /><SquareUser size={20} /></div>
      <ul className="ig-feed" aria-label="Posts fictícios">{p.posts.map((x) => <li key={x.id}><button type="button" onClick={() => abrir({ id: x.id, titulo: x.titulo, texto: x.ideia })} aria-label={`Ver o post fictício ${x.titulo}`}><img src={blobUrl(x.id)} alt="" loading="lazy" />{x.formato === "Carrossel" ? <Layers size={15} /> : x.formato === "Reels" ? <Play size={15} fill="currentColor" /> : null}</button></li>)}</ul>
    </div>
  );
}

/** Etapa 09 do Onboarding: bio, destaques e projeção do perfil do Instagram (#perfil). Interna: nada vai ao calendário nem às redes. */
export default function Perfil() {
  const { cliente: c } = useCliente();
  const toast = useToast();
  const { items: docs, loading: l1 } = useDocs<PerfilInstagram>("analises", [["clienteId", c.id]]);
  const { items: kits, loading: l2 } = useDocs<KitVisual>("kits_visuais", [["clienteId", c.id]]);
  const { rows: demandas } = useDemandas(c.id);
  const { online, prontos } = useMacs();
  // Nos materiais da etapa 04, `perfil` é o texto da "Situação do perfil": só o documento com `true` é o perfil montado.
  const doc = docs.find((d) => d.perfil === true), p = doc?.atual, kit = kits[0];
  const etapa = useEtapaDaTrilha("09");
  // Abre sempre: aqui o que importa é o resultado, e recolhido parecia que o perfil não tinha chegado.
  const { ref, aberto, setAberto } = useEtapa("perfil", l1 || l2 || etapa.carregando, true, etapa.liberada);
  const [busy, setBusy] = useState(false);
  const [direcao, setDirecao] = useState("");
  const [ajuste, setAjuste] = useState("");
  const [edita, setEdita] = useState<{ nome: string; bio: string; nomes: string[] } | null>(null);
  const [ver, setVer] = useState<Imagem | null>(null);

  const pedidos = demandas.filter((d) => d.tipo === "estruturar_perfil" && d.status !== "cancelada");
  const andando = pedidos.find((d) => ANDANDO.includes(d.status));

  const fazer = async (f: () => Promise<string>) => {
    setBusy(true);
    try { toast(await f()); } catch (e) { toast(errMsg(e)); } finally { setBusy(false); recarregar("analises", "demandas"); }
  };
  const pedir = () => fazer(async () => {
    const texto = p ? ajuste.trim() : direcao.trim();
    const atual = p && { nome: p.nome, bio: p.bio, destaques: p.destaques, posts: p.posts };
    await pedirAoEspecialista({ agente_id: "designer", cliente_id: c.id, tipo: "estruturar_perfil", prioridade: "normal", titulo: `Perfil do Instagram: ${c.nome}`,
      instrucoes: `Montar a bio, os destaques com capa e a projeção do feed com 6 posts fictícios.${texto ? ` ${p ? "Mudar" : "Direção da equipe"}: ${texto}` : ""}`,
      entrada: p ? { ajuste: texto, perfil_atual: atual } : { direcao: texto } });
    setAjuste("");
    return online.length ? "Pedido enviado. O perfil aparece aqui quando ficar pronto." : "Pedido na fila. Começa quando o Mac do Pedro ligar.";
  });
  const salvar = () => edita && p && doc && fazer(async () => {
    await patchDoc<PerfilInstagram>("analises", doc.id, { atual: { ...p, nome: edita.nome.trim(), bio: edita.bio.trim(), destaques: p.destaques.map((d, i) => ({ ...d, nome: edita.nomes[i].trim() || d.nome })), editado: true } });
    setEdita(null);
    return "Textos do perfil salvos.";
  });
  const voltar = () => doc?.anterior && fazer(async () => { await patchDoc<PerfilInstagram>("analises", doc.id, { atual: doc.anterior, anterior: doc.atual }); return "Versão anterior de volta. A outra ficou guardada."; });
  const copiar = async () => { try { await navigator.clipboard.writeText(p!.bio); toast("Bio copiada."); } catch { toast("Não deu para copiar. Selecione o texto da bio."); } };

  if (!etapa.liberada) return <EtapaBloqueada refEl={ref} id="perfil" n="09" titulo="Estruturação do perfil" falta={etapa.falta} depoisDe={etapa.depoisDe} to={enderecoEtapa(c.id, etapa.falta?.k ?? "")} />;

  const problemas = p?.checagens?.filter((x) => !x.ok || x.nota) ?? [];
  const aviso = !online.length ? "Mac do Pedro desligado: o pedido fica na fila." : !prontos.has("designer") ? "O Designer não está pronto no Mac: o pedido fica na fila." : "Leva alguns minutos. Não passa por Aprovações: aparece direto aqui.";

  return (
    <section className="card etapa-on" data-etapa="09" id="perfil" ref={ref}>
      <EtapaTopo icone={AtSign} n="09" ok={etapa.ok} situacao={etapa.ok ? "CONCLUÍDA" : "EM ANDAMENTO"} titulo="Estruturação do perfil"
        acoes={aberto !== null && <button className="btn" aria-expanded={aberto} aria-controls="perfil-campos" onClick={() => setAberto(!aberto)}>{aberto ? "Recolher" : "Ver e editar"}</button>}>
        {p ? "Veja o Instagram do cliente montado com a logo, a bio, os destaques e um feed de exemplo." : "A bio, os destaques com capa e uma projeção do feed, com a logo e a identidade do cliente."}</EtapaTopo>

      {aberto === false && p && <div className="et-resumo">{p.destaques.map((d, i) => <span key={i} className="et-etiqueta">{d.nome}</span>)}</div>}

      {aberto && <div id="perfil-campos" className="et-corpo">
        {andando && <div className="row small" style={{ background: "var(--violet-soft)", borderRadius: 12, padding: 12, color: "var(--violet-dark)" }}>{online.length > 0 && andando.status !== "aguardando_cota" && <Loader2 size={16} className="spin" aria-hidden="true" />}<b>{p ? "O perfil está sendo refeito" : "O perfil está sendo montado"}</b><span className="pill">{STATUS_DEMANDA[andando.status][0]}</span></div>}
        {!andando && pedidos[0]?.status === "erro" && <div className="small" style={{ background: "var(--danger-soft)", borderRadius: 12, padding: 12 }}><b>O perfil não deu certo.</b> {pedidos[0].erro} Você pode pedir de novo.</div>}

        {!p && !andando && <div className="quadro cor">
          <QuadroTitulo icone={Sparkles} titulo="Montar o perfil">O Redator escreve a bio e os nomes dos destaques. O Designer cria as capas e 6 posts fictícios, com imagens e a identidade do cliente.</QuadroTitulo>
          <Field label="O que não pode faltar (opcional)"><textarea className="ta" value={direcao} onChange={(e) => setDirecao(e.target.value)} placeholder="Ex.: destacar o atendimento na região, ter um destaque de dúvidas, evitar emoji na bio…" /></Field>
          <div className="et-linha" style={{ alignItems: "center" }}><button className="btn primary" disabled={busy} onClick={pedir}><Send size={16} />Montar o perfil</button><span className="small" style={{ flex: "1 1 220px" }}>{aviso}</span></div>
        </div>}

        {p && <div className="perfil-lado">
          <div className="col" style={{ gap: 10, minWidth: 0 }}>
            <Projecao p={p} nome={c.nome} handle={c.handle} fotoId={kit?.logoId} abrir={setVer} />
            <span className="small muted" style={{ textAlign: "center" }}>Projeção. Os 6 posts são fictícios e não vão para o calendário.{p.fotosDeBanco ? " Há fotos de banco de imagens, só para visualizar." : ""}</span>
          </div>
          <div className="col" style={{ gap: 16, minWidth: 0 }}>
            {(p.alerta || !!problemas.length) && <div className="quadro claro"><QuadroTitulo icone={TriangleAlert} titulo={p.alerta ? "O Revisor pede atenção" : "Observações do Revisor"} />
              <ul className="small" style={{ margin: 0, paddingLeft: 18, lineHeight: 1.55 }}>{problemas.map((x, i) => <li key={i}><b>{x.regra}.</b> {x.nota}</li>)}</ul></div>}
            {edita ? <div className="quadro"><QuadroTitulo icone={PencilLine} titulo="Editar textos" />
              <Field label="Nome no perfil"><input className="in" maxLength={64} value={edita.nome} onChange={(e) => setEdita({ ...edita, nome: e.target.value })} /></Field>
              <Field label={`Bio (${edita.bio.length} de ${MAX_BIO} caracteres)`}><textarea className="ta" maxLength={MAX_BIO} value={edita.bio} onChange={(e) => setEdita({ ...edita, bio: e.target.value })} /></Field>
              <div className="grid g2" style={{ gap: 10 }}>{edita.nomes.map((n, i) => <Field key={i} label={`Destaque ${i + 1}`}><input className="in" maxLength={MAX_DESTAQUE} value={n} onChange={(e) => setEdita({ ...edita, nomes: edita.nomes.map((y, j) => (j === i ? e.target.value : y)) })} /></Field>)}</div>
              <div className="row"><button className="btn primary" disabled={busy || !edita.bio.trim()} onClick={salvar}>Salvar textos</button><button className="btn" onClick={() => setEdita(null)}>Cancelar</button></div></div>
            : <div className="quadro"><QuadroTitulo icone={Bookmark} titulo="Bio e destaques">Prontos para copiar no Instagram do cliente.</QuadroTitulo>
              <p style={{ margin: 0, whiteSpace: "pre-line", lineHeight: 1.55 }}>{p.bio}</p>
              <ul className="perfil-lista">{p.destaques.map((d, i) => <li key={i}><b>{d.nome}</b>{d.ideia && <span className="small muted">{d.ideia}</span>}</li>)}</ul>
              <div className="row"><button className="btn" onClick={copiar}><Copy size={16} />Copiar bio</button><button className="btn" onClick={() => setEdita({ nome: p.nome ?? c.nome, bio: p.bio, nomes: p.destaques.map((d) => d.nome) })}><PencilLine size={16} />Editar textos</button></div>
              <span className="small muted">Toque em um destaque da projeção para abrir a capa e baixar.</span></div>}
            {!andando && <div className="quadro cor"><QuadroTitulo icone={RotateCcw} titulo="Pedir mudanças">Diga o que mudar; o resto é mantido o mais parecido possível.</QuadroTitulo>
              <Field label="O que mudar"><textarea className="ta" value={ajuste} onChange={(e) => setAjuste(e.target.value)} placeholder="Ex.: trocar o destaque Preços por Convênios e usar fotos mais claras nos posts" /></Field>
              <div className="et-linha" style={{ alignItems: "center" }}><button className="btn primary" disabled={busy || !ajuste.trim() || !!edita} onClick={pedir}><Send size={16} />Refazer o perfil</button><span className="small" style={{ flex: "1 1 200px" }}>{aviso}</span></div></div>}
            <div className="row small muted"><span className="grow">Montado em {fmtDateTime(p.em)}{p.editado ? " · textos editados pela equipe" : ""}</span>{doc?.anterior && !andando && <button className="btn sm" disabled={busy || !!edita} onClick={voltar}><Undo2 size={14} />Voltar à versão anterior</button>}</div>
          </div>
        </div>}
      </div>}
      {ver && <Modal title={ver.titulo} eyebrow={ver.capa ? "CAPA DO DESTAQUE" : "POST FICTÍCIO"} onClose={() => setVer(null)}>
        <img src={blobUrl(ver.id)} alt={ver.titulo} style={{ display: "block", maxWidth: "100%", maxHeight: "60vh", margin: "0 auto", borderRadius: 14 }} />
        {ver.texto && <p className="small muted" style={{ margin: 0 }}>{ver.texto}</p>}
        <a className="btn" style={{ alignSelf: "flex-start" }} href={blobUrl(ver.id)} target="_blank" rel="noreferrer">Abrir arquivo</a></Modal>}
    </section>
  );
}
