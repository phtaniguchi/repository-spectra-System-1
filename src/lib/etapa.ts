import { useEffect, useRef, useState } from "react";
import { useLocation } from "react-router-dom";

const SOLTA = ["wheel", "touchstart", "keydown", "pointerdown"] as const;

/**
 * Etapa que abre e recolhe dentro do Onboarding. O link `#id` abre e rola até ela.
 * Enquanto os dados carregam ou a etapa está bloqueada, `aberto` fica null; depois vale `abrirSozinha`, até a pessoa mexer.
 */
export function useEtapa(id: string, loading: boolean, abrirSozinha = false, liberada = true) {
  const [aberto, setAberto] = useState<boolean | null>(null);
  const ref = useRef<HTMLElement>(null);
  const { hash, key } = useLocation();
  useEffect(() => { if (!loading && liberada) setAberto((x) => x ?? abrirSozinha); }, [loading, liberada]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (hash !== `#${id}` || loading) return;
    setAberto(true);
    const alinhar = () => {
      const el = ref.current;
      if (!el) return;
      // A barra do topo é fixa e muda de altura no celular: desconta para não cobrir o título.
      el.style.scrollMarginTop = `${(document.querySelector("header")?.getBoundingClientRect().height ?? 0) + 14}px`;
      el.scrollIntoView({ block: "start" });
    };
    // As seções de cima ainda podem crescer ao carregar: realinha por um instante, até a pessoa mexer na página.
    const t = setInterval(alinhar, 80);
    const parar = () => { clearInterval(t); clearTimeout(fim); SOLTA.forEach((e) => removeEventListener(e, parar)); };
    const fim = setTimeout(parar, 1500);
    SOLTA.forEach((e) => addEventListener(e, parar, { passive: true }));
    return parar;
  }, [hash, key, loading, id]);
  return { ref, aberto, setAberto };
}
