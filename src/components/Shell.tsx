import { useEffect, useState, type ReactNode } from "react";
import { NavLink, Outlet, useLocation } from "react-router-dom";
import {
  Home, Inbox, Target, Orbit, CalendarDays, ListChecks, Folder, Bot, Workflow, Activity, Clapperboard, PenTool,
  Users, Wallet, Menu, Search, RefreshCw, Bell, LogOut, Lock, Laptop, Send, ChevronDown,
} from "lucide-react";
import { sb, uid } from "@/lib/supabase";
import { useAuth } from "@/lib/auth";
import { acessoDaRota, pode } from "@/lib/acesso";
import { contarFila } from "@/lib/fila";
import { useMacs, usePropostas } from "@/lib/especialistas";
import { usePerguntasDoDiretor } from "@/lib/diretor";
import DirectorRequest from "./DirectorRequest";
import PedidosAndamento from "./PedidosAndamento";
import { Avatar } from "./ui";
import { SpectraMark, SpectraName } from "./Brand";

function usePendingApprovals() {
  const [n, setN] = useState(0);
  useEffect(() => {
    let t: ReturnType<typeof setTimeout> | undefined;
    let vivo = true;
    const run = () => { contarFila().then((x) => { if (vivo) setN(x); }).catch(() => { /* sem acesso: fica sem contador */ }); };
    const depois = () => { clearTimeout(t); t = setTimeout(run, 400); };
    run();
    const ch = sb.channel(`aprov-count-${uid()}`).on("postgres_changes", { event: "*", schema: "public", table: "aprovacoes" }, depois)
      .on("postgres_changes", { event: "*", schema: "public", table: "posts" }, depois).subscribe();
    return () => { vivo = false; clearTimeout(t); sb.removeChannel(ch); };
  }, []);
  return n;
}

const Item = ({ to, icon, label, badge, end }: { to: string; icon: ReactNode; label: string; badge?: number | string; end?: boolean }) => (
  <NavLink to={to} end={end} className={({ isActive }) => `nav-item ${isActive ? "active" : ""}`}>
    {icon}<span style={{ flex: 1 }}>{label}</span>{badge ? <span className="nav-badge">{badge}</span> : null}
  </NavLink>
);

/** Um botão só para tudo o que é dos agentes. Abre ao clicar e já vem aberto quando a pessoa está numa dessas telas. */
function MenuAgentes({ ve, avisos }: { ve: (to: string) => boolean; avisos: number }) {
  const { pathname } = useLocation();
  const dentro = /^\/(agentes|automacoes|execucoes)(\/|$)/.test(pathname);
  const [aberto, setAberto] = useState(dentro);
  useEffect(() => setAberto(dentro), [dentro]);
  const ic = { size: 16, strokeWidth: 1.8 };
  const opcoes = [
    { to: "/agentes", end: true, icon: <Bot {...ic} />, label: "Central de agentes" },
    { to: "/agentes/especialistas", icon: <Laptop {...ic} />, label: "Diretor e pedidos", badge: avisos || undefined },
    { to: "/automacoes", icon: <Workflow {...ic} />, label: "Automações" },
    { to: "/execucoes", icon: <Activity {...ic} />, label: "Execuções e custos" },
    { to: "/agentes/video", icon: <Clapperboard {...ic} />, label: "Editor de vídeos" },
    { to: "/agentes/designer", icon: <PenTool {...ic} />, label: "Designer" },
  ].filter((o) => ve(o.to));
  if (!opcoes.length) return null;
  return (
    <div className="nav-group">
      <button type="button" className={`nav-item ${dentro && !aberto ? "active" : ""}`} aria-expanded={aberto} aria-controls="menu-agentes" onClick={() => setAberto(!aberto)}>
        <Bot size={18} strokeWidth={1.8} /><span style={{ flex: 1 }}>Agentes</span>
        {!aberto && avisos > 0 && ve("/agentes/especialistas") && <span className="nav-badge">{avisos}</span>}
        <ChevronDown className="nav-seta" size={16} aria-hidden="true" />
      </button>
      <div id="menu-agentes" className="nav-sub" hidden={!aberto}>{opcoes.map((o) => <Item key={o.to} {...o} />)}</div>
    </div>
  );
}

