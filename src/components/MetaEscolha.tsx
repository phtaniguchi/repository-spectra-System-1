import { useEffect, useState } from "react";
import { Facebook, Instagram } from "./RedeIcone";
import { confirmarContas, lerPedido, limparParametroMeta, type MetaPedido } from "@/lib/meta";
import { Avatar, Modal, errMsg, useToast } from "./ui";

/** Depois do login da Meta: mostra as contas autorizadas e a pessoa marca quais são deste cliente. */
export default function MetaEscolha({ estado, portal, onFim }: { estado: string; portal?: string; onFim: (ligadas: number) => void }) {
  const toast = useToast();
  const [p, setP] = useState<MetaPedido | null | undefined>(undefined);
  const [sel, setSel] = useState<string[]>([]);
  const [salvando, setSalvando] = useState(false);
  useEffect(() => {
    lerPedido(estado, portal).then((d) => {
      setP(d);
      // Se veio só uma página (e o Instagram dela), já deixa marcado.
      const naoLigadas = (d?.contas ?? []).filter((c) => !c.ja_ligada);
      const paginas = new Set(naoLigadas.map((c) => c.pagina_id ?? c.conta_id));
      if (paginas.size === 1) setSel(naoLigadas.map((c) => c.id));
    }).catch(() => setP(null));
  }, [estado, portal]);
  const fechar = (n = 0) => { limparParametroMeta(); onFim(n); };
  const confirmar = async () => {
    setSalvando(true);
    try { const n = await confirmarContas(estado, sel, portal); toast(n === 1 ? "1 conta conectada." : `${n} contas conectadas.`); fechar(n); }
    catch (e) { toast(errMsg(e).includes("pedido_expirado") ? "Este pedido venceu. Conecte de novo." : errMsg(e)); setSalvando(false); }
  };
  if (p === undefined) return null;
  const titulo = p?.cliente ? `Contas de ${p.cliente}` : "Conectar contas";
  if (!p || p.status !== "autorizado" || !p.contas.length) {
    const msg = !p ? "Não encontramos este pedido de conexão."
      : p.status === "expirado" ? "O pedido venceu (vale 30 minutos). Clique em conectar de novo."
      : p.status === "concluido" ? "Estas contas já foram conectadas."
      : p.erro ? `A Meta não concluiu a conexão: ${p.erro}`
      : "Nenhuma página do Facebook ou conta profissional do Instagram foi autorizada. Conecte de novo e marque as contas deste cliente.";
    return <Modal eyebrow="META" title={titulo} onClose={() => fechar()} footer={<button className="btn primary" onClick={() => fechar()}>Entendi</button>}><p>{msg}</p></Modal>;
  }
  const marcar = (id: string) => setSel((s) => s.includes(id) ? s.filter((x) => x !== id) : [...s, id]);
  return (
    <Modal eyebrow="META · ESCOLHA AS CONTAS" title={titulo} onClose={() => fechar()}
      footer={<><button className="btn" onClick={() => fechar()}>Cancelar</button><button className="btn primary" disabled={!sel.length || salvando} onClick={confirmar}>{salvando ? "Conectando…" : `Conectar ${sel.length || ""}`}</button></>}>
      <p className="small muted" style={{ margin: 0 }}>O login trouxe {p.contas.length === 1 ? "esta conta" : `estas ${p.contas.length} contas`}. Marque só as que são {p.cliente ? `de ${p.cliente}` : "deste cliente"}; as outras são descartadas.</p>
      <div className="col" style={{ gap: 6 }}>
        {p.contas.map((c) => (
          <label key={c.id} className="row nowrap" style={{ background: sel.includes(c.id) ? "var(--soft)" : "transparent", borderRadius: 12, padding: 8, cursor: "pointer" }}>
            <input type="checkbox" checked={sel.includes(c.id)} onChange={() => marcar(c.id)} />
            <Avatar name={c.usuario || c.nome} photo={c.foto} size={34} />
            <div className="grow"><b>{c.usuario ? `@${c.usuario}` : c.nome}</b>
              <div className="small muted">{c.rede === "instagram" ? <><Instagram size={12} /> Instagram</> : <><Facebook size={12} /> Página do Facebook</>}{c.usuario && c.nome ? ` · ${c.nome}` : ""}{c.ja_ligada ? " · já conectada (atualiza a conexão)" : ""}</div></div>
          </label>
        ))}
      </div>
    </Modal>
  );
}
