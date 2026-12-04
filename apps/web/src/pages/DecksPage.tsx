import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { AlertTriangle, CheckCircle2, Layers, Plus, X } from "lucide-react";
import { formatEur, type DeckFormat, type DeckSummary } from "@pcg/shared";
import { api } from "../api";
import { PokemonTypePips } from "../components/TypeSymbols";

const FORMAT_TABS: Array<{ id: DeckFormat | "all"; label: string }> = [
  { id: "all", label: "All Formats" },
  { id: "standard", label: "Standard" },
  { id: "expanded", label: "Expanded" },
  { id: "glc", label: "GLC (Singleton)" },
  { id: "casual", label: "Casual" },
];

export function DecksPage() {
  const navigate = useNavigate();
  const [decks, setDecks] = useState<DeckSummary[]>([]);
  const [formatTab, setFormatTab] = useState<DeckFormat | "all">("all");
  const [loading, setLoading] = useState(true);

  // Create modal
  const [showCreate, setShowCreate] = useState(false);
  const [name, setName] = useState("");
  const [format, setFormat] = useState<DeckFormat>("standard");
  const [description, setDescription] = useState("");
  const [tagsInput, setTagsInput] = useState("");
  const [creating, setCreating] = useState(false);

  const load = async () => {
    setLoading(true);
    try {
      const res = await api.listDecks(formatTab === "all" ? undefined : formatTab);
      setDecks(res.decks);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, [formatTab]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setCreating(true);
    try {
      const tags = tagsInput
        .split(",")
        .map((t) => t.trim())
        .filter(Boolean);
      const deck = await api.createDeck({
        name: name.trim(),
        format,
        description,
        tags,
        status: "active",
      });
      setShowCreate(false);
      navigate(`/decks/${deck.id}`);
    } finally {
      setCreating(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-white">Deck Lab</h1>
          <p className="text-sm text-slate-400">
            Build and validate Standard, Expanded, Gym Leader Challenge (GLC), and Casual Pokémon decks — with owned/missing tracking and AI agent MCP collaboration.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowCreate(true)}
          className="inline-flex items-center gap-2 rounded-xl bg-amber-500 px-4 py-2 text-sm font-semibold text-slate-950 shadow-lg shadow-amber-500/20 hover:bg-amber-400"
        >
          <Plus className="h-4 w-4" />
          New Deck
        </button>
      </div>

      {/* Format Filter Tabs */}
      <div className="flex flex-wrap gap-2">
        {FORMAT_TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setFormatTab(t.id)}
            className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-colors ${
              formatTab === t.id
                ? "bg-amber-500/20 text-amber-300 ring-1 ring-amber-500/40"
                : "bg-[#121722] text-slate-400 hover:text-white"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* Deck Grid */}
      {loading ? (
        <div className="py-16 text-center text-slate-400">Loading decks...</div>
      ) : decks.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-800 py-16 text-center">
          <Layers className="mx-auto h-10 w-10 text-slate-600" />
          <p className="mt-3 text-slate-300">No decks in this format yet.</p>
          <p className="mt-1 text-xs text-slate-500">
            Create one here or ask your AI agent to brew a Pokémon deck from your collection via MCP!
          </p>
          <button
            type="button"
            onClick={() => setShowCreate(true)}
            className="mt-4 rounded-lg bg-amber-500 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-amber-400"
          >
            Create Your First Deck
          </button>
        </div>
      ) : (
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {decks.map((deck) => {
            const totalForOwnership = deck.ownedCardCount + deck.missingCardCount;
            const ownedPct =
              totalForOwnership > 0 ? Math.round((deck.ownedCardCount / totalForOwnership) * 100) : 100;

            return (
              <Link
                key={deck.id}
                to={`/decks/${deck.id}`}
                className="group overflow-hidden rounded-2xl border border-slate-800 bg-[#121722] transition-all hover:border-amber-500/50 hover:shadow-xl hover:shadow-black/40"
              >
                {/* Cover Art Banner */}
                <div className="relative h-32 w-full overflow-hidden bg-gradient-to-br from-slate-800 to-slate-950">
                  {deck.coverImageUrl && (
                    <img
                      src={deck.coverImageUrl}
                      alt={deck.name}
                      className="h-full w-full object-cover object-[center_22%] opacity-65 transition-transform duration-500 group-hover:scale-105"
                    />
                  )}
                  <div className="absolute inset-0 bg-gradient-to-t from-[#121722] via-[#121722]/45 to-transparent" />
                  <div className="absolute left-3 top-3 flex items-center gap-1.5">
                    <span className="rounded-md bg-slate-950/85 px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wide text-amber-300 backdrop-blur">
                      {deck.format}
                    </span>
                    <span className="rounded-md bg-slate-950/75 px-2 py-0.5 text-[11px] capitalize text-slate-300 backdrop-blur">
                      {deck.status}
                    </span>
                  </div>
                  <div className="absolute right-3 top-3">
                    {deck.isValid ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/20 px-2 py-0.5 text-[11px] font-medium text-emerald-300 ring-1 ring-emerald-500/40 backdrop-blur">
                        <CheckCircle2 className="h-3 w-3" /> Legal
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 rounded-full bg-rose-500/20 px-2 py-0.5 text-[11px] font-medium text-rose-300 ring-1 ring-rose-500/40 backdrop-blur">
                        <AlertTriangle className="h-3 w-3" /> {deck.errorCount} issue
                        {deck.errorCount !== 1 ? "s" : ""}
                      </span>
                    )}
                  </div>
                  <div className="absolute bottom-2.5 left-3 right-3 flex items-end justify-between gap-2">
                    <div className="min-w-0">
                      <h2 className="truncate text-lg font-bold text-white">{deck.name}</h2>
                      <div className="text-xs text-slate-300">
                        {deck.pokemonCount} Pokémon • {deck.trainerCount} Trainer • {deck.energyCount} Energy
                      </div>
                    </div>
                    <PokemonTypePips types={deck.pokemonTypes} size="sm" />
                  </div>
                </div>

                {/* Deck Footer Stats */}
                <div className="space-y-3 p-4">
                  <div className="flex items-center justify-between text-xs text-slate-400">
                    <span>
                      <strong className="font-mono text-slate-100">{deck.cardCount}</strong>
                      {deck.format !== "casual" ? " / 60" : ""} cards
                    </span>
                    <span className="font-mono font-semibold text-amber-300">
                      {formatEur(deck.totalValueEur)}
                    </span>
                  </div>

                  {/* Owned progress bar */}
                  <div>
                    <div className="mb-1 flex items-center justify-between text-[11px]">
                      <span className="text-slate-400">
                        Owned {deck.ownedCardCount}/{totalForOwnership} ({ownedPct}%)
                      </span>
                      {deck.missingCardCount > 0 ? (
                        <span className="font-mono text-rose-300">
                          Need {formatEur(deck.missingValueEur)}
                        </span>
                      ) : (
                        <span className="text-emerald-400">All owned</span>
                      )}
                    </div>
                    <div className="h-1.5 overflow-hidden rounded-full bg-slate-800">
                      <div
                        className="h-full rounded-full bg-emerald-500 transition-all"
                        style={{ width: `${ownedPct}%` }}
                      />
                    </div>
                  </div>

                  {deck.tags.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {deck.tags.slice(0, 4).map((tag) => (
                        <span
                          key={tag}
                          className="rounded bg-slate-800 px-1.5 py-0.5 text-[10px] text-slate-400"
                        >
                          #{tag}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              </Link>
            );
          })}
        </div>
      )}

      {/* New Deck Modal */}
      {showCreate && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
          onClick={() => setShowCreate(false)}
        >
          <div
            className="w-full max-w-lg rounded-2xl border border-slate-700 bg-[#121722] p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-lg font-bold text-white">Create New Pokémon Deck</h2>
              <button
                type="button"
                onClick={() => setShowCreate(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-800 hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={(e) => void handleCreate(e)} className="space-y-4">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-300">Deck Name</label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Charizard ex / Pidgeot Control"
                  className="w-full rounded-lg border border-slate-700 bg-[#0d111a] px-3 py-2 text-sm text-white focus:border-amber-500 focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-300">Format</label>
                <select
                  value={format}
                  onChange={(e) => setFormat(e.target.value as DeckFormat)}
                  className="w-full rounded-lg border border-slate-700 bg-[#0d111a] px-3 py-2 text-sm text-white"
                >
                  <option value="standard">Standard (60 cards, 4-of, 1 ACE SPEC, 1 Radiant)</option>
                  <option value="expanded">Expanded (60 cards, Black & White onward)</option>
                  <option value="glc">Gym Leader Challenge (60 cards, Mono-Type Singleton, No Rule Box)</option>
                  <option value="casual">Casual Kitchen-Table (Unrestricted)</option>
                </select>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-300">Tags (comma-separated)</label>
                <input
                  type="text"
                  value={tagsInput}
                  onChange={(e) => setTagsInput(e.target.value)}
                  placeholder="e.g. stage2, comeback, fire, budget"
                  className="w-full rounded-lg border border-slate-700 bg-[#0d111a] px-3 py-2 text-sm text-white"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-300">Strategy / Notes</label>
                <textarea
                  rows={3}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Game plan, prize mapping, key matchups, or instructions for your AI deckbuilder..."
                  className="w-full rounded-lg border border-slate-700 bg-[#0d111a] px-3 py-2 text-sm text-white"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowCreate(false)}
                  className="rounded-lg border border-slate-700 px-4 py-2 text-xs font-medium text-slate-300"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={creating || !name.trim()}
                  className="rounded-lg bg-amber-500 px-5 py-2 text-xs font-semibold text-slate-950 hover:bg-amber-400 disabled:opacity-50"
                >
                  {creating ? "Creating..." : "Create Deck"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