export function Sidebar({ open, onNavigate }: { open: boolean; onNavigate: () => void }) {
  const { me } = useAuth();
  const pend = usePendingApprovals();
  const { rows: propostas } = usePropostas();
  const propPend = me?.papel === "admin" ? propostas.filter((p) => p.status === "pendente").length : 0;
  const perguntas = usePerguntasDoDiretor();
  const ve = (to: string) => acessoDaRota(me, to) !== "nao";
  const ic = { size: 18, strokeWidth: 1.8 };
  return (
    <nav className={`sidebar ${open ? "open" : ""}`} aria-label="Navegação principal" onClick={(e) => { if ((e.target as HTMLElement).closest("a")) onNavigate(); }}>
      <NavLink to="/" className="brand">
        <SpectraMark size={30} title="Spectra" />
        <span className="brand-text"><SpectraName size={15} /><span>WORKSPACE</span></span>
      </NavLink>

      <div className="player">
        <div className="row nowrap">
          <Avatar name={me?.nome || me?.email} size={40} />
          <div className="grow"><div style={{ fontWeight: 600 }}>{me?.nome || me?.email}</div></div>
        </div>
      </div>

      <div className="nav-group">
        <span className="nav-label">OPERAÇÃO</span>
        <Item to="/" end icon={<Home {...ic} />} label="Quartel-general" />
        {ve("/aprovacoes") && <Item to="/aprovacoes" icon={<Inbox {...ic} />} label="Aprovações" badge={pend || undefined} />}
        {ve("/crm") && <Item to="/crm" icon={<Target {...ic} />} label="CRM & oportunidades" />}
        {ve("/clientes") && <Item to="/clientes" icon={<Orbit {...ic} />} label="Clientes" />}
        {ve("/conteudo") && <Item to="/conteudo" icon={<CalendarDays {...ic} />} label="Conteúdo diário" />}
        {ve("/tarefas") && <Item to="/tarefas" icon={<ListChecks {...ic} />} label="Tarefas & rotina" />}
        {ve("/arquivos") && <Item to="/arquivos" icon={<Folder {...ic} />} label="Arquivos" />}
      </div>
      <div className="nav-group">
        <span className="nav-label">NEGÓCIO</span>
        {ve("/financeiro") && <Item to="/financeiro" icon={<Wallet {...ic} />} label="Financeiro" />}
        {ve("/equipe") && <Item to="/equipe" icon={<Users {...ic} />} label="Equipe e acessos" />}
        <span className="nav-item locked"><Lock {...ic} />Inteligência<span style={{ marginLeft: "auto", fontSize: 10 }}>Em breve</span></span>
      </div>
      <MenuAgentes ve={ve} avisos={propPend + perguntas} />

      <div style={{ marginTop: "auto" }} className="col">
        <p style={{ margin: 0, padding: "0 10px", fontFamily: "var(--f-display)", fontSize: 13, color: "#a9a3bd" }}>Stay inspired,<br />never stop creating.</p>
        <div className="row nowrap" style={{ gap: 6 }}>
          <button className="btn icon" aria-label="Idioma: português" style={{ background: "var(--ink-2)", color: "var(--on-dark)", border: 0 }}>PT</button>
          <button className="btn icon" aria-label="Sair da conta" style={{ background: "var(--ink-2)", color: "var(--on-dark)", border: 0 }} onClick={() => sb.auth.signOut()}><LogOut size={16} /></button>
        </div>
      </div>
    </nav>
  );
}

const CRUMBS: [RegExp, string][] = [
  [/^\/$/, "Quartel-general"], [/^\/aprovacoes/, "Aprovações"], [/^\/crm/, "Comercial"], [/^\/clientes\/./, "Clientes / Espaço"],
  [/^\/clientes/, "Clientes"], [/^\/conteudo/, "Conteúdo diário"], [/^\/tarefas/, "Tarefas & rotina"], [/^\/arquivos/, "Arquivos"],
  [/^\/agentes\/video/, "Agentes / Editor de vídeos"], [/^\/agentes\/designer/, "Agentes / Designer"], [/^\/agentes\/especialistas/, "Agentes / Diretor e pedidos"], [/^\/agentes/, "Central de agentes"],
  [/^\/automacoes/, "Automações"], [/^\/execucoes/, "Execuções e custos"], [/^\/financeiro\/receitas/, "Financeiro / Receitas"], [/^\/financeiro\/despesas/, "Financeiro / Despesas"], [/^\/financeiro\/por-cliente/, "Financeiro / Por cliente"], [/^\/financeiro/, "Financeiro"], [/^\/equipe/, "Equipe e acessos"],
];

