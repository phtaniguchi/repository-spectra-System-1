import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { AlertTriangle, Check, ChevronDown, ChevronUp, CirclePause, Loader2, MessageCircleQuestion, RotateCcw, X } from "lucide-react";
import { useAndamento, type Andamento, type Estado } from "@/lib/andamento";
import { mudarDemanda } from "@/lib/especialistas";
import { recarregar } from "@/lib/db";
import { useClientes } from "@/lib/hooks";
import { plural } from "@/lib/format";
import { errMsg, useToast } from "./ui";

const GUARDA = "pedidos-dispensados";
const ler = (): string[] => { try { const x = JSON.parse(localStorage.getItem(GUARDA) ?? "[]"); return Array.isArray(x) ? x : []; } catch { return []; } };
const chave = (x: Andamento) => `${x.id}:${x.estado}`;

const Icone = ({ e, size = 18 }: { e: Estado; size?: number }) => {
  const p = { size, "aria-hidden": true } as const;
  return e === "andando" ? <Loader2 {...p} className="spin" /> : e === "pronto" ? <Check {...p} strokeWidth={3} /> : e === "erro" ? <AlertTriangle {...p} /> : e === "pergunta" ? <MessageCircleQuestion {...p} /> : <CirclePause {...p} />;
};

function tempo(iso: string, agora: number) {
  const m = Math.floor((agora - new Date(iso).getTime()) / 60_000);
  return m < 1 ? "agora" : m < 60 ? `há ${m} min` : m < 1440 ? `há ${Math.floor(m / 60)} h` : `há ${plural(Math.floor(m / 1440), "dia", "dias")}`;
}

/** A frase do botão recolhido: primeiro o que pede um clique, depois o que está andando. */
function resumo(l: Andamento[]): [Estado, string] {
  const n = (e: Estado) => l.filter((x) => x.estado === e).length;
  if (n("pergunta")) return ["pergunta", "O Diretor tem uma pergunta"];
  if (n("erro")) return ["erro", plural(n("erro"), "pedido não deu certo", "pedidos não deram certo")];
  const a = n("andando"), p = n("pronto"), s = n("parado");
  if (a) return ["andando", `${plural(a, "pedido", "pedidos")} em andamento${p ? ` · ${plural(p, "pronto", "prontos")}` : ""}`];
  if (p) return ["pronto", `${plural(p, "pedido pronto", "pedidos prontos")}${s ? ` · ${s} esperando` : ""}`];
  return ["parado", `${plural(s, "pedido", "pedidos")} esperando`];
}

/** Fica no canto de todas as telas: abre sozinho quando um pedido é enviado e mostra o caminho até Aprovações. */
export default function PedidosAndamento() {
  const toast = useToast();
  const { itens, agora, carregando, falhou } = useAndamento();
  const { items: clientes } = useClientes();
  const [fora, setFora] = useState<string[]>(ler);
  const [aberto, setAberto] = useState(false);
  const [novo, setNovo] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const vistos = useRef<Set<string> | null>(null);
  const fechar = useRef<ReturnType<typeof setTimeout>>();
  const segurar = () => clearTimeout(fechar.current);

  // Pedido que não existia quando a tela abriu = acabou de ser enviado. Mostra e recolhe sozinho se a pessoa não mexer.
  const ids = itens.map((x) => x.id).join();
  useEffect(() => {
    if (carregando || falhou) return;
    const antes = vistos.current;
    vistos.current = new Set([...(antes ?? []), ...itens.map((x) => x.id)]);
    const chegou = antes && itens.find((x) => !antes.has(x.id) && !x.automatico);
    if (!chegou) return;
    setNovo(chegou.id); setAberto(true);
    segurar(); fechar.current = setTimeout(() => { setAberto(false); setNovo(null); }, 9000);
  }, [ids, carregando, falhou]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => segurar, []);

  const lista = itens.filter((x) => !fora.includes(chave(x)));
  if (novo) lista.sort((a, b) => Number(b.id === novo) - Number(a.id === novo));
  if (!lista.length) return null;
  const [estado, frase] = resumo(lista);

  const dispensar = (x: Andamento) => {
    const n = [...fora, chave(x)].slice(-200);
    setFora(n);
    try { localStorage.setItem(GUARDA, JSON.stringify(n)); } catch { /* sem armazenamento: vale só agora */ }
  };
  const refazer = async (id: string) => {
    setBusy(true);
    try { await mudarDemanda(id, "na_fila"); toast("De volta na fila."); } catch (e) { toast(errMsg(e)); } finally { setBusy(false); recarregar("demandas"); }
  };

  return (
    <aside className={`andamento ${aberto ? "aberto" : ""}`} aria-label="Andamento dos seus pedidos" onPointerEnter={segurar} onPointerDown={segurar} onFocus={segurar}>
      {aberto && <ul id="andamento-lista">{lista.map((x) => {
        const cli = clientes.find((c) => c.id === x.clienteId)?.nome;
        return (
          <li key={x.id} data-estado={x.estado}>
            <span className="an-ic"><Icone e={x.estado} /></span>
            <div className="an-corpo">
              {x.id === novo && <small className="an-novo">Pedido enviado</small>}
              <b>{x.titulo}</b>
              <small>{cli ?? "Geral"} · {tempo(x.criadoEm, agora)}</small>
              <ol className="an-passos" aria-label={`Etapa ${x.passo + 1} de 3`}>{["Enviado", "Em produção", x.fim].map((p, i) => <li key={p} className={i < x.passo || x.passo === 2 ? "ok" : i === x.passo ? "agora" : ""} aria-current={i === x.passo ? "step" : undefined}>{p}</li>)}</ol>
              <p>{x.texto}</p>
              {(x.link || x.refazer) && <div className="row" style={{ gap: 8 }}>
                {x.refazer && <button type="button" className="btn sm" disabled={busy} onClick={() => refazer(x.refazer!)}><RotateCcw size={14} />Tentar de novo</button>}
                {x.link && <Link className={`btn sm ${x.estado === "pronto" || x.estado === "pergunta" ? "primary" : ""}`} to={x.link.to} onClick={() => setAberto(false)}>{x.link.label}</Link>}</div>}
            </div>
            {(x.estado === "pronto" || x.estado === "erro") && <button type="button" className="an-x" aria-label={`Tirar da lista: ${x.titulo}`} onClick={() => dispensar(x)}><X size={15} /></button>}
          </li>);
      })}</ul>}
      <button type="button" className="an-botao" data-estado={estado} aria-expanded={aberto} aria-controls="andamento-lista" onClick={() => { segurar(); setNovo(null); setAberto(!aberto); }}>
        <Icone e={estado} /><span role="status">{frase}</span>{aberto ? <ChevronDown size={16} aria-hidden="true" /> : <ChevronUp size={16} aria-hidden="true" />}
      </button>
    </aside>
  );
}
