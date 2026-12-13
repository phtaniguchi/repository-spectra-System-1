import { useState } from "react";
import { Copy, Download, RefreshCw, Upload } from "lucide-react";
import { deleteDoc, patchDoc, saveDoc, uploadFile, useDocs } from "@/lib/db";
import { useAuth } from "@/lib/auth";
import { useClientes, usePosts } from "@/lib/hooks";
import { fmtDateTime } from "@/lib/format";
import type { Doc, MidiaItem, PedidoVideo } from "@/lib/types";
import AgentButton from "@/components/AgentButton";
import { Confirm, Empty, Field, Xp, errMsg, useToast } from "@/components/ui";

const FORMATOS = ["Reels orgânico", "Criativo de anúncio", "Seguir referência", "Stories", "Aula / explicação", "Vídeo institucional"];
const ENQ: { k: PedidoVideo["enquadramento"]; n: string; w: number; h: number }[] = [{ k: "9:16", n: "vertical", w: 18, h: 32 }, { k: "16:9", n: "horizontal", w: 36, h: 20 }, { k: "4:5", n: "feed", w: 24, h: 30 }, { k: "1:1", n: "quadrado", w: 26, h: 26 }];
const DIRETRIZES: Record<string, string[]> = {
  Começar: ["Primeiro vídeo, do jeito padrão", "Testar se a instalação deu certo"],
  Editar: ["Anúncio para Instagram e Facebook", "Reels de conteúdo", "Explicando com imagem em cima", "Tela verde", "Juntar várias tomadas"],
  "Com animação": ["Anúncio com animação", "Reels dinâmico", "VSL curta", "Aula com abertura de impacto", "Prova ocupando a tela", "Frases fortes escritas na tela", "Explicação animada em tela cheia", "Elemento pequeno sobreposto", "Barra digitando o pedido para IA", "Medidor com agulha", "Busca digitada com chamada", "Lista de pontos no bloco de notas", "Escolher o visual"],
  Referência: ["Medir um vídeo de referência", "Editar no estilo da referência"],
  Ajustar: ["Mudar só um trecho", "Tirar as pausas que sobraram", "Deixar mais curto", "Trocar o gancho", "Está parado", "Tem coisa demais na tela", "Texto em cima do rosto", "Palavra errada na legenda", "Animação num ponto específico", "Mudar de formato"],
  Som: ["Efeito sonoro só no essencial", "Som em cada animação", "Trilha no volume certo", "Usar a minha música", "Limpar barulho de fundo"],
  "Repetir e testar": ["Aprovado, pode seguir", "Mesmo estilo em outro vídeo", "Várias aberturas para testar", "Continuar de onde parou"],
  Celular: ["Editar o vídeo anexado", "Escolher o estilo pelo nome"],
  Conferir: ["Conferir antes de postar"],
  "Estilos de composição": ["Limpa", "Tela dividida", "Tela verde", "Com animações"],
  Legendas: ["Impacto", "Caixa na palavra", "Palavra gigante", "Pulso", "Fita", "Papelaria", "Discreta"],
  Ganchos: ["Manchete", "Tarjas", "Balão", "Marca-texto", "Vidro escuro"],
};
const vazio = (): PedidoVideo => ({ clienteId: "", formato: FORMATOS[0], enquadramento: "9:16", diretrizes: [], status: "Rascunho", anexos: { brutos: [], referencia: [], imagens: [] } });
const texto = (p: PedidoVideo, cliente?: string) => [`PEDIDO DE EDIÇÃO — ${cliente ?? ""}`, `Formato: ${p.formato} · ${p.enquadramento}`, p.duracao && `Duração: ${p.duracao}`, p.clique && `Clique leva para: ${p.clique}`, p.referencia && `Referência: ${p.referencia}`,
  `\nDiretrizes:\n${p.diretrizes.map((d) => `- ${d}`).join("\n")}`, p.direcionamento && `\nDirecionamento e ajustes:\n${p.direcionamento}`].filter(Boolean).join("\n");

