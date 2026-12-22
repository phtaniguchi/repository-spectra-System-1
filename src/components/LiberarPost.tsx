import { useState } from "react";
import { Unlock } from "lucide-react";
import { liberarSemCliente } from "@/lib/cliente";
import { Confirm, errMsg, useToast } from "./ui";

/** Libera a publicação de um post quando o cliente não responde ou deixou na mão da equipe. */
export default function LiberarPost({ postId, titulo }: { postId: string; titulo?: string }) {
  const toast = useToast();
  const [perguntar, setPerguntar] = useState(false);
  const liberar = async () => {
    setPerguntar(false);
    try { await liberarSemCliente(postId); toast("Post liberado pela equipe. Já pode ser publicado."); } catch (e) { toast(errMsg(e)); }
  };
  return <>
    <button type="button" className="btn sm" onClick={() => setPerguntar(true)}><Unlock size={14} />Liberar sem o cliente</button>
    {perguntar && <Confirm text={`Liberar “${titulo || "este post"}” sem o ok do cliente?`} yes="Liberar" onNo={() => setPerguntar(false)} onYes={liberar} />}
  </>;
}
