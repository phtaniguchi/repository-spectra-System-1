// Estilo visual do carrossel. A lista é a mesma que o Mac usa; as imagens de exemplo saem de scripts/fotos-estilos.py.
import lista from "../../especialistas/verificador/estilos-carrossel.json";
import type { Post } from "./types";

export interface EstiloCarrossel { id: string; nome: string; desc: string; /** Precisa de foto em quase toda tela. */ fotos?: boolean }
export const ESTILOS_CARROSSEL = lista as EstiloCarrossel[];
export const nomeDoEstilo = (id?: string) => ESTILOS_CARROSSEL.find((e) => e.id === id)?.nome;
export const temEstilo = (p: Pick<Post, "canal" | "formato">) => p.formato === "Carrossel" && p.canal !== "Stories";

/** O Redator pode terminar a direção com "Estilo do carrossel: Caminho". */
export function estiloSugerido(direcao: string): string | undefined {
  const n = /^[\s*-]*estilo do carrossel:?\**:?\s*(.+?)[.*\s]*$/im.exec(direcao ?? "")?.[1].trim().toLowerCase();
  return n ? ESTILOS_CARROSSEL.find((e) => e.nome.toLowerCase() === n || e.id === n)?.id : undefined;
}