export default function Video() {
  const { me } = useAuth();
  const toast = useToast();
  const { ativos: clientes } = useClientes();
  const { items: pedidos } = useDocs<PedidoVideo>("pedidos_video");
  const [p, setP] = useState<PedidoVideo>(vazio());
  const { items: posts } = usePosts(p.clienteId || "__nenhum");
  const [cat, setCat] = useState("Editar");
  const [selId, setSelId] = useState("");
  const [del, setDel] = useState(false);
  const sel = pedidos.find((x) => x.id === selId) ?? pedidos[0];
  const set = <K extends keyof PedidoVideo>(k: K, v: PedidoVideo[K]) => setP((x) => ({ ...x, [k]: v }));

  const criar = async () => {
    if (!p.clienteId) { toast("Selecione um cliente."); return; }
    try { const id = await saveDoc<PedidoVideo>("pedidos_video", { ...p, solicitadoPor: me?.nome || me?.email, em: new Date().toISOString() }, (p as Doc<PedidoVideo>).id); setSelId(id); setP(vazio()); toast("Pedido criado na fila."); }
    catch (e) { toast(errMsg(e)); }
  };
  const anexar = async (campo: keyof NonNullable<PedidoVideo["anexos"]>, files: FileList | null) => {
    if (!files || !sel) return;
    try {
      const novos: MidiaItem[] = [];
      for (const f of Array.from(files)) { if (f.size > 90e6) { toast(`${f.name} passa de 90 MB.`); continue; } const u = await uploadFile(f); novos.push({ id: u.id, nome: u.nome, tipo: u.tipo }); }
      const anexos = { brutos: [], referencia: [], imagens: [], ...sel.anexos };
      await patchDoc<PedidoVideo>("pedidos_video", sel.id, { anexos: { ...anexos, [campo]: [...anexos[campo], ...novos] } });
      toast("Anexos enviados.");
    } catch (e) { toast(errMsg(e)); }
  };
  const nomeCli = (id: string) => clientes.find((c) => c.id === id)?.nome;

  return (
    <main className="main">
      <section className="page-head"><div className="grow"><p className="eb">SPECTRA / AGENTES DE CRIAÇÃO</p><h1 className="h1">Editor de vídeos.</h1><p className="muted" style={{ margin: 0 }}>Da gravação à entrega, com a direção de cada cliente.</p></div>
        <div className="card dark" style={{ padding: "12px 16px", minWidth: 260 }}><span className="eb">CONQUISTA · DIRETOR DE CENA</span><div className="bar"><i style={{ width: `${Math.min(100, (pedidos.filter((x) => x.status === "Aprovado").length / 10) * 100)}%`, background: "var(--amber)" }} /></div><span className="small" style={{ color: "var(--on-dark-2)" }}>{pedidos.filter((x) => x.status === "Aprovado").length} de 10 pedidos aprovados</span></div></section>

      <div className="row" style={{ alignItems: "flex-start", gap: 18 }}>
        <section className="card" style={{ flex: "3 1 560px" }}>
          <div className="row"><div className="grow"><p className="eb">NOVO PEDIDO</p><h2 className="h2">Pedido de edição</h2><span className="small muted">Prepare a direção do vídeo para a equipe editar no Mac.</span></div></div>
          <div className="grid g2">
            <Field label="Cliente"><select className="sel" value={p.clienteId} onChange={(e) => set("clienteId", e.target.value)}><option value="">Selecione um cliente</option>{clientes.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}</select></Field>
            <Field label="Formato"><select className="sel" value={p.formato} onChange={(e) => set("formato", e.target.value)}>{FORMATOS.map((f) => <option key={f}>{f}</option>)}</select></Field>
          </div>
          <div className="field">Enquadramento<div className="grid g4" role="radiogroup">{ENQ.map((e) => (
            <button key={e.k} role="radio" aria-checked={p.enquadramento === e.k} onClick={() => set("enquadramento", e.k)} className="col" style={{ alignItems: "center", border: p.enquadramento === e.k ? "2px solid var(--violet)" : "1px solid var(--line)", background: p.enquadramento === e.k ? "var(--violet-soft)" : "#fff", borderRadius: 12, padding: 10, cursor: "pointer", gap: 6 }}>
              <span style={{ width: e.w, height: e.h, border: "2px solid currentColor", borderRadius: 4 }} /><span className="small"><b>{e.k}</b> · {e.n}</span></button>))}</div></div>
          <div className="grid g2">
            <Field label="Duração desejada (opcional)"><input className="in" value={p.duracao ?? ""} onChange={(e) => set("duracao", e.target.value)} placeholder="Ex.: até 60 segundos" /></Field>
            <Field label="Vincular ao post do calendário"><select className="sel" value={p.postId ?? ""} onChange={(e) => set("postId", e.target.value)} disabled={!p.clienteId}><option value="">{p.clienteId ? "Sem vínculo" : "Selecione um cliente primeiro"}</option>{posts.map((x) => <option key={x.id} value={x.id}>{x.data} · {x.titulo}</option>)}</select></Field>
            <Field label="Para onde vai o clique (opcional)"><input className="in" value={p.clique ?? ""} onChange={(e) => set("clique", e.target.value)} placeholder="Ex.: link da oferta ou botão Saiba mais" /></Field>
            <Field label="Link do vídeo de referência (opcional)"><input className="in" type="url" value={p.referencia ?? ""} onChange={(e) => set("referencia", e.target.value)} placeholder="https://…" /></Field>
          </div>
          <span className="small muted">O link fica no briefing. Para a edição automática usar a referência, anexe o vídeo ao pedido na fila.</span>
          <b>Diretrizes de edição</b><span className="small muted">Selecione quantas precisar. Elas entram na descrição, onde você completa os campos entre colchetes.</span>
          <div className="row" role="tablist" style={{ gap: 6 }}>{Object.keys(DIRETRIZES).map((k) => <button key={k} role="tab" aria-selected={cat === k} className={`chip ${cat === k ? "on" : ""}`} onClick={() => setCat(k)}>{k} <span className="muted">{DIRETRIZES[k].filter((d) => p.diretrizes.includes(d)).length || DIRETRIZES[k].length}</span></button>)}</div>
          <div className="grid g2" style={{ gap: 8 }}>{DIRETRIZES[cat].map((d) => { const on = p.diretrizes.includes(d); return (
            <label key={d} className="row nowrap" style={{ border: on ? "2px solid var(--violet)" : "1px solid var(--line)", background: on ? "var(--violet-soft)" : "#fff", borderRadius: 12, padding: 10 }}><input type="checkbox" checked={on} onChange={() => set("diretrizes", on ? p.diretrizes.filter((x) => x !== d) : [...p.diretrizes, d])} />{d}</label>); })}</div>
          <Field label="Direcionamento e ajustes"><textarea className="ta" style={{ minHeight: 100 }} value={p.direcionamento ?? ""} onChange={(e) => set("direcionamento", e.target.value)} placeholder="Ritmo desejado, foco da mensagem, trecho importante, CTA, legenda e referências…" /></Field>
          <div className="row">
            <button className="btn primary" onClick={criar}>Criar pedido</button>
            <button className="btn" onClick={() => { const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([texto(p, nomeCli(p.clienteId))], { type: "text/plain" })); a.download = "pedido-de-edicao.txt"; a.click(); }}><Download size={16} />Baixar pedido</button>
            <button className="btn" onClick={() => navigator.clipboard.writeText(texto(p, nomeCli(p.clienteId))).then(() => toast("Pedido copiado."))}><Copy size={16} />Copiar pedido</button>
            <AgentButton className="btn" agente="editor_video" acao="preparar_pedido" clienteId={p.clienteId || null} disabled={!p.clienteId} entrada={() => ({ rascunho: p })}>Pedir ao Editor de vídeo para completar</AgentButton>
          </div>
        </section>

        <section className="card" style={{ flex: "2 1 340px" }}>
          <div className="row"><div className="grow"><p className="eb">FILA DE EDIÇÃO</p><h2 className="h2">Do envio à aprovação</h2></div><button className="btn icon" aria-label="Atualizar fila" onClick={() => window.dispatchEvent(new Event("atualizar"))}><RefreshCw size={16} /></button></div>
          <span className="small muted">A equipe acompanha o pedido desde o envio até a aprovação.</span>
          <Field label="Pedido"><select className="sel" value={sel?.id ?? ""} onChange={(e) => setSelId(e.target.value)}>{!pedidos.length && <option value="">Selecione um pedido</option>}{pedidos.map((x) => <option key={x.id} value={x.id}>{nomeCli(x.clienteId)} · {x.formato} · {x.status}</option>)}</select></Field>
          {sel ? <>
            <div className="row nowrap"><div className="grow"><b>{nomeCli(sel.clienteId)} · {sel.formato}</b><div className="small muted">{sel.status} · solicitado por {sel.solicitadoPor} · {fmtDateTime(sel.em)}</div></div></div>
            <select className="sel" aria-label="Situação do pedido" value={sel.status} onChange={(e) => patchDoc<PedidoVideo>("pedidos_video", sel.id, { status: e.target.value as PedidoVideo["status"] })}>{["Rascunho", "Na fila", "Editando", "Em revisão", "Aprovado"].map((s) => <option key={s}>{s}</option>)}</select>
            <div className="row"><button className="btn" style={{ flex: 1 }} onClick={() => { setP({ ...sel }); }}>Editar pedido</button><button className="btn danger" style={{ flex: 1 }} onClick={() => setDel(true)}>Excluir da produção</button></div>
            {([["brutos", "Vídeos brutos", ".mp4,.mov,.webm"], ["referencia", "Vídeo de referência", ".mp4,.mov,.webm"], ["imagens", "Imagens e prints", ".jpg,.jpeg,.png,.webp"]] as const).map(([k, n, acc]) => (
              <label key={k} className="col" style={{ border: "1.5px dashed #cfc8dc", borderRadius: 12, background: "var(--soft)", padding: 12, cursor: "pointer", gap: 2 }}>
                <span className="row nowrap"><Upload size={14} /><b className="small">{n}</b><span className="grow" /><span className="small muted">{sel.anexos?.[k]?.length ?? 0}</span></span>
                <span className="small muted">{acc.replace(/,/g, ", ")} · até 90 MB por arquivo</span><input type="file" hidden multiple accept={acc} onChange={(e) => anexar(k, e.target.files)} /></label>))}
            <button className="btn dark" style={{ minHeight: 52 }} onClick={() => patchDoc<PedidoVideo>("pedidos_video", sel.id, { status: "Na fila" }).then(() => toast("Pedido enviado para a fila do Mac."))}>Iniciar edição no Mac</button>
            <span className="small muted">A ligação com o app de edição do Mac ainda precisa ser apontada para esta versão; até lá, a situação do pedido é atualizada aqui. <Xp>Aprovado conta para Diretor de cena</Xp></span>
          </> : <Empty title="Nenhum pedido na fila." />}
        </section>
      </div>
      {del && sel && <Confirm danger text="Excluir este pedido da produção?" yes="Excluir" onNo={() => setDel(false)} onYes={async () => { await deleteDoc("pedidos_video", sel.id); setDel(false); setSelId(""); toast("Pedido excluído."); }} />}
    </main>
  );
}
