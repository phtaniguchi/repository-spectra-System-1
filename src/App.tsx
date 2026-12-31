import { lazy, Suspense } from "react";
import { Navigate, Route, Routes, useParams } from "react-router-dom";
import { AuthProvider, useAuth } from "@/lib/auth";
import { ToastProvider } from "@/components/ui";
import { Shell } from "@/components/Shell";
import Login, { NewPassword, Pending } from "@/pages/Login";

const Home = lazy(() => import("@/pages/Home"));
const Approvals = lazy(() => import("@/pages/Approvals"));
const Crm = lazy(() => import("@/pages/Crm"));
const Clients = lazy(() => import("@/pages/Clients"));
const ClientLayout = lazy(() => import("@/pages/client/ClientLayout"));
const Onboarding = lazy(() => import("@/pages/client/Onboarding"));
const Creative = lazy(() => import("@/pages/client/Creative"));
const Content = lazy(() => import("@/pages/client/Content"));
const Deliveries = lazy(() => import("@/pages/client/Deliveries"));
const Social = lazy(() => import("@/pages/client/Social"));
const ClientTasks = lazy(() => import("@/pages/client/ClientTasks"));
const Brain = lazy(() => import("@/pages/client/Brain"));
const Daily = lazy(() => import("@/pages/Daily"));
const Tasks = lazy(() => import("@/pages/Tasks"));
const Files = lazy(() => import("@/pages/Files"));
const Agents = lazy(() => import("@/pages/agents/Agents"));
const Automations = lazy(() => import("@/pages/agents/Automations"));
const Runs = lazy(() => import("@/pages/agents/Runs"));
const Video = lazy(() => import("@/pages/agents/Video"));
const Designer = lazy(() => import("@/pages/agents/Designer"));
const Specialists = lazy(() => import("@/pages/agents/Specialists"));
const Finance = lazy(() => import("@/pages/Finance"));
const Team = lazy(() => import("@/pages/Team"));
const Portal = lazy(() => import("@/pages/Portal"));
const Demo = lazy(() => import("@/pages/Demo"));
const Conectar = lazy(() => import("@/pages/Conectar"));

/** Briefing, Visual e Datas viraram etapas do Onboarding; links antigos continuam funcionando. */
function EtapaDoOnboarding({ etapa }: { etapa: string }) {
  const { id } = useParams();
  return <Navigate to={`/clientes/${id}#${etapa}`} replace />;
}

function Gate() {
  const { session, me, loading, recovery } = useAuth();
  if (loading) return <div className="loading">Abrindo seu universo…</div>;
  if (recovery && session) return <NewPassword />;
  if (!session) return <Login />;
  if (!me || me.papel === "pendente" || me.suspenso) return <Pending />;
  if (me.papel === "demonstracao") return <Suspense fallback={<div className="loading">Loading…</div>}><Demo /></Suspense>;
  return (
    <Suspense fallback={<div className="loading">Carregando…</div>}>
      <Routes>
        <Route element={<Shell />}>
          <Route index element={<Home />} />
          <Route path="aprovacoes" element={<Approvals />} />
          <Route path="crm" element={<Crm />} />
          <Route path="clientes" element={<Clients />} />
          <Route path="clientes/:id" element={<ClientLayout />}>
            <Route index element={<Onboarding />} />
            <Route path="cerebro" element={<Brain />} />
            <Route path="briefing" element={<EtapaDoOnboarding etapa="briefing" />} />
            <Route path="visual" element={<EtapaDoOnboarding etapa="visual" />} />
            <Route path="datas" element={<EtapaDoOnboarding etapa="datas" />} />
            <Route path="central" element={<Creative />} />
            <Route path="conteudo" element={<Content />} />
            <Route path="entregas" element={<Deliveries />} />
            <Route path="redes" element={<Social />} />
            <Route path="tarefas" element={<ClientTasks />} />
            <Route path="mensagens" element={<Navigate to=".." relative="path" replace />} />
          </Route>
          <Route path="conteudo" element={<Daily />} />
          <Route path="tarefas" element={<Tasks />} />
          <Route path="tarefas/:clientId" element={<Tasks />} />
          <Route path="arquivos" element={<Files />} />
          <Route path="agentes" element={<Agents />} />
          <Route path="agentes/video" element={<Video />} />
          <Route path="agentes/designer" element={<Designer />} />
          <Route path="agentes/especialistas" element={<Specialists />} />
          <Route path="automacoes" element={<Automations />} />
          <Route path="execucoes" element={<Runs />} />
          <Route path="financeiro" element={<Finance />} />
          <Route path="financeiro/:aba" element={<Finance />} />
          <Route path="margem" element={<Navigate to="/financeiro/por-cliente" replace />} />
          <Route path="equipe" element={<Team />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Route>
      </Routes>
    </Suspense>
  );
}

export default function App() {
  return (
    <ToastProvider>
      <Routes>
        <Route path="/p/:token" element={<Suspense fallback={<div className="loading">Abrindo seu universo…</div>}><Portal /></Suspense>} />
        <Route path="/conectar/:token" element={<Suspense fallback={<div className="loading">Carregando…</div>}><Conectar /></Suspense>} />
        <Route path="*" element={<AuthProvider><Gate /></AuthProvider>} />
      </Routes>
    </ToastProvider>
  );
}
