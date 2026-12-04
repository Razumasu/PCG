import { useEffect, useState } from "react";
import { Check, Copy, Cpu, HardDrive, RefreshCw, ShieldCheck, ShieldOff } from "lucide-react";
import { api, type SettingsInfo } from "../api";

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function SettingsPage() {
  const [info, setInfo] = useState<SettingsInfo | null>(null);
  const [syncing, setSyncing] = useState(false);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const load = async () => {
    const res = await api.getSettings();
    setInfo(res);
  };

  useEffect(() => {
    void load();
  }, []);

  const mcpUrl = `${window.location.origin}/mcp`;

  const genericMcpConfig = JSON.stringify(
    {
      mcpServers: {
        "pcg-vault": {
          type: "streamable-http",
          url: mcpUrl,
          ...(info?.mcp.authRequired
            ? { headers: { Authorization: "Bearer <YOUR_MCP_API_KEY>" } }
            : {}),
        },
      },
    },
    null,
    2
  );

  const copy = (key: string, text: string) => {
    void navigator.clipboard.writeText(text);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 2000);
  };

  const triggerSync = async () => {
    setSyncing(true);
    try {
      await api.refreshPrices();
      await load();
    } finally {
      setSyncing(false);
    }
  };

  if (!info) {
    return <div className="py-20 text-center text-slate-400">Loading settings...</div>;
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-white">Settings & MCP Integration</h1>
        <p className="text-sm text-slate-400">
          Connect your AI agents over your local network via Streamable HTTP MCP and manage TCGdex price syncing.
        </p>
      </div>

      {/* MCP Server Card */}
      <div className="space-y-5 rounded-2xl border border-slate-800 bg-[#121722] p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-400 ring-1 ring-emerald-500/30">
              <Cpu className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-white">MCP Server (Streamable HTTP)</h2>
              <p className="text-xs text-slate-400">
                Agents can inspect your owned Pokémon collection, search TCGdex, validate Standard/Expanded/GLC rules, and build decks directly.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap gap-2 text-xs">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-800 px-3 py-1 text-slate-300">
              {info.mcp.authRequired ? (
                <>
                  <ShieldCheck className="h-3.5 w-3.5 text-emerald-400" /> Bearer Auth On
                </>
              ) : (
                <>
                  <ShieldOff className="h-3.5 w-3.5 text-amber-400" /> Open LAN Access
                </>
              )}
            </span>
            <span className="rounded-full bg-slate-800 px-3 py-1 text-slate-300">
              Collection Writes:{" "}
              <strong className={info.mcp.allowCollectionWrite ? "text-amber-300" : "text-emerald-400"}>
                {info.mcp.allowCollectionWrite ? "Enabled" : "Protected (Read-only)"}
              </strong>
            </span>
          </div>
        </div>

        {/* Endpoint URL */}
        <div>
          <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-400">
            MCP Endpoint URL
          </label>
          <div className="flex items-center gap-2">
            <code className="flex-1 rounded-xl border border-slate-700 bg-[#0d111a] px-4 py-2.5 font-mono text-sm text-amber-300">
              {mcpUrl}
            </code>
            <button
              type="button"
              onClick={() => copy("url", mcpUrl)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-800 px-3.5 py-2.5 text-xs font-medium text-slate-200 hover:bg-slate-700"
            >
              {copiedKey === "url" ? <Check className="h-4 w-4 text-emerald-400" /> : <Copy className="h-4 w-4" />}
              {copiedKey === "url" ? "Copied" : "Copy"}
            </button>
          </div>
        </div>

        {/* Copy-paste JSON snippet */}
        <div>
          <div className="mb-1.5 flex items-center justify-between">
            <label className="text-xs font-semibold uppercase tracking-wider text-slate-400">
              Client Config Snippet (Claude Code / Cursor / Codex / T3 Code)
            </label>
            <button
              type="button"
              onClick={() => copy("json", genericMcpConfig)}
              className="inline-flex items-center gap-1 text-xs text-amber-400 hover:underline"
            >
              {copiedKey === "json" ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
              {copiedKey === "json" ? "Copied JSON" : "Copy JSON"}
            </button>
          </div>
          <pre className="overflow-x-auto rounded-xl border border-slate-800 bg-[#0d111a] p-4 font-mono text-xs text-slate-200">
            {genericMcpConfig}
          </pre>
        </div>

        {/* Registered Tools */}
        <div>
          <h3 className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-400">
            Available MCP Tools ({info.mcp.tools.length})
          </h3>
          <div className="flex flex-wrap gap-2">
            {info.mcp.tools.map((tool) => (
              <span
                key={tool}
                className="rounded-lg border border-slate-800 bg-[#0d111a] px-2.5 py-1 font-mono text-xs text-sky-300"
              >
                {tool}
              </span>
            ))}
          </div>
        </div>
      </div>

      {/* Price Sync & Image Cache */}
      <div className="grid gap-6 lg:grid-cols-2">
        <div className="space-y-4 rounded-2xl border border-slate-800 bg-[#121722] p-6">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-base font-bold text-white">TCGdex Price Sync</h2>
              <p className="text-xs text-slate-400">
                Primary currency: <strong className="text-amber-300">{info.currency}</strong> (Cardmarket) • Lang:{" "}
                <strong className="uppercase text-sky-300">{info.tcgdexLang}</strong> • Cron:{" "}
                <code className="rounded bg-slate-800 px-1.5 py-0.5 text-slate-200">
                  {info.priceSyncCron || "disabled"}
                </code>
              </p>
            </div>
            <button
              type="button"
              disabled={syncing}
              onClick={() => void triggerSync()}
              className="inline-flex items-center gap-2 rounded-xl bg-amber-500 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-amber-400 disabled:opacity-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${syncing ? "animate-spin" : ""}`} />
              {syncing ? "Refreshing..." : "Refresh Now"}
            </button>
          </div>

          <div className="divide-y divide-slate-800 rounded-xl border border-slate-800 bg-[#0d111a]">
            {info.recentSyncs.length === 0 ? (
              <div className="p-4 text-xs text-slate-500">No price refreshes run yet.</div>
            ) : (
              info.recentSyncs.map((run) => (
                <div key={run.id} className="flex items-center justify-between px-4 py-2.5 text-xs">
                  <div>
                    <span
                      className={`font-semibold capitalize ${
                        run.status === "completed"
                          ? "text-emerald-400"
                          : run.status === "failed"
                            ? "text-rose-400"
                            : "text-amber-300"
                      }`}
                    >
                      {run.status}
                    </span>
                    <span className="ml-2 text-slate-400">
                      {run.cardsUpdated} card printing{run.cardsUpdated !== 1 ? "s" : ""}
                    </span>
                    {run.errorMessage && <div className="text-rose-300">{run.errorMessage}</div>}
                  </div>
                  <span className="font-mono text-slate-500">
                    {new Date(run.startedAt).toLocaleString()}
                  </span>
                </div>
              ))
            )}
          </div>
        </div>

        <div className="h-fit space-y-4 rounded-2xl border border-slate-800 bg-[#121722] p-6">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-sky-500/15 text-sky-400 ring-1 ring-sky-500/30">
              <HardDrive className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-white">Local Card Image Cache</h2>
              <p className="text-xs text-slate-400">
                TCGdex card scans are cached on disk once viewed so browsing is instant on LAN.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 text-center">
            <div className="rounded-xl border border-slate-800 bg-[#0d111a] p-4">
              <div className="text-xs text-slate-400">Cached Images</div>
              <div className="mt-1 font-mono text-2xl font-bold text-white">
                {info.imageCache.fileCount.toLocaleString()}
              </div>
            </div>
            <div className="rounded-xl border border-slate-800 bg-[#0d111a] p-4">
              <div className="text-xs text-slate-400">Disk Usage</div>
              <div className="mt-1 font-mono text-2xl font-bold text-white">
                {formatBytes(info.imageCache.totalBytes)}
              </div>
            </div>
          </div>
          <div className="text-xs text-slate-500">
            Cache directory: <code className="text-slate-300">{info.imageCache.directory}</code>
          </div>
        </div>
      </div>
    </div>
  );
}
