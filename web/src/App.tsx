import { type ReactNode } from "react";
import { Activity, BotMessageSquare, ClipboardCheck, FileStack, FolderKanban, LayoutDashboard, ScrollText, Settings as SettingsIcon, ShieldAlert, FlaskConical } from "lucide-react";
import { SessionProvider, useHashRoute, useSession } from "./lib/session";
import { Avatar, cx, Toast } from "./components/ui";
import { Dashboard } from "./pages/Dashboard";
import { Assistant } from "./pages/Assistant";
import { Applications } from "./pages/Applications";
import { Templates } from "./pages/Templates";
import { Monitor } from "./pages/Monitor";
import { Logs } from "./pages/Logs";
import { Settings } from "./pages/Settings";
import { Approvals } from "./pages/Approvals";

const NAV = [
  { id: "dashboard", label: "Dashboard", icon: LayoutDashboard },
  { id: "assistant", label: "AI Assistant", icon: BotMessageSquare },
  { id: "applications", label: "My Applications", icon: FolderKanban },
  { id: "templates", label: "Form Templates", icon: FileStack },
  { id: "approvals", label: "Approvals", icon: ClipboardCheck, approver: true },
  { id: "monitor", label: "Workflow Monitor", icon: Activity, admin: true },
  { id: "logs", label: "Agent Execution Logs", icon: ScrollText, admin: true },
  { id: "settings", label: "Settings", icon: SettingsIcon, admin: true },
];

function Shell({ children, route }: { children: ReactNode; route: string }) {
  const { employees, me, system, switchEmployee, toastState, clearToast } = useSession();
  return (
    <div className="flex h-full">
      <aside className="hidden w-60 shrink-0 flex-col border-r border-slate-200 bg-white md:flex">
        <div className="flex items-center gap-2.5 px-5 py-5">
          <span className="grid size-8 place-items-center rounded-lg bg-brand-600 text-white">
            <svg viewBox="0 0 32 32" className="size-5"><path d="M9 10h14M9 16h14M9 22h8" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" /></svg>
          </span>
          <div className="leading-tight">
            <p className="text-sm font-semibold text-slate-900">Forms Assistant</p>
            <p className="text-[11px] text-slate-500">Contoso internal</p>
          </div>
        </div>
        <nav className="flex-1 space-y-0.5 px-3" aria-label="Main">
          {NAV.filter((n) => (!n.admin || me?.isAdmin) && (!n.approver || me?.isApprover)).map((n) => {
            const Icon = n.icon;
            const active = route === n.id;
            return (
              <a key={n.id} href={`#/${n.id}`} className={cx("flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm transition-colors", active ? "bg-brand-50 font-medium text-brand-700" : "text-slate-600 hover:bg-slate-50 hover:text-slate-900")} aria-current={active ? "page" : undefined}>
                <Icon className={cx("size-4", active ? "text-brand-600" : "text-slate-400")} />
                {n.label}
              </a>
            );
          })}
          {!me?.isAdmin && (
            <p className="px-3 pt-4 text-[11px] leading-relaxed text-slate-400">Monitor, logs and settings are visible when you switch to the administrator account (Priya Nair).</p>
          )}
        </nav>
        <div className="m-3 rounded-lg border border-amber-200 bg-amber-50 p-3 text-[11px] leading-relaxed text-amber-900">
          <p className="flex items-center gap-1.5 font-semibold"><ShieldAlert className="size-3.5" /> Development / demo</p>
          <p className="mt-1">Simulated identities and backend. Not production authentication.</p>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex h-14 shrink-0 items-center justify-between gap-4 border-b border-slate-200 bg-white px-4 md:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <select className="rounded-md border border-slate-300 bg-white px-2 py-1 text-sm md:hidden" value={route} onChange={(e) => (window.location.hash = `#/${e.target.value}`)} aria-label="Navigate">
              {NAV.filter((n) => (!n.admin || me?.isAdmin) && (!n.approver || me?.isApprover)).map((n) => <option key={n.id} value={n.id}>{n.label}</option>)}
            </select>
            {system && (
              <span className={cx("hidden items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium ring-1 ring-inset sm:inline-flex", system.model.mode === "demo" ? "bg-amber-50 text-amber-800 ring-amber-200" : "bg-emerald-50 text-emerald-800 ring-emerald-200")} title={system.model.reason}>
                <FlaskConical className="size-3.5" />
                {system.model.mode === "demo" ? "Demo model" : system.model.label}
              </span>
            )}
            <span className="hidden text-xs text-slate-400 lg:inline">Pi Agent Core runtime</span>
          </div>
          <div className="flex items-center gap-3">
            {me && (
              <div className="hidden text-right leading-tight sm:block">
                <p className="text-sm font-medium text-slate-900">{me.name}</p>
                <p className="text-[11px] text-slate-500">{me.jobTitle} · {me.id}</p>
              </div>
            )}
            {me && <Avatar name={me.name} color={me.avatarColor} />}
            <label className="sr-only" htmlFor="emp-switch">Switch demo employee</label>
            <select id="emp-switch" value={me?.id ?? ""} onChange={(e) => switchEmployee(e.target.value)} className="h-9 max-w-[14rem] rounded-lg border border-slate-300 bg-white px-2 text-sm shadow-sm">
              {employees.map((e) => (
                <option key={e.id} value={e.id}>
                  {e.name} ({e.role === "employee" ? e.department : e.role})
                </option>
              ))}
            </select>
          </div>
        </header>
        <main className="min-h-0 flex-1 overflow-y-auto scroll-thin">{children}</main>
      </div>
      {toastState && <Toast message={toastState.message} tone={toastState.tone} onClose={clearToast} />}
    </div>
  );
}

function Routes() {
  const [route, params] = useHashRoute();
  const { me, version, connectionError } = useSession();
  if (!me) {
    if (!connectionError) {
      return <div className="grid h-full place-items-center text-sm text-slate-500">Loading workspace…</div>;
    }
    return (
      <div className="grid h-full place-items-center bg-slate-50 p-6">
        <section className="max-w-lg rounded-xl border border-slate-200 bg-white p-8 text-center shadow-sm">
          <h1 className="text-xl font-semibold text-slate-900">Backend unavailable</h1>
          <p className="mt-3 text-sm leading-6 text-slate-600">
            This GitHub Pages preview serves the static interface only. The assistant and forms need the Fastify server.
            Run the full app in Codespaces or start it locally with <code>npm start</code>.
          </p>
          <a
            className="mt-5 inline-flex h-9 items-center rounded-lg bg-brand-600 px-4 text-sm font-medium text-white hover:bg-brand-700"
            href="https://codespaces.new/Jushita12/Enterprise-Forms-Workflow-Assistant-using-PI-Framework-?quickstart=1"
          >
            Open in GitHub Codespaces
          </a>
        </section>
      </div>
    );
  }
  const page = (() => {
    switch (route) {
      case "assistant": return <Assistant key={`a-${version}`} conversationId={params[0]} />;
      case "applications": return <Applications key={`ap-${version}`} />;
      case "templates": return <Templates key={`t-${version}`} />;
      case "approvals": return <Approvals key={`apr-${version}`} />;
      case "monitor": return <Monitor key={`m-${version}`} workflowId={params[0]} />;
      case "logs": return <Logs key={`l-${version}`} runId={params[0]} />;
      case "settings": return <Settings key={`s-${version}`} />;
      default: return <Dashboard key={`d-${version}`} />;
    }
  })();
  return <Shell route={route}>{page}</Shell>;
}

export default function App() {
  return (
    <SessionProvider>
      <Routes />
    </SessionProvider>
  );
}

