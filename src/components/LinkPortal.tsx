import { Copy } from "lucide-react";
import { copiarPortal } from "@/lib/cliente";
import { errMsg, useToast } from "./ui";

/** Botão para mandar o portal ao cliente. */
export default function LinkPortal({ clienteId, className = "btn sm" }: { clienteId: string; className?: string }) {
  const toast = useToast();
  return <button type="button" className={className} onClick={async () => {
    try { toast(await copiarPortal(clienteId) ? "Link do portal copiado. É só mandar para o cliente." : "Este cliente ainda não tem link. Crie em Clientes, no botão Portal do cliente."); } catch (e) { toast(errMsg(e)); }
  }}><Copy size={14} />Copiar link do portal</button>;
}
