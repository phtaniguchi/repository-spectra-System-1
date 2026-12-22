import { useRef, useState } from "react";
import { Link } from "react-router-dom";
import { ChevronDown, Orbit, Paperclip, Send, X } from "lucide-react";
import { recarregar, useRows } from "@/lib/db";
import { useAuth } from "@/lib/auth";
import { useClientes } from "@/lib/hooks";
import { useMacs } from "@/lib/especialistas";
import { ACEITA, MAX_ANEXOS, MAX_MB, anexosDe, apagarAnexos, enviarAnexos, recusarAnexo } from "@/lib/anexos";
import { DIRETOR, avisoDeEnvio, pedirAoDiretor, responderAoDiretor, saidaDoDiretor } from "@/lib/diretor";
import type { Demanda, MidiaItem } from "@/lib/types";
import Anexos from "./Anexos";
import { Avatar, errMsg, useToast } from "./ui";

const DIA = 24 * 60 * 60 * 1000;

/** O que o Diretor responde sobre o pedido, em uma frase. */
function fala(d: Demanda, ligado: boolean) {
  const s = saidaDoDiretor(d);
  if (d.status === "aguardando_resposta") return s.pergunta ?? "Preciso de mais uma informação.";
  if (d.status === "entregue") return [s.resumo, s.aviso].filter(Boolean).join(" ") || "Pedido repassado.";
  if (d.status === "em_producao") return "Estou lendo o seu pedido.";
  if (d.status === "erro") return "Não consegui distribuir este pedido. Abra os pedidos para tentar de novo.";
  if (d.status === "aguardando_cota") return "A assinatura do Claude chegou ao limite. Tento de novo em 1 hora.";
  return ligado ? "Recebi. Repasso em até 5 minutos." : "Pedido guardado. Repasso quando o Mac do Pedro ligar.";
}

