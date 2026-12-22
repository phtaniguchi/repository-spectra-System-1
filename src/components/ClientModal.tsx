import { useState } from "react";
import { patchDoc, saveDoc, uploadFile } from "@/lib/db";
import { CORES_CLIENTE } from "@/lib/format";
import { SERVICOS, type Cliente, type Doc } from "@/lib/types";
import { Avatar, Chips, Confirm, Field, Modal, errMsg, useToast } from "./ui";

export default function ClientModal({ cliente, onClose }: { cliente?: Doc<Cliente>; onClose: () => void }) {
  const toast = useToast();
  const [d, setD] = useState<Cliente>(() => cliente ? { ...cliente } : { nome: "", status: "Ativo", tipo: "Recorrente", servicos: [], cor: CORES_CLIENTE[0] });
  const [confirm, setConfirm] = useState(false);
  const set = <K extends keyof Cliente>(k: K, v: Cliente[K]) => setD((x) => ({ ...x, [k]: v }));

  const foto = async (f?: File) => {
    if (!f) return;
    try { const up = await uploadFile(f); set("fotoId", up.id); toast("Foto enviada."); } catch (e) { toast(errMsg(e)); }
  };
  const salvar = async () => {
    if (!d.nome.trim()) { toast("Dê um nome ao cliente."); return; }
    try {
      const body = { ...d, nome: d.nome.trim(), atualizadoEm: new Date().toISOString() };
      if (cliente) await patchDoc<Cliente>("clientes", cliente.id, body);
      else await saveDoc<Cliente>("clientes", body);
      toast(cliente ? "Cliente atualizado." : "Novo universo criado.");
      onClose();
    } catch (e) { toast(errMsg(e)); }
  };
  const excluir = async () => {
    if (!cliente) return;
    try { await patchDoc<Cliente>("clientes", cliente.id, { excluido: true }); toast("Cliente movido para a lixeira."); onClose(); } catch (e) { toast(errMsg(e)); }
  };

  return (
    <>
      <Modal eyebrow="UMA MARCA, SEU PRÓPRIO UNIVERSO" title={cliente ? "Editar espaço do cliente." : "Novo cliente."} onClose={onClose}
        footer={<>{cliente && <button className="btn danger" onClick={() => setConfirm(true)}>Excluir cliente</button>}<span className="grow" /><button className="btn" onClick={onClose}>Cancelar</button><button className="btn primary" onClick={salvar}>Salvar cliente</button></>}>
        <div className="row nowrap" style={{ background: "var(--soft)", borderRadius: 14, padding: 12 }}>
          <Avatar name={d.nome || "S"} color={d.cor} photo={d.fotoId} size={56} square />
          <div className="grow small muted">Deixe este espaço com a cara da marca. Foto e cor ajudam a equipe a reconhecer cada cliente.{!cliente && " A foto também pode ser enviada depois."}</div>
          <label className="btn sm" style={{ cursor: "pointer" }}>{d.fotoId ? "Trocar foto" : "Enviar foto"}<input type="file" hidden accept="image/*" onChange={(e) => foto(e.target.files?.[0])} /></label>
        </div>
        <div className="grid g3">
          <Field label="Nome do cliente *"><input className="in" value={d.nome} onChange={(e) => set("nome", e.target.value)} placeholder="Nome da marca" /></Field>
          <Field label="Segmento / nicho"><input className="in" value={d.segmento ?? ""} onChange={(e) => set("segmento", e.target.value)} placeholder="Ex.: Cafeteria de cafés especiais" /></Field>
          <Field label="@ principal"><input className="in" value={d.handle ?? ""} onChange={(e) => set("handle", e.target.value)} placeholder="@nomedamarca" /></Field>
          <Field label="Status do cliente"><select className="sel" value={d.status} onChange={(e) => set("status", e.target.value as Cliente["status"])}><option>Ativo</option><option>Pausado</option><option>Encerrado</option></select></Field>
          <Field label="Tipo de contratação"><select className="sel" value={d.tipo} onChange={(e) => set("tipo", e.target.value as Cliente["tipo"])}><option>Recorrente</option><option>Pontual</option><option>Misto</option></select></Field>
          <Field label="Pasta do cliente no Drive"><input className="in" value={d.drive ?? ""} onChange={(e) => set("drive", e.target.value)} placeholder="https://drive.google.com/…" /></Field>
          <Field label="WhatsApp"><input className="in" type="tel" value={d.whatsapp ?? ""} onChange={(e) => set("whatsapp", e.target.value)} /></Field>
          <Field label="E-mail"><input className="in" type="email" value={d.email ?? ""} onChange={(e) => set("email", e.target.value)} /></Field>
          <Field label="Mensalidade (R$)" hint="Usada no cálculo de margem."><input className="in" type="number" min={0} value={d.meta?.mensalidade ?? ""} onChange={(e) => set("meta", { ...d.meta, mensalidade: Number(e.target.value) || 0 })} /></Field>
        </div>
        <Field label="Quem dá o ok final nos posts" hint={d.quemAprova === "equipe" ? "Depois de aprovado por vocês, o post já pode ser publicado. O cliente ainda vê tudo no portal." : "O post espera o ok do cliente no portal. Se ele não responder, vocês podem liberar cada post."}>
          <select className="sel" value={d.quemAprova ?? "cliente"} onChange={(e) => set("quemAprova", e.target.value as Cliente["quemAprova"])}><option value="cliente">O cliente aprova no portal</option><option value="equipe">A equipe aprova por ele</option></select></Field>
        <Field label="Cor do espaço">
          <div className="row" style={{ gap: 6 }}>
            <input type="color" aria-label="Cor do espaço" value={d.cor ?? "#9372d4"} onChange={(e) => set("cor", e.target.value)} style={{ width: 44, height: 36, border: 0, background: "none" }} />
            <input className="in" style={{ width: 110 }} aria-label="Código da cor" value={d.cor ?? ""} onChange={(e) => set("cor", e.target.value)} />
            {CORES_CLIENTE.map((c) => <button type="button" key={c} aria-label={`Usar cor ${c}`} onClick={() => set("cor", c)} style={{ width: 26, height: 26, borderRadius: "50%", border: d.cor === c ? "3px solid var(--ink)" : 0, background: c, cursor: "pointer" }} />)}
          </div>
        </Field>
        <Field label="Serviços do cliente"><Chips options={SERVICOS} value={d.servicos ?? []} onChange={(v) => set("servicos", v)} /></Field>
        <Field label="Meta de leads por mês" hint="O Analista compara os resultados com esta meta."><input className="in" type="number" min={0} style={{ width: 160 }} value={d.meta?.metaLeadsMes ?? ""} onChange={(e) => set("meta", { ...d.meta, metaLeadsMes: Number(e.target.value) || 0 })} /></Field>
      </Modal>
      {confirm && <Confirm danger text={`Mover ${cliente?.nome} para a lixeira?`} yes="Excluir cliente" onNo={() => setConfirm(false)} onYes={excluir} />}
    </>
  );
}
