import { useState } from "react";
import { Link } from "react-router-dom";
import { AlertTriangle, ExternalLink, Loader2, Send } from "lucide-react";
import { patchDoc, recarregar } from "@/lib/db";
import { blobUrl } from "@/lib/supabase";
import { useMetaConexoes } from "@/lib/meta";
import { useMacs } from "@/lib/especialistas";
import { fmtDateTime, fmtHora } from "@/lib/format";
import { cancelarEnvio, contaRecusa, FORMATO_ENVIO, formatoDoPost, limiteDe, pedirPublicacao, PRAZO_MIN, pendencias, quandoDoPost, repetirEnvio, STATUS_ENVIO, useEnvios, type PublicacaoPedida } from "@/lib/publicar";
import { situacaoCapa } from "@/lib/capa";
import { useFila } from "@/lib/hooks";
import type { Post } from "@/lib/types";
import { Facebook, Instagram } from "./RedeIcone";
import { MexerNoPost } from "./MexerNoPost";
import { Modal, errMsg, useToast } from "./ui";

const Icone = ({ rede }: { rede: string }) => (rede === "facebook" ? <Facebook size={16} /> : <Instagram size={16} />);

/** O que vai ao ar, exatamente como o Revisor viu. Usado na fila de aprovação. */
export function PreviaPublicacao({ p, pendente }: { p: PublicacaoPedida; pendente: boolean }) {
  const passou = !p.quando || new Date(p.quando) <= new Date();
  const venceu = !!p.quando && limiteDe(p.quando) < new Date(); // programado: só sai até 15 minutos depois
  const noInsta = p.contas.some((c) => c.rede === "instagram"), movimento = p.midias.some((m) => m.video);
  return (
    <div className="pub">
      <div className="pub-midias">{p.midias.map((m, i) => m.tipo.startsWith("video/") || (m.video && noInsta)
        ? <video key={m.id} src={blobUrl(m.video ?? m.id)} controls preload="metadata" poster={m.video ? blobUrl(m.id) : p.capa_id ? blobUrl(p.capa_id) : undefined} aria-label={`Vídeo ${i + 1}`} />
        : <a key={m.id} href={blobUrl(m.id)} target="_blank" rel="noreferrer" title="Abrir em tamanho real"><img src={blobUrl(m.id)} alt={`Mídia ${i + 1}`} loading="lazy" /></a>)}{p.capa_id && <a href={blobUrl(p.capa_id)} target="_blank" rel="noreferrer" title="Abrir a capa em tamanho real"><img src={blobUrl(p.capa_id)} alt="Capa do Reels" loading="lazy" /></a>}</div>
      <div className="pub-info">
        <div className="pub-quando"><small>{!p.quando ? "Sem horário marcado" : !pendente ? "Horário pedido" : passou ? `O horário pedido já passou (${fmtDateTime(p.quando)})` : "Vai ao ar em"}</small><b>{pendente && venceu ? "Não sai mais" : pendente && passou ? "Assim que você aprovar" : p.quando ? fmtDateTime(p.quando) : "Logo após a aprovação"}</b></div>
        <div className="row" style={{ gap: 6 }}><span className="pill violet">{FORMATO_ENVIO[p.formato]}{p.midias.length > 1 ? ` · ${p.midias.length} mídias` : ""}</span>{p.contas.map((c) => <span key={c.rede + c.conta} className="pill"><Icone rede={c.rede} />{c.conta}</span>)}</div>
        {movimento && <span className="small muted">{!noInsta ? "O Facebook só aceita imagens em carrossel: este vai parado." : p.contas.some((c) => c.rede === "facebook") ? "Com movimento no Instagram. No Facebook, que só aceita imagens em carrossel, vai a versão parada." : "Carrossel com movimento e som."}</span>}
        {p.legenda && <div className="pub-legenda"><small>Legenda</small>{p.legenda}</div>}
        {pendente && <p className="pub-aviso">{venceu ? `Passou de ${PRAZO_MIN} minutos do horário marcado. Escolha outro horário no post.` : p.quando && passou ? `Ao aprovar, o post vai ao ar em cerca de 1 minuto. Só dá tempo até ${fmtHora(limiteDe(p.quando))}.` : passou ? "Ao aprovar, o post vai ao ar em cerca de 1 minuto." : `Ao aprovar, o post fica agendado e vai ao ar em ${fmtDateTime(p.quando)}. Aprove até ${fmtHora(limiteDe(p.quando!))}, senão ele não sai.`}</p>}
      </div>
    </div>
  );
}

