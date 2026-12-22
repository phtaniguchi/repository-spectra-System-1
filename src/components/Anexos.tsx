import { Paperclip } from "lucide-react";
import { blobUrl } from "@/lib/supabase";
import type { MidiaItem } from "@/lib/types";

/** Lista de arquivos enviados, com link para abrir. */
export default function Anexos({ itens }: { itens: MidiaItem[] }) {
  if (!itens.length) return null;
  return (
    <div className="row small anexos" style={{ gap: 12 }}>
      {itens.map((x) => <a key={x.id} href={blobUrl(x.id)} target="_blank" rel="noreferrer"><Paperclip size={13} aria-hidden="true" />{x.nome || "arquivo"}</a>)}
    </div>
  );
}
