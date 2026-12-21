import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { X } from "lucide-react";
import { blobUrl } from "@/lib/supabase";
import { initials } from "@/lib/format";

export function Modal({ title, eyebrow, onClose, children, footer, size, sub, solto }: {
  title: ReactNode; eyebrow?: string; onClose: () => void; children: ReactNode; footer?: ReactNode; size?: "wide" | "mid" | "post"; sub?: ReactNode;
  /** A janela traz o próprio cabeçalho e rodapé (telas do post). */
  solto?: boolean;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);
  // Só ao abrir: repetir a cada atualização da tela tiraria o cursor de quem está digitando.
  useEffect(() => {
    const alvo = solto ? ref.current : ref.current?.querySelector<HTMLElement>("input,select,textarea,button:not([aria-label='Fechar janela'])");
    alvo?.focus({ preventScroll: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return (
    <div className="overlay" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div ref={ref} tabIndex={-1} className={`modal ${size ?? ""}`} role="dialog" aria-modal="true" aria-label={typeof title === "string" ? title : undefined}>
        {!solto && <div className="modal-head">
          <div className="grow">
            {eyebrow && <p className="eb">{eyebrow}</p>}
            <h2 style={{ fontSize: 28 }}>{title}</h2>
            {sub && <div className="muted" style={{ marginTop: 4 }}>{sub}</div>}
          </div>
          <button className="btn icon" aria-label="Fechar janela" onClick={onClose}><X size={18} /></button>
        </div>}
        {children}
        {footer && <div className="row" style={{ borderTop: "1px solid var(--line-2)", paddingTop: 14 }}>{footer}</div>}
      </div>
    </div>
  );
}

export function Drawer({ title, eyebrow, onClose, children }: { title: string; eyebrow?: string; onClose: () => void; children: ReactNode }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);
  return (
    <>
      <div className="overlay" style={{ zIndex: 59 }} onClick={onClose} />
      <aside className="drawer" role="dialog" aria-modal="true" aria-label={title}>
        <div className="modal-head"><div className="grow">{eyebrow && <p className="eb">{eyebrow}</p>}<h2 style={{ fontSize: 24 }}>{title}</h2></div>
          <button className="btn icon" aria-label="Fechar" onClick={onClose}><X size={18} /></button></div>
        {children}
      </aside>
    </>
  );
}

export function Field({ label, hint, children, style }: { label: ReactNode; hint?: ReactNode; children: ReactNode; style?: React.CSSProperties }) {
  return <label className="field" style={style}>{label}{children}{hint && <span className="hint">{hint}</span>}</label>;
}

export function Empty({ title, children, action }: { title: string; children?: ReactNode; action?: ReactNode }) {
  return <div className="empty"><b>{title}</b>{children && <span>{children}</span>}{action}</div>;
}

export function Xp({ children }: { children: ReactNode }) { return <span className="xp">{children}</span>; }

export function Bar({ pct, color, style }: { pct: number; color?: string; style?: React.CSSProperties }) {
  return <div className="bar" style={style} role="progressbar" aria-valuenow={Math.round(pct)} aria-valuemin={0} aria-valuemax={100}>
    <i style={{ width: `${Math.max(0, Math.min(100, pct))}%`, background: color }} /></div>;
}

export function Ring({ pct, size = 96, label, color = "var(--violet)" }: { pct: number; size?: number; label?: ReactNode; color?: string }) {
  const inner = size * 0.77;
  return (
    <div style={{ width: size, height: size, borderRadius: "50%", background: `conic-gradient(${color} 0 ${pct * 3.6}deg, #efebe4 ${pct * 3.6}deg)`, display: "flex", alignItems: "center", justifyContent: "center", flex: "none" }}>
      <div style={{ width: inner, height: inner, borderRadius: "50%", background: "#fff", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", fontFamily: "var(--f-display)", fontWeight: 700, fontSize: size * 0.22 }}>{label ?? `${Math.round(pct)}%`}</div>
    </div>
  );
}

export function Avatar({ name, color = "var(--violet)", photo, size = 32, square }: { name?: string; color?: string | null; photo?: string | null; size?: number; square?: boolean }) {
  return (
    <span className="avatar" style={{ width: size, height: size, background: color ?? "var(--violet)", borderRadius: square ? size * 0.28 : "50%", fontSize: Math.max(10, size * 0.34) }} aria-hidden="true">
      {photo ? <img src={blobUrl(photo)} alt="" /> : initials(name)}
    </span>
  );
}

export function Seg<T extends string>({ value, options, onChange, label }: { value: T; options: { k: T; n: ReactNode }[]; onChange: (v: T) => void; label: string }) {
  return (
    <div className="seg" role="tablist" aria-label={label}>
      {options.map((o) => <button key={o.k} role="tab" aria-selected={value === o.k} onClick={() => onChange(o.k)}>{o.n}</button>)}
    </div>
  );
}

export function Chips({ options, value, onChange }: { options: string[]; value: string[]; onChange: (v: string[]) => void }) {
  return (
    <div className="row" style={{ gap: 6 }}>
      {options.map((o) => {
        const on = value.includes(o);
        return <button type="button" key={o} className={`chip ${on ? "on" : ""}`} aria-pressed={on} onClick={() => onChange(on ? value.filter((x) => x !== o) : [...value, o])}>{o}</button>;
      })}
    </div>
  );
}

export function Confirm({ text, onYes, onNo, yes = "Confirmar", danger }: { text: string; onYes: () => void; onNo: () => void; yes?: string; danger?: boolean }) {
  return (
    <Modal title={text} onClose={onNo} footer={<><span className="grow" /><button className="btn" onClick={onNo}>Cancelar</button><button className={`btn ${danger ? "dark" : "primary"}`} style={danger ? { background: "var(--danger)", borderColor: "var(--danger)" } : undefined} onClick={onYes}>{yes}</button></>}>
      <span />
    </Modal>
  );
}

// ---------- Toast com XP ----------
type ToastMsg = { id: number; text: string; xp?: number };
const ToastCtx = createContext<(text: string, xp?: number) => void>(() => {});
export function ToastProvider({ children }: { children: ReactNode }) {
  const [msgs, setMsgs] = useState<ToastMsg[]>([]);
  const push = useCallback((text: string, xp?: number) => {
    const id = Date.now() + Math.random();
    setMsgs((m) => [...m, { id, text, xp }]);
    setTimeout(() => setMsgs((m) => m.filter((x) => x.id !== id)), 3800);
  }, []);
  return (
    <ToastCtx.Provider value={push}>
      {children}
      <div aria-live="polite">
        {msgs.slice(-1).map((m) => <div className="toast" key={m.id}>{m.text}{m.xp ? <span className="xp">+{m.xp} XP</span> : null}</div>)}
      </div>
    </ToastCtx.Provider>
  );
}
export const useToast = () => useContext(ToastCtx);

export function errMsg(e: unknown) {
  const m = (e as { message?: string })?.message ?? String(e);
  if (/sem_permissao|row-level|permission/i.test(m)) return "Você não tem permissão para isso (ou só pode visualizar esta área). Peça ao Pedro em Equipe e acessos.";
  return "Não deu certo: " + m;
}