/** Janela "Publicar nas redes" de um post já salvo. */
export default function PublicarPost({ id, post, modoInicial, onClose, onPedido, onData }: {
  id: string; post: Post; modoInicial?: "horario" | "ja"; onClose: () => void; onPedido: () => void; onData: (d: Pick<Post, "data" | "hora" | "mes">) => void;
}) {
  const toast = useToast();
  const { conexoes, carregando } = useMetaConexoes(post.clienteId);
  const { rows: envios, loading } = useEnvios(id);
  const { online } = useMacs();
  const [fora, setFora] = useState<string[] | null>(null); // contas desmarcadas
  const [dia, setDia] = useState(post.data ?? "");
  const [hora, setHora] = useState(post.hora || "10:00");
  const alvo = dia && hora ? quandoDoPost({ ...post, data: dia, hora }) : null;
  const futuro = !!alvo && alvo.getTime() > Date.now() + 60_000;
  const [modo, setModo] = useState<"horario" | "ja">(modoInicial ?? (futuro ? "horario" : "ja"));
  const [busy, setBusy] = useState(false);
  const { cartoes, demandas } = useFila(post.clienteId);
  const capa = situacaoCapa(post, id, cartoes, demandas).s;
  const falta = [...pendencias(post), ...(capa === "fazendo" ? ["Esperar a capa do Reels, ou escolher seguir sem ela na etapa Mídia"] : capa === "esperando" ? ["Aprovar: capa do Reels"] : [])];
  const ativos = envios.filter((e) => e.status !== "cancelado");
  const venceu = !ativos.length && envios[0]?.vencido_em ? envios[0] : null; // o último pedido perdeu o prazo
  const apertado = modo === "horario" && futuro && alvo!.getTime() < Date.now() + PRAZO_MIN * 60_000;
  const contas = conexoes.filter((c) => c.status !== "desconectada");
  const motivo = (cid: string) => { const c = contas.find((x) => x.id === cid)!; return ativos.some((e) => e.conexao_id === cid) ? "já tem publicação deste post" : contaRecusa(c, post); };
  const redesDoPost = post.redes.map((r) => r.toLowerCase());
  const marcada = (cid: string, rede: string) => !motivo(cid) && (fora ? !fora.includes(cid) : redesDoPost.includes(rede));
  const escolhidas = contas.filter((c) => marcada(c.id, c.rede));
  const alternar = (cid: string) => { const agora = contas.filter((c) => !marcada(c.id, c.rede)).map((c) => c.id); setFora(agora.includes(cid) ? agora.filter((x) => x !== cid) : [...agora, cid]); };

  const pedir = async () => {
    setBusy(true);
    try {
      if (modo === "horario" && (dia !== post.data || hora !== post.hora)) {
        const d = { data: dia, hora, mes: dia.slice(0, 7) };
        await patchDoc<Post>("posts", id, d); onData(d); recarregar("posts");
      }
      await pedirPublicacao(id, post, escolhidas, modo === "horario" ? alvo : null);
      toast(online.length ? "Enviado ao Revisor. Em alguns minutos aparece na fila de aprovação." : "Pedido guardado. O Revisor confere quando o Mac do Pedro ligar.");
      onPedido();
    } catch (e) { toast(errMsg(e)); } finally { setBusy(false); }
  };
  const fazer = async (f: (id: string) => Promise<void>, eid: string, ok: string) => { try { await f(eid); toast(ok); } catch (e) { toast(errMsg(e)); } };

  return (
    <Modal eyebrow={`${FORMATO_ENVIO[formatoDoPost(post)]} · ${post.canal}`.toUpperCase()} title="Publicar nas redes." onClose={onClose}
      footer={<><span className="grow" /><button className="btn" onClick={onClose}>Fechar</button>
        <button className="btn primary" disabled={busy || loading || !!falta.length || !escolhidas.length || (modo === "horario" && !futuro)} onClick={pedir}>{busy ? <Loader2 size={16} className="spin" /> : <Send size={16} />}{busy ? "Preparando as mídias…" : "Enviar para revisão"}</button></>}>
      {venceu && <div className="small col" role="status" style={{ background: "#fff8e8", color: "var(--amber-ink)", borderRadius: 12, padding: 10, gap: 4 }}><b className="row"><AlertTriangle size={14} />Este post não saiu</b><span>{venceu.erro}</span></div>}
      {!!ativos.length && <section className="col" aria-label="Publicações deste post">
        <b>Publicações deste post</b>
        {ativos.map((e) => { const [n, cor] = STATUS_ENVIO[e.status]; return (
          <div key={e.id} className="col" style={{ border: "1px solid var(--line)", borderRadius: 12, padding: 10, gap: 6 }}>
            <div className="row"><Icone rede={e.rede} /><b className="grow">{e.conta}</b><span className={`pill ${cor}`}>{n}</span></div>
            <div className="row small muted"><span className="grow">{e.publicado_em ? `Saiu em ${fmtDateTime(e.publicado_em)}${e.editado_em ? " · texto editado" : ""}` : e.quando ? `Para ${fmtDateTime(e.quando)}` : "Sai assim que for aprovada"}</span>
              {e.status === "aguardando_aprovacao" && <Link className="btn sm" to="/aprovacoes">Abrir a fila</Link>}
              {e.link && <a className="btn sm" href={e.link} target="_blank" rel="noreferrer"><ExternalLink size={14} />Ver o post</a>}
              {e.status === "erro" && !(e.limite && new Date(e.limite) < new Date()) && <button className="btn sm" onClick={() => fazer(repetirEnvio, e.id, "Vou tentar de novo.")}>Tentar de novo</button>}
              {["em_revisao", "aguardando_aprovacao", "agendado", "erro"].includes(e.status) && <button className="btn sm danger" onClick={() => fazer(cancelarEnvio, e.id, "Publicação cancelada.")}>Cancelar</button>}</div>
            {e.erro && <span className="small" style={{ color: "var(--danger)" }}>{e.erro}</span>}
            <MexerNoPost envio={e} />
          </div>); })}
      </section>}

      {!!falta.length && <div className="small col" style={{ background: "#fff8e8", color: "var(--amber-ink)", borderRadius: 12, padding: 10, gap: 4 }}><b className="row"><AlertTriangle size={14} />Antes de publicar</b>{falta.map((f) => <span key={f}>• {f}</span>)}{falta.some((f) => f.startsWith("Aprovar")) && <Link to={`/aprovacoes?post=${id}`}>As etapas são aprovadas na aba Aprovações</Link>}</div>}

      {capa === "pronta" && <div className="row nowrap small"><a href={blobUrl(post.etapas.midia.capa!.id)} target="_blank" rel="noreferrer" title="Abrir a capa em tamanho real"><img src={blobUrl(post.etapas.midia.capa!.id)} alt="Capa do Reels" style={{ width: 54, borderRadius: 8, display: "block" }} /></a><span>O vídeo sai com esta capa.</span></div>}
      <div className="field">Contas
        {carregando ? <span className="small muted">Carregando…</span> : contas.length ? contas.map((c) => { const m = motivo(c.id); return (
          <label key={c.id} className="row small"><input type="checkbox" disabled={!!m} checked={marcada(c.id, c.rede)} onChange={() => alternar(c.id)} /><Icone rede={c.rede} />{c.usuario ? `@${c.usuario}` : c.nome}{m && <span className="muted">({m})</span>}</label>); })
          : <span className="small">Nenhuma conta conectada. <Link to={`/clientes/${post.clienteId}/redes`}>Conectar na aba Redes</Link></span>}
      </div>
      <div className="field">Quando
        {/* Quem veio do botão de publicação já escolheu o modo lá: aqui não pergunta de novo. */}
        {!modoInicial && <label className="row small"><input type="radio" name="quando" checked={modo === "horario"} onChange={() => setModo("horario")} />Programar para um dia e horário</label>}
        {modo === "horario" && <div className="row" style={{ paddingLeft: modoInicial ? 0 : 24 }}>
          <input className="in" type="date" style={{ width: 170 }} aria-label="Dia da publicação" value={dia} onChange={(e) => setDia(e.target.value)} />
          <input className="in" type="time" style={{ width: 130 }} aria-label="Horário da publicação" value={hora} onChange={(e) => setHora(e.target.value)} />
          <span className="small muted">horário de Brasília</span>
          {!futuro && <span className="small" style={{ color: "var(--amber-ink)", fontWeight: 600 }}>{alvo ? "Este horário já passou. Escolha outro para programar." : "Escolha o dia e o horário."}</span>}</div>}
        {modo === "horario" && futuro && <span className="small" style={{ fontWeight: 400, ...(apertado ? { color: "var(--amber-ink)" } : {}) }}>{apertado ? "Falta pouco: o Revisor leva alguns minutos e depois você ainda precisa aprovar. " : ""}O post só sai até {fmtHora(limiteDe(alvo!))}, {PRAZO_MIN} minutos depois do horário. Se a aprovação não chegar a tempo, ele não sai e você escolhe outro horário.</span>}
        {!modoInicial ? <label className="row small"><input type="radio" name="quando" checked={modo === "ja"} onChange={() => setModo("ja")} />Publicar agora, assim que você aprovar na fila</label>
          : modo === "ja" && <span className="small" style={{ fontWeight: 400 }}>Publicar agora, assim que você aprovar na fila.</span>}
      </div>
      <span className="small muted">Nada vai ao ar agora. O Revisor confere a versão final, você aprova na fila e só então o post é publicado. Se o post mudar depois disso, a publicação é cancelada.</span>
      {escolhidas.some((c) => c.rede === "facebook") && <span className="small muted">Facebook: enquanto o app da Spectra estiver em modo de desenvolvimento na Meta, o post pode aparecer só para quem administra o app.</span>}
    </Modal>
  );
}
