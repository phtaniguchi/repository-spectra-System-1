// Ícones simples das redes (o lucide não traz mais marcas).
export function Instagram({ size = 16, color = "currentColor" }: { size?: number; color?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden style={{ verticalAlign: "-2px" }}>
      <rect x="2.5" y="2.5" width="19" height="19" rx="5.5" /><circle cx="12" cy="12" r="4.3" /><circle cx="17.6" cy="6.4" r="1" fill={color} stroke="none" />
    </svg>
  );
}
export function Facebook({ size = 16, color = "currentColor" }: { size?: number; color?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill={color} aria-hidden style={{ verticalAlign: "-2px" }}>
      <path d="M13.5 21.5v-7.6h2.6l.4-3h-3V9c0-.9.3-1.5 1.6-1.5h1.6V4.8c-.3 0-1.2-.1-2.3-.1-2.3 0-3.9 1.4-3.9 4v2.2H7.9v3h2.6v7.6z" />
    </svg>
  );
}
export function TikTok({ size = 16, color = "currentColor" }: { size?: number; color?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={2.6} strokeLinecap="round" strokeLinejoin="round" aria-hidden style={{ verticalAlign: "-2px" }}>
      <path d="M13.5 3.5v12a4.2 4.2 0 1 1-4.2-4.2M13.5 3.5c.3 3 2.3 5 5.5 5.3" />
    </svg>
  );
}
export function YouTube({ size = 16, color = "currentColor" }: { size?: number; color?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden style={{ verticalAlign: "-2px" }}>
      <rect x="2" y="5" width="20" height="14" rx="4.5" /><path d="M10 9.200v5.600l4.8-2.800z" fill={color} />
    </svg>
  );
}
export function LinkedIn({ size = 16, color = "currentColor" }: { size?: number; color?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={2.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden style={{ verticalAlign: "-2px" }}>
      <path d="M5 10v9M10.5 19v-9M10.5 14c0-2.5 1.6-4 4-4s4 1.5 4 4v5" /><circle cx="5" cy="5" r="1.7" fill={color} stroke="none" />
    </svg>
  );
}
export const REDE_ICONE = { instagram: Instagram, facebook: Facebook, tiktok: TikTok, youtube: YouTube, linkedin: LinkedIn };
