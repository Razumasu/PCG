import { Link, NavLink, Outlet } from "react-router-dom";
import {
  LayoutDashboard,
  Library,
  PlusCircle,
  Layers,
  Settings,
  Zap,
} from "lucide-react";

const navItems = [
  { to: "/", label: "Dashboard", icon: LayoutDashboard, end: true },
  { to: "/collection", label: "Collection", icon: Library, end: false },
  { to: "/add", label: "Add & Import", icon: PlusCircle, end: false },
  { to: "/decks", label: "Decks", icon: Layers, end: false },
  { to: "/settings", label: "Settings & MCP", icon: Settings, end: false },
];

export function Layout() {
  return (
    <div className="flex min-h-screen bg-[#0b0e14] text-slate-100">
      {/* Desktop Sidebar */}
      <aside className="hidden w-60 shrink-0 flex-col border-r border-slate-800/80 bg-[#0f131c] md:flex">
        <Link to="/" className="flex items-center gap-2.5 border-b border-slate-800/80 px-5 py-4">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-amber-400 via-amber-500 to-rose-500 text-slate-950 shadow-lg shadow-amber-500/20">
            <Zap className="h-5 w-5 fill-current" />
          </div>
          <div>
            <div className="text-base font-bold tracking-tight text-white">PCG Vault</div>
            <div className="text-[11px] font-medium text-amber-400/90">Pokémon TCG & MCP Lab</div>
          </div>
        </Link>

        <nav className="flex-1 space-y-1 p-3">
          {navItems.map(({ to, label, icon: Icon, end }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              className={({ isActive }) =>
                `flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors ${
                  isActive
                    ? "bg-amber-500/15 text-amber-300 ring-1 ring-amber-500/30"
                    : "text-slate-400 hover:bg-slate-800/60 hover:text-slate-100"
                }`
              }
            >
              <Icon className="h-4 w-4" />
              {label}
            </NavLink>
          ))}
        </nav>

        <div className="border-t border-slate-800/80 p-4 text-xs text-slate-500">
          <div className="flex items-center justify-between">
            <span>API Source</span>
            <span className="rounded bg-slate-800 px-1.5 py-0.5 font-mono text-sky-300">TCGdex</span>
          </div>
          <div className="mt-2 flex items-center justify-between">
            <span>Currency</span>
            <span className="rounded bg-slate-800 px-1.5 py-0.5 font-mono text-amber-300">EUR €</span>
          </div>
          <div className="mt-2 flex items-center justify-between">
            <span>MCP Server</span>
            <span className="inline-flex items-center gap-1.5 text-emerald-400">
              <span className="h-2 w-2 rounded-full bg-emerald-400" />
              /mcp
            </span>
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Mobile Top Nav */}
        <header className="flex items-center justify-between border-b border-slate-800/80 bg-[#0f131c] px-4 py-3 md:hidden">
          <Link to="/" className="flex items-center gap-2 font-bold text-white">
            <Zap className="h-5 w-5 text-amber-400" />
            PCG Vault
          </Link>
          <div className="flex items-center gap-1">
            {navItems.map(({ to, label, icon: Icon, end }) => (
              <NavLink
                key={to}
                to={to}
                end={end}
                title={label}
                className={({ isActive }) =>
                  `rounded-lg p-2 ${
                    isActive ? "bg-amber-500/20 text-amber-300" : "text-slate-400 hover:text-white"
                  }`
                }
              >
                <Icon className="h-4 w-4" />
              </NavLink>
            ))}
          </div>
        </header>

        <main className="mx-auto w-full max-w-[1600px] flex-1 p-4 md:p-6 lg:p-8">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
