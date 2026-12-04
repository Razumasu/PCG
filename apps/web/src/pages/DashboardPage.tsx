import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  Euro,
  Layers,
  Library,
  PlusCircle,
  RefreshCw,
  Sparkles,
  TrendingUp,
} from "lucide-react";
import { FINISH_LABELS, formatEur, type DashboardStats } from "@pcg/shared";
import { api } from "../api";
import { CardImage } from "../components/CardImage";
import { CardDetailModal } from "../components/CardDetailModal";
import { TYPE_STYLES } from "../components/TypeSymbols";

export function DashboardPage() {
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [syncBanner, setSyncBanner] = useState<string | null>(null);
  const [selectedCardId, setSelectedCardId] = useState<string | null>(null);

  const load = async () => {
    setLoading(true);
    try {
      const data = await api.getDashboard();
      setStats(data);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const handleRefreshPrices = async () => {
    setSyncing(true);
    setSyncBanner(null);
    try {
      const run = await api.refreshPrices();
      setSyncBanner(`Updated prices for ${run.cardsUpdated} card printings from TCGdex (Cardmarket / TCGplayer).`);
      await load();
    } catch (err) {
      setSyncBanner(`Price refresh failed: ${err instanceof Error ? err.message : String(err)}`);
    } finally {
      setSyncing(false);
    }
  };

  if (loading && !stats) {
    return <div className="py-20 text-center text-slate-400">Loading your PCG Vault...</div>;
  }
  if (!stats) {
    return <div className="py-20 text-center text-rose-400">Unable to load dashboard stats.</div>;
  }

  const maxTypeCount = Math.max(1, ...stats.typeBreakdown.map((t) => t.count));

  // Build SVG polyline for value history
  const history = stats.valueHistory;
  const chartW = 540;
  const chartH = 140;
  const padX = 12;
  const padY = 14;
  let linePath = "";
  let areaPath = "";
  if (history.length >= 2) {
    const vals = history.map((h) => h.totalValueEur);
    const minV = Math.min(...vals);
    const maxV = Math.max(...vals);
    const range = maxV - minV || 1;
    const pts = history.map((h, i) => {
      const x = padX + (i / (history.length - 1)) * (chartW - padX * 2);
      const y = chartH - padY - ((h.totalValueEur - minV) / range) * (chartH - padY * 2);
      return { x, y };
    });
    linePath = pts.map((p, i) => `${i === 0 ? "M" : "L"}${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(" ");
    areaPath = `${linePath} L${pts[pts.length - 1].x.toFixed(1)},${chartH - padY} L${pts[0].x.toFixed(1)},${chartH - padY} Z`;
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-white">Vault Overview</h1>
          <p className="text-sm text-slate-400">
            Track your Pokémon TCG collection, daily Cardmarket EUR market values (via TCGdex), and decks.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            disabled={syncing}
            onClick={() => void handleRefreshPrices()}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-700 bg-slate-800/80 px-3.5 py-2 text-sm font-medium text-slate-200 hover:bg-slate-800 disabled:opacity-50"
          >
            <RefreshCw className={`h-4 w-4 ${syncing ? "animate-spin text-amber-400" : ""}`} />
            {syncing ? "Refreshing EUR Prices..." : "Refresh Prices"}
          </button>
          <Link
            to="/add"
            className="inline-flex items-center gap-2 rounded-lg bg-amber-500 px-4 py-2 text-sm font-semibold text-slate-950 shadow-lg shadow-amber-500/20 hover:bg-amber-400"
          >
            <PlusCircle className="h-4 w-4" />
            Add Cards
          </Link>
        </div>
      </div>

      {syncBanner && (
        <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-2.5 text-sm text-amber-200">
          {syncBanner}
        </div>
      )}

      {/* KPI Cards */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-2xl border border-slate-800 bg-[#121722] p-5">
          <div className="flex items-center justify-between text-slate-400">
            <span className="text-xs font-semibold uppercase tracking-wider">Collection Value</span>
            <Euro className="h-4 w-4 text-amber-400" />
          </div>
          <div className="mt-2 font-mono text-3xl font-bold text-white">
            {formatEur(stats.totalValueEur)}
          </div>
          <div className="mt-1 text-xs text-slate-500">
            {stats.unpricedEurCards > 0
              ? `${stats.unpricedEurCards} card(s) without EUR pricing`
              : "Cardmarket EUR daily trend via TCGdex"}
          </div>
        </div>

        <div className="rounded-2xl border border-slate-800 bg-[#121722] p-5">
          <div className="flex items-center justify-between text-slate-400">
            <span className="text-xs font-semibold uppercase tracking-wider">Total Cards</span>
            <Library className="h-4 w-4 text-sky-400" />
          </div>
          <div className="mt-2 font-mono text-3xl font-bold text-white">
            {stats.totalCards.toLocaleString()}
          </div>
          <div className="mt-1 text-xs text-slate-500">
            {stats.uniqueCards.toLocaleString()} unique cards • {stats.uniquePrintings.toLocaleString()} printings
          </div>
        </div>

        <div className="rounded-2xl border border-slate-800 bg-[#121722] p-5">
          <div className="flex items-center justify-between text-slate-400">
            <span className="text-xs font-semibold uppercase tracking-wider">Decks</span>
            <Layers className="h-4 w-4 text-emerald-400" />
          </div>
          <div className="mt-2 font-mono text-3xl font-bold text-white">{stats.deckCount}</div>
          <div className="mt-1 text-xs text-slate-500">
            {stats.activeDeckCount} active •{" "}
            <Link to="/decks" className="text-amber-400 hover:underline">
              Open Deck Lab →
            </Link>
          </div>
        </div>

        <div className="rounded-2xl border border-slate-800 bg-[#121722] p-5">
          <div className="flex items-center justify-between text-slate-400">
            <span className="text-xs font-semibold uppercase tracking-wider">Format Pool</span>
            <Sparkles className="h-4 w-4 text-violet-400" />
          </div>
          <div className="mt-3 space-y-1.5 text-xs">
            {stats.formatLegalityBreakdown.map((f) => (
              <div key={f.format} className="flex items-center justify-between">
                <span className="text-slate-400">{f.format} legal</span>
                <span className="font-mono font-semibold text-slate-200">{f.count.toLocaleString()}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Empty State Welcome Banner */}
      {stats.totalCards === 0 && (
        <div className="rounded-2xl border border-amber-500/25 bg-gradient-to-br from-amber-500/10 via-[#121722] to-[#121722] p-8 text-center">
          <h2 className="text-xl font-bold text-white">Your PCG Vault is ready!</h2>
          <p className="mx-auto mt-2 max-w-xl text-sm text-slate-300">
            Start adding Pokémon cards by searching names, typing Set + Collector Numbers (like{" "}
            <code className="rounded bg-slate-800 px-1.5 py-0.5 text-amber-300">MEW 006</code> or{" "}
            <code className="rounded bg-slate-800 px-1.5 py-0.5 text-amber-300">OBF 125</code>), or pasting a
            PTCGL decklist / CSV. High-res scans, attacks, legalities, and Cardmarket EUR prices load automatically from TCGdex.
          </p>
          <div className="mt-5 flex justify-center gap-3">
            <Link
              to="/add"
              className="rounded-lg bg-amber-500 px-5 py-2.5 text-sm font-semibold text-slate-950 hover:bg-amber-400"
            >
              Add Your First Cards
            </Link>
            <Link
              to="/settings"
              className="rounded-lg border border-slate-700 bg-slate-800 px-5 py-2.5 text-sm font-medium text-slate-200 hover:bg-slate-700"
            >
              Connect AI Agent (MCP)
            </Link>
          </div>
        </div>
      )}

      {/* Charts & Breakdown Row */}
      <div className="grid gap-6 lg:grid-cols-2">
        {/* Category & Pokémon Type Breakdown */}
        <div className="rounded-2xl border border-slate-800 bg-[#121722] p-5">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-300">
              Card Breakdown
            </h2>
            <div className="flex gap-2 text-xs">
              {stats.categoryBreakdown.map((c) => (
                <span key={c.category} className="rounded-md bg-[#0d111a] px-2 py-0.5 text-slate-300">
                  {c.category}: <strong className="font-mono text-white">{c.count}</strong>
                </span>
              ))}
            </div>
          </div>

          <div className="mt-4 space-y-2">
            {stats.typeBreakdown.map((item) => {
              const pct = Math.round((item.count / maxTypeCount) * 100);
              return (
                <div key={item.type} className="grid grid-cols-[84px_1fr_48px] items-center gap-3 text-xs">
                  <span className="font-medium text-slate-300">{item.type}</span>
                  <div className="h-2.5 overflow-hidden rounded-full bg-slate-800">
                    <div
                      className={`h-full rounded-full transition-all ${TYPE_STYLES[item.type]?.bar ?? "bg-slate-500"}`}
                      style={{ width: `${item.count > 0 ? Math.max(4, pct) : 0}%` }}
                    />
                  </div>
                  <span className="text-right font-mono text-slate-300">{item.count}</span>
                </div>
              );
            })}
          </div>

          {stats.rarityBreakdown.length > 0 && (
            <div className="mt-5 grid grid-cols-2 gap-2 border-t border-slate-800 pt-4 text-center sm:grid-cols-4">
              {stats.rarityBreakdown.slice(0, 4).map((r) => (
                <div key={r.rarity} className="rounded-lg bg-[#0d111a] p-2">
                  <div className="truncate text-[11px] text-slate-400" title={r.rarity}>
                    {r.rarity}
                  </div>
                  <div className="mt-0.5 font-mono text-sm font-bold text-white">{r.count}</div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Value History Chart */}
        <div className="rounded-2xl border border-slate-800 bg-[#121722] p-5">
          <div className="flex items-center justify-between">
            <h2 className="inline-flex items-center gap-2 text-sm font-semibold uppercase tracking-wider text-slate-300">
              <TrendingUp className="h-4 w-4 text-amber-400" />
              Collection Value History (EUR)
            </h2>
            {stats.lastPriceSync && (
              <span className="text-xs text-slate-500">
                Last sync: {new Date(stats.lastPriceSync.startedAt).toLocaleDateString()}
              </span>
            )}
          </div>

          {history.length >= 2 ? (
            <div className="mt-4">
              <svg viewBox={`0 0 ${chartW} ${chartH}`} className="h-40 w-full">
                <defs>
                  <linearGradient id="valGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#f59e0b" stopOpacity="0.35" />
                    <stop offset="100%" stopColor="#f59e0b" stopOpacity="0.02" />
                  </linearGradient>
                </defs>
                <path d={areaPath} fill="url(#valGrad)" />
                <path d={linePath} fill="none" stroke="#f59e0b" strokeWidth="2.5" strokeLinejoin="round" />
              </svg>
              <div className="mt-1 flex justify-between font-mono text-[11px] text-slate-500">
                <span>
                  {history[0].date} ({formatEur(history[0].totalValueEur)})
                </span>
                <span>
                  {history[history.length - 1].date} ({formatEur(history[history.length - 1].totalValueEur)})
                </span>
              </div>
            </div>
          ) : (
            <div className="mt-6 flex h-36 flex-col items-center justify-center rounded-xl border border-dashed border-slate-800 p-4 text-center text-xs text-slate-500">
              <p>Daily EUR snapshots accumulate automatically as TCGdex prices sync each day.</p>
              {history.length === 1 && (
                <p className="mt-1 font-mono text-amber-300">
                  Snapshot recorded for {history[0].date}: {formatEur(history[0].totalValueEur)}
                </p>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Top Valuable Cards & Recent Additions */}
      <div className="grid gap-6 lg:grid-cols-2">
        <div className="rounded-2xl border border-slate-800 bg-[#121722] p-5">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-300">
              Top Valuable Cards
            </h2>
            <Link to="/collection?sortBy=price_eur" className="text-xs text-amber-400 hover:underline">
              View all →
            </Link>
          </div>
          {stats.topValuableCards.length === 0 ? (
            <p className="py-6 text-center text-sm text-slate-500">No priced cards yet.</p>
          ) : (
            <div className="divide-y divide-slate-800/80">
              {stats.topValuableCards.map((c) => (
                <button
                  key={c.collectionItemId}
                  type="button"
                  onClick={() => setSelectedCardId(c.cardId)}
                  className="flex w-full items-center justify-between rounded-lg px-2 py-2.5 text-left transition-colors hover:bg-slate-800/40"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="truncate text-sm font-medium text-white">{c.name}</span>
                      {c.finish !== "normal" && (
                        <span className="holo-badge rounded px-1.5 py-0.5 text-[10px] font-bold uppercase text-slate-950">
                          {FINISH_LABELS[c.finish]}
                        </span>
                      )}
                    </div>
                    <div className="text-xs text-slate-500">
                      {c.setCode.toUpperCase()} #{c.localId} • Qty {c.quantity}
                    </div>
                  </div>
                  <div className="text-right font-mono">
                    <div className="text-sm font-semibold text-amber-300">{formatEur(c.unitPriceEur)}</div>
                    {c.quantity > 1 && (
                      <div className="text-[11px] text-slate-500">Total {formatEur(c.totalValueEur)}</div>
                    )}
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="rounded-2xl border border-slate-800 bg-[#121722] p-5">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-300">
              Recently Added
            </h2>
            <Link to="/collection" className="text-xs text-amber-400 hover:underline">
              Browse vault →
            </Link>
          </div>
          {stats.recentAdditions.length === 0 ? (
            <p className="py-6 text-center text-sm text-slate-500">No cards added yet.</p>
          ) : (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              {stats.recentAdditions.map((entry) => (
                <button
                  key={entry.id}
                  type="button"
                  onClick={() => setSelectedCardId(entry.cardId)}
                  className="group text-left"
                >
                  <div className="relative">
                    <CardImage
                      card={entry.card}
                      size="low"
                      className="group-hover:ring-2 group-hover:ring-amber-400/70"
                    />
                    <span className="absolute bottom-1.5 right-1.5 rounded bg-slate-950/90 px-1.5 py-0.5 font-mono text-[11px] font-bold text-white">
                      ×{entry.quantity}
                    </span>
                  </div>
                  <div className="mt-1 truncate text-xs font-medium text-slate-200">{entry.card.name}</div>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      <CardDetailModal
        cardId={selectedCardId}
        onClose={() => setSelectedCardId(null)}
        onChanged={() => void load()}
      />
    </div>
  );
}
