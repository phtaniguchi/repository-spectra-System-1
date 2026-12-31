// Grade com as fotos do banco do cliente, para a equipe marcar as que vão para a arte.
import { useState } from "react";
import { Check, Search } from "lucide-react";
import { comoFoto, MAX_FOTOS } from "@/lib/material";
import { blobUrl } from "@/lib/supabase";
import type { Arquivo, Doc, MidiaItem } from "@/lib/types";

const PASSO = 24;
export default function EscolherFotos({ banco, valor, onMudar, max = MAX_FOTOS }: { banco: Doc<Arquivo>[]; valor: MidiaItem[]; onMudar: (f: MidiaItem[]) => void; max?: number }) {
  const [q, setQ] = useState(""), [ate, setAte] = useState(PASSO);
  const [deFora] = useState(() => valor.filter((x) => !banco.some((a) => a.assetId === x.id))); // enviadas dentro do post: também dá para tirar
  const busca = q.trim().toLowerCase();
  const lista = banco.filter((a) => !busca || `${a.nome} ${a.pasta} ${a.olhar?.desc ?? ""}`.toLowerCase().includes(busca));
  const alternar = (f: MidiaItem) => onMudar(valor.some((x) => x.id === f.id) ? valor.filter((x) => x.id !== f.id) : [...valor, f]);
  const marcar = (a: Doc<Arquivo>) => alternar(comoFoto(a));
  return (
    <div className="col" style={{ gap: 10 }} role="group" aria-label="Fotos do banco do cliente">
      <div className="row"><label className="ct-busca" style={{ flex: "1 1 200px" }}><Search size={16} aria-hidden="true" /><input className="in" aria-label="Buscar no banco de fotos" placeholder="Buscar pelo que aparece na foto…" value={q} onChange={(e) => { setQ(e.target.value); setAte(PASSO); }} /></label>
        <span className="small muted" role="status">{valor.length} de até {max}</span></div>
      <div className="ef-grade">{!busca && deFora.map((f) => { const on = valor.some((x) => x.id === f.id); return <button key={f.id} type="button" aria-pressed={on} aria-label={f.nome || "Foto do post"} disabled={!on && valor.length >= max} onClick={() => alternar(f)}><img src={blobUrl(f.id)} alt="" loading="lazy" />{on && <i><Check size={14} aria-hidden="true" /></i>}</button>; })}{lista.slice(0, ate).map((a) => { const n = valor.findIndex((x) => x.id === a.assetId); return (
        <button key={a.id} type="button" aria-pressed={n >= 0} aria-label={a.olhar?.desc || a.nome} title={a.olhar?.desc || a.nome} disabled={n < 0 && valor.length >= max} onClick={() => marcar(a)}><img src={blobUrl(a.assetId)} alt="" loading="lazy" />{n >= 0 && <i><Check size={14} aria-hidden="true" /></i>}</button>); })}</div>
      {!lista.length && <span className="small muted">{banco.length ? "Nenhuma foto com essa palavra." : "Este cliente ainda não tem fotos no banco."}</span>}
      {lista.length > ate && <button type="button" className="btn sm" style={{ alignSelf: "center" }} onClick={() => setAte(ate + PASSO)}>Ver mais fotos ({lista.length - ate})</button>}
    </div>
  );
}
