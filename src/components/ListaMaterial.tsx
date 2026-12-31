// Posts com os textos aprovados que esperam as fotos para a arte começar.
import { useState } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, Clapperboard, Copy, FileText, Images, Sparkles } from "lucide-react";
import { fmtDay, plural } from "@/lib/format";
import { textoGravacao } from "@/lib/gravacao";
import { bancoDeFotos, escolhendoFotos, pedirFotos } from "@/lib/material";
import type { Arquivo, Demanda, Doc, Post } from "@/lib/types";
import MaterialPost from "./MaterialPost";
import { Empty, errMsg, useToast } from "./ui";

export default function ListaMaterial({ clienteId, posts, arquivos, demandas, onAbrir }: { clienteId: string; posts: Doc<Post>[]; arquivos: Doc<Arquivo>[]; demandas: Demanda[]; onAbrir: (p: Doc<Post>) => void }) {
  const toast = useToast(), [indo, setIndo] = useState(false);
  const banco = bancoDeFotos(arquivos).length, parados = posts.filter((p) => !escolhendoFotos(p.id, demandas)).length;
  const pedir = async () => { setIndo(true); try { const n = await pedirFotos(clienteId); toast(n ? `Procurando fotos para ${plural(n, "post", "posts")}.` : "Nenhum post novo para procurar."); } catch (e) { toast(errMsg(e)); } finally { setIndo(false); } };
  const lista = [...posts].sort((a, b) => `${a.data ?? "9"}${a.hora ?? ""}`.localeCompare(`${b.data ?? "9"}${b.hora ?? ""}`));
  return (
    <section className="ap-grupo grava" data-tom="marca">
      <header><span aria-hidden="true"><Images size={20} /></span><div className="grow"><h2>Esperando material <i>{lista.length}</i></h2>
        <p>Estáticos e carrosséis com os textos aprovados, de todos os meses. As fotos são escolhidas sozinhas no banco do cliente, e a arte começa em seguida. {banco ? `O banco tem ${plural(banco, "foto", "fotos")}.` : <>O banco deste cliente ainda não tem fotos: envie as da gravação, todas de uma vez, em <Link to={`/arquivos?cliente=${clienteId}`}>Arquivos</Link>.</>}</p></div>
        {!!banco && !!parados && <button className="btn primary" disabled={indo} onClick={pedir}><Sparkles size={16} />Escolher as fotos {parados === 1 ? "do post" : `dos ${parados} posts`}</button>}
        {!!lista.length && <button className="btn" onClick={async () => { try { await navigator.clipboard.writeText(textoGravacao(lista)); toast("Lista copiada, com os roteiros."); } catch { toast("Não deu para copiar neste navegador."); } }}><Copy size={16} />Copiar lista com roteiros</button>}</header>
      {lista.map((p) => <article key={p.id} className="card">
        <div className="row"><h3 className="grow">{p.titulo || "Sem título"}</h3><span className="pill">{p.formato}</span>{p.data && <span className="pill violet">Vai ao ar em {fmtDay(p.data)}</span>}<button className="btn sm" onClick={() => onAbrir(p)}>Abrir o post<ArrowRight size={14} /></button></div>
        <div className="grid g2">
          <div className="grava-texto"><b><FileText size={14} aria-hidden="true" />Roteiro</b><div className="md" style={{ whiteSpace: "pre-wrap" }}>{p.etapas.roteiro.texto || "Sem roteiro escrito."}</div></div>
          <div className="grava-texto"><b><Clapperboard size={14} aria-hidden="true" />Direção</b><div className="md" style={{ whiteSpace: "pre-wrap" }}>{p.etapas.direcao.texto || "Sem direção escrita."}</div></div>
        </div>
        <MaterialPost postId={p.id} post={p} arquivos={arquivos} demandas={demandas} garantirSalvo={async () => p.id} />
      </article>)}
      {!lista.length && <Empty title="Nenhum post esperando material.">Quando os textos de um estático ou carrossel forem aprovados, ele aparece aqui até ter fotos.</Empty>}
    </section>
  );
}