export function Topbar({ onMenu }: { onMenu: () => void }) {
  const { pathname } = useLocation();
  const crumb = CRUMBS.find(([r]) => r.test(pathname))?.[1] ?? "";
  const pend = usePendingApprovals();
  const { online } = useMacs();
  const { me } = useAuth();
  const [diretor, setDiretor] = useState(false);
  // Sem o botão no CRM (a venda é feita pela equipe) e na tela de um cliente (o pedido sai do Quartel-general ou do post).
  const semDiretor = /^\/(crm|clientes\/.)/.test(pathname);
  const [syncing, setSyncing] = useState(false);
  return (
    <header className="topbar">
      <button className="btn icon" aria-label="Abrir menu" onClick={onMenu}><Menu size={18} /></button>
      <div className="row muted" style={{ gap: 8 }}><span>Workspace</span><span aria-hidden="true">/</span><b style={{ color: "var(--text)" }}>{crumb}</b></div>
      <label className="row nowrap" style={{ flex: "1 1 260px", maxWidth: 460, background: "#fff", border: "1px solid var(--line)", borderRadius: 12, padding: "0 12px", height: 44 }}>
        <Search size={16} color="var(--muted)" aria-hidden="true" />
        <input aria-label="Busca global" placeholder="Buscar cliente, tarefa, post ou oportunidade…" style={{ border: 0, outline: 0, flex: 1, background: "transparent" }}
          onKeyDown={(e) => { if (e.key === "Enter") window.dispatchEvent(new CustomEvent("busca-global", { detail: (e.target as HTMLInputElement).value })); }} />
      </label>
      <div className="row" style={{ marginLeft: "auto" }}>
        {pode(me, "agentes", true) && !semDiretor && <button className="btn primary" onClick={() => setDiretor(true)}><Send size={16} />Falar com o Diretor</button>}
        <span className="row small" style={{ gap: 6, color: syncing ? "var(--warn)" : "var(--ok)" }}><span className="dot" role="img" aria-label={syncing ? "Atualizando" : "Tudo sincronizado"} title={syncing ? "Atualizando…" : "Tudo sincronizado"} style={{ background: "currentColor" }} /></span>
        <NavLink to="/agentes/especialistas" className="row small" style={{ gap: 6, textDecoration: "none", color: online.length ? "var(--ok)" : "var(--muted)" }} title="Especialistas que rodam no Mac do Pedro">
          <Laptop size={15} />{online.length ? "Mac do Pedro online" : "Mac do Pedro desligado"}</NavLink>
        <button className="btn icon" aria-label="Atualizar indicadores" onClick={() => { setSyncing(true); window.dispatchEvent(new Event("atualizar")); setTimeout(() => setSyncing(false), 900); }}><RefreshCw size={18} /></button>
        <NavLink to="/aprovacoes" className="btn icon" aria-label={`Aprovações, ${pend} pendentes`} style={{ position: "relative" }}>
          <Bell size={18} />{pend > 0 && <span style={{ position: "absolute", top: -6, right: -6, background: "var(--violet)", color: "#fff", fontSize: 11, fontWeight: 700, borderRadius: 999, padding: "2px 6px" }}>{pend}</span>}
        </NavLink>
      </div>
      {diretor && <DirectorRequest onClose={() => setDiretor(false)} />}
    </header>
  );
}

export function Shell() {
  const [open, setOpen] = useState(false);
  const { me } = useAuth();
  const { pathname } = useLocation();
  const acesso = acessoDaRota(me, pathname);
  return (
    <div className="shell">
      <Sidebar open={open} onNavigate={() => setOpen(false)} />
      <div className="content">
        <Topbar onMenu={() => setOpen((o) => !o)} />
        {acesso === "nao" ? <main className="main"><section className="card" style={{ maxWidth: 560 }}><p className="eb">ACESSO</p><h2 className="h2">Você não tem acesso a esta área.</h2>
            <p className="small muted" style={{ margin: 0 }}>Peça ao Pedro para liberar em Equipe e acessos.</p><NavLink to="/" className="btn" style={{ alignSelf: "flex-start" }}>Voltar ao Quartel-general</NavLink></section></main>
          : <>{acesso === "ver" && <div className="small" role="status" style={{ margin: "12px 28px 0", maxWidth: 1184, background: "#fff8e8", border: "1px solid #f2d99a", borderRadius: 12, padding: "8px 12px", color: "var(--amber-ink)" }}>Você só pode visualizar esta área. Para editar, peça ao Pedro em Equipe e acessos.</div>}<Outlet /></>}
        <footer className="row small muted" style={{ justifyContent: "space-between", padding: "12px 28px 28px", maxWidth: 1240 }}>
          <span>Feito para conectar ideias e resultados.</span><span style={{ letterSpacing: ".16em" }}>SPECTRA WORKSPACE</span>
        </footer>
      </div>
      <PedidosAndamento />
    </div>
  );
}