/** Barra de conversa do Quartel-general: escreve, envia e vê a resposta do Diretor ali mesmo. */
export default function DirectorBar() {
  const toast = useToast();
  const { me } = useAuth();
  const { online, prontos } = useMacs();
  const { rows } = useRows<Demanda>("demandas", (q) => q.select("*").eq("agente_id", DIRETOR).eq("criado_por", me?.id ?? "").neq("status", "cancelada").order("criado_em", { ascending: false }).limit(20), [me?.id]);
  const { ativos: clientes } = useClientes();
  const [cli, setCli] = useState("");
  const escolhido = clientes.find((c) => c.id === cli);
  const [texto, setTexto] = useState("");
  const [files, setFiles] = useState<File[]>([]);
  const [novo, setNovo] = useState(false);
  const [busy, setBusy] = useState(false);
  const campo = useRef<HTMLTextAreaElement>(null);
  const arquivo = useRef<HTMLInputElement>(null);
  const ligado = online.length > 0 && prontos.has(DIRETOR);
  // Pergunta aberta vem primeiro; sem pergunta, o último pedido do dia.
  const ultimo = rows.find((d) => d.status === "aguardando_resposta") ?? rows.find((d) => Date.now() - new Date(d.criado_em).getTime() < DIA);
  const respondendo = !novo && ultimo?.status === "aguardando_resposta";

  const nomeCliente = clientes.find((c) => c.id === ultimo?.cliente_id)?.nome;

  const escolher = (lista: FileList | null) => {
    const novos: File[] = [];
    for (const f of Array.from(lista ?? [])) { const m = recusarAnexo(f); if (m) toast(m); else novos.push(f); }
    if (files.length + novos.length > MAX_ANEXOS) toast(`Até ${MAX_ANEXOS} arquivos por pedido.`);
    setFiles([...files, ...novos].slice(0, MAX_ANEXOS));
    if (arquivo.current) arquivo.current.value = ""; // permite escolher o mesmo arquivo de novo
    campo.current?.focus();
  };

  const enviar = async () => {
    if (!texto.trim() || busy) return;
    setBusy(true);
    let anexos: MidiaItem[] = [];
    try {
      anexos = await enviarAnexos(files);
      if (respondendo && ultimo) { await responderAoDiretor(ultimo, texto, anexos); toast("Resposta enviada ao Diretor."); }
      else { await pedirAoDiretor({ texto, clienteId: cli || null, anexos }); toast(avisoDeEnvio(ligado)); }
      recarregar("demandas");
      setTexto(""); setNovo(false); setFiles([]);
      if (campo.current) campo.current.style.height = "";
    } catch (e) { await apagarAnexos(anexos); toast(errMsg(e)); } finally { setBusy(false); }
  };

  return (
    <section className="diretor-barra" aria-label="Conversa com o Diretor">
      {ultimo && <div className="diretor-conversa" aria-live="polite">
        <p className="voce"><b>Você{nomeCliente ? ` (${nomeCliente})` : ""}:</b> {ultimo.instrucoes}</p>
        <Anexos itens={anexosDe(ultimo.entrada)} />
        <p className="ele"><b>Diretor:</b> {fala(ultimo, ligado)}</p>
        <div className="row small" style={{ gap: 14 }}><Link to="/agentes/especialistas">Ver pedidos</Link>
          {ultimo.status === "aguardando_resposta" && <button type="button" className="link" onClick={() => { setNovo(!novo); campo.current?.focus(); }}>{novo ? "Responder à pergunta" : "Fazer outro pedido"}</button>}</div>
      </div>}
      <form className="diretor-campo" onSubmit={(e) => { e.preventDefault(); enviar(); }}>
        {files.length > 0 && <ul className="diretor-arquivos" aria-label="Arquivos do pedido">{files.map((f, i) => (
          <li key={i}><Paperclip size={13} aria-hidden="true" /><span>{f.name}</span><small>{f.size < 1048576 ? `${Math.max(1, Math.round(f.size / 1024))} KB` : `${Math.round(f.size / 1048576)} MB`}</small>
            <button type="button" aria-label={`Tirar ${f.name}`} disabled={busy} onClick={() => setFiles(files.filter((_, j) => j !== i))}><X size={14} /></button></li>))}</ul>}
        {!respondendo && <div className={`diretor-cliente ${escolhido ? "on" : ""}`}>
          <span className="ic" aria-hidden="true">{escolhido ? <Avatar name={escolhido.nome} color={escolhido.fotoId ? "#fff" : (escolhido.cor || "var(--ink)")} photo={escolhido.fotoId} size={28} square /> : <Orbit size={18} />}</span>
          <select aria-label="Cliente do pedido" value={cli} onChange={(e) => setCli(e.target.value)}>
            <option value="">Escolher cliente</option>{clientes.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}</select>
          <ChevronDown className="seta" size={16} aria-hidden="true" />
        </div>}
        <button type="button" className={`diretor-anexo ${files.length ? "on" : ""}`} aria-label="Anexar arquivo" title={`Anexar vídeo, imagem, áudio ou PDF (até ${MAX_MB} MB cada)`} disabled={busy} onClick={() => arquivo.current?.click()}><Paperclip size={18} /></button>
        <input ref={arquivo} type="file" hidden multiple accept={ACEITA} onChange={(e) => escolher(e.target.files)} />
        <textarea ref={campo} rows={1} value={texto} aria-label={respondendo ? "Sua resposta ao Diretor" : "Pedido ao Diretor"}
          placeholder={respondendo ? "Escreva a resposta" : "Peça algo ao Diretor"}
          onChange={(e) => { setTexto(e.target.value); e.target.style.height = "auto"; e.target.style.height = `${Math.min(e.target.scrollHeight, 180)}px`; }}
          onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); enviar(); } }} />
        <button className="btn primary" disabled={busy || !texto.trim()}><Send size={16} /><span>{busy ? (files.length ? "Enviando arquivo…" : "Enviando…") : respondendo ? "Responder" : "Enviar"}</span></button>
      </form>
    </section>
  );
}
