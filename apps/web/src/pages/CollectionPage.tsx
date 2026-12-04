import { useCallback, useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import {
  Download,
  Filter,
  Grid2x2,
  List,
  Minus,
  Plus,
  PlusCircle,
  RotateCcw,
  Search,
} from "lucide-react";
import {
  FINISH_LABELS,
  formatEur,
  formatPrice,
  POKEMON_TYPES,
  type CardCategory,
  type CollectionEntry,
  type Condition,
  type Finish,
  type PokemonType,
  type TypeFilterMode,
} from "@pcg/shared";
import { api, type CollectionFacets, type CollectionSearchResponse } from "../api";
import { CardImage } from "../components/CardImage";
import { CardDetailModal } from "../components/CardDetailModal";
import { PokemonTypePips, TypePip } from "../components/TypeSymbols";

const STAGES = ["Basic", "Stage1", "Stage2", "VMAX", "VSTAR", "MEGA", "BREAK"];
const TRAINER_TYPES = ["Item", "Supporter", "Stadium", "Tool"];

export function CollectionPage() {
  const [searchParams] = useSearchParams();

  const [viewMode, setViewMode] = useState<"grid" | "table">("grid");
  const [showFilters, setShowFilters] = useState(true);

  const [q, setQ] = useState(searchParams.get("q") ?? "");
  const [rulesText, setRulesText] = useState("");
  const [category, setCategory] = useState<CardCategory | "">("");
  const [selectedTypes, setSelectedTypes] = useState<PokemonType[]>([]);
  const [typeMode, setTypeMode] = useState<TypeFilterMode>("includes");
  const [stage, setStage] = useState("");
  const [trainerType, setTrainerType] = useState("");
  const [format, setFormat] = useState<"" | "standard" | "expanded" | "glc">("");
  const [rarity, setRarity] = useState("");
  const [regulationMark, setRegulationMark] = useState("");
  const [setCode, setSetCode] = useState("");
  const [location, setLocation] = useState("");
  const [finish, setFinish] = useState<Finish | "">("");
  const [condition, setCondition] = useState<Condition | "">("");
  const [hpMin, setHpMin] = useState("");
  const [hpMax, setHpMax] = useState("");
  const [minPriceEur, setMinPriceEur] = useState("");
  const [maxPriceEur, setMaxPriceEur] = useState("");
  const [unallocatedOnly, setUnallocatedOnly] = useState(false);
  const [sortBy, setSortBy] = useState(searchParams.get("sortBy") ?? "created_at");
  const [sortDir, setSortDir] = useState<"asc" | "desc">(
    searchParams.get("sortBy") === "name" ? "asc" : "desc"
  );
  const [page, setPage] = useState(1);

  const [result, setResult] = useState<CollectionSearchResponse | null>(null);
  const [facets, setFacets] = useState<CollectionFacets>({ locations: [], sets: [], rarities: [] });
  const [loading, setLoading] = useState(true);
  const [selectedCardId, setSelectedCardId] = useState<string | null>(null);

  const loadFacets = useCallback(async () => {
    const f = await api.getCollectionFacets();
    setFacets(f);
  }, []);

  const loadCollection = useCallback(async () => {
    setLoading(true);
    try {
      const data = await api.searchCollection({
        q: q || undefined,
        rulesText: rulesText || undefined,
        category: category || undefined,
        types: selectedTypes.length > 0 ? selectedTypes : undefined,
        typeMode,
        stage: stage || undefined,
        trainerType: trainerType || undefined,
        format: format || undefined,
        rarity: rarity || undefined,
        regulationMark: regulationMark || undefined,
        setCode: setCode || undefined,
        location: location || undefined,
        finish: finish || undefined,
        condition: condition || undefined,
        hpMin: hpMin !== "" ? Number(hpMin) : undefined,
        hpMax: hpMax !== "" ? Number(hpMax) : undefined,
        minPriceEur: minPriceEur !== "" ? Number(minPriceEur) : undefined,
        maxPriceEur: maxPriceEur !== "" ? Number(maxPriceEur) : undefined,
        unallocatedOnly: unallocatedOnly || undefined,
        sortBy,
        sortDir,
        page,
        pageSize: viewMode === "grid" ? 40 : 60,
      });
      setResult(data);
    } finally {
      setLoading(false);
    }
  }, [
    q,
    rulesText,
    category,
    selectedTypes,
    typeMode,
    stage,
    trainerType,
    format,
    rarity,
    regulationMark,
    setCode,
    location,
    finish,
    condition,
    hpMin,
    hpMax,
    minPriceEur,
    maxPriceEur,
    unallocatedOnly,
    sortBy,
    sortDir,
    page,
    viewMode,
  ]);

  useEffect(() => {
    void loadFacets();
  }, [loadFacets]);

  useEffect(() => {
    const timer = setTimeout(() => {
      void loadCollection();
    }, 180);
    return () => clearTimeout(timer);
  }, [loadCollection]);

  const toggleType = (t: PokemonType) => {
    setPage(1);
    setSelectedTypes((prev) => (prev.includes(t) ? prev.filter((x) => x !== t) : [...prev, t]));
  };

  const resetFilters = () => {
    setQ("");
    setRulesText("");
    setCategory("");
    setSelectedTypes([]);
    setTypeMode("includes");
    setStage("");
    setTrainerType("");
    setFormat("");
    setRarity("");
    setRegulationMark("");
    setSetCode("");
    setLocation("");
    setFinish("");
    setCondition("");
    setHpMin("");
    setHpMax("");
    setMinPriceEur("");
    setMaxPriceEur("");
    setUnallocatedOnly(false);
    setPage(1);
  };

  const quickAdjustQty = async (entry: CollectionEntry, delta: number, e: React.MouseEvent) => {
    e.stopPropagation();
    await api.updateCollectionItem(entry.id, { quantity: Math.max(0, entry.quantity + delta) });
    void loadCollection();
  };

  const totalPages = result ? Math.max(1, Math.ceil(result.total / result.pageSize)) : 1;

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-white">Collection</h1>
          {result && (
            <p className="text-sm text-slate-400">
              Showing <span className="font-mono text-slate-200">{result.totalQuantity}</span> cards (
              <span className="font-mono text-slate-200">{result.total}</span> entries) • Filtered Value:{" "}
              <span className="font-mono font-semibold text-amber-300">
                {formatEur(result.totalValueEur)}
              </span>
            </p>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <a
            href="/api/collection/export?format=csv"
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800/80 px-3 py-2 text-xs font-medium text-slate-200 hover:bg-slate-800"
          >
            <Download className="h-3.5 w-3.5" />
            Export CSV
          </a>
          <button
            type="button"
            onClick={() => setShowFilters((s) => !s)}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-medium ${
              showFilters
                ? "border-amber-500/40 bg-amber-500/15 text-amber-300"
                : "border-slate-700 bg-slate-800/80 text-slate-200"
            }`}
          >
            <Filter className="h-3.5 w-3.5" />
            Filters
          </button>
          <div className="inline-flex rounded-lg border border-slate-700 bg-slate-900 p-0.5">
            <button
              type="button"
              onClick={() => setViewMode("grid")}
              className={`rounded-md p-1.5 ${viewMode === "grid" ? "bg-slate-700 text-white" : "text-slate-400"}`}
              title="Visual Grid"
            >
              <Grid2x2 className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => setViewMode("table")}
              className={`rounded-md p-1.5 ${viewMode === "table" ? "bg-slate-700 text-white" : "text-slate-400"}`}
              title="Compact Table"
            >
              <List className="h-4 w-4" />
            </button>
          </div>
          <Link
            to="/add"
            className="inline-flex items-center gap-1.5 rounded-lg bg-amber-500 px-3.5 py-2 text-xs font-semibold text-slate-950 hover:bg-amber-400"
          >
            <PlusCircle className="h-4 w-4" />
            Add Cards
          </Link>
        </div>
      </div>

      {/* Filter Panel */}
      {showFilters && (
        <div className="space-y-3 rounded-2xl border border-slate-800 bg-[#121722] p-4">
          <div className="grid gap-3 md:grid-cols-12">
            <div className="relative md:col-span-4">
              <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-500" />
              <input
                type="text"
                value={q}
                onChange={(e) => {
                  setQ(e.target.value);
                  setPage(1);
                }}
                placeholder="Search name, set, illustrator, notes..."
                className="w-full rounded-lg border border-slate-700 bg-[#0d111a] py-2 pl-9 pr-3 text-sm text-white placeholder-slate-500 focus:border-amber-500 focus:outline-none"
              />
            </div>

            <div className="md:col-span-3">
              <input
                type="text"
                value={rulesText}
                onChange={(e) => {
                  setRulesText(e.target.value);
                  setPage(1);
                }}
                placeholder='Ability / attack / trainer text (e.g. "search your deck")'
                className="w-full rounded-lg border border-slate-700 bg-[#0d111a] px-3 py-2 text-sm text-white placeholder-slate-500 focus:border-amber-500 focus:outline-none"
              />
            </div>

            <div className="flex flex-wrap items-center gap-1.5 md:col-span-5">
              {POKEMON_TYPES.map((t) => {
                const active = selectedTypes.includes(t);
                return (
                  <button
                    key={t}
                    type="button"
                    onClick={() => toggleType(t)}
                    className={`rounded-full p-0.5 transition-all ${
                      active ? "scale-110 ring-2 ring-amber-400" : "opacity-50 hover:opacity-90"
                    }`}
                    title={t}
                  >
                    <TypePip type={t} size="md" />
                  </button>
                );
              })}

              <select
                value={typeMode}
                onChange={(e) => {
                  setTypeMode(e.target.value as TypeFilterMode);
                  setPage(1);
                }}
                className="ml-auto rounded-lg border border-slate-700 bg-[#0d111a] px-2 py-1.5 text-xs text-slate-200 focus:border-amber-500 focus:outline-none"
              >
                <option value="includes">Any selected type</option>
                <option value="subset">Within types</option>
                <option value="exact">Exact type(s)</option>
              </select>
            </div>
          </div>

          <div className="grid gap-2.5 sm:grid-cols-2 md:grid-cols-4 lg:grid-cols-8">
            <select
              value={category}
              onChange={(e) => {
                setCategory(e.target.value as CardCategory | "");
                setPage(1);
              }}
              className="rounded-lg border border-slate-700 bg-[#0d111a] px-2.5 py-1.5 text-xs text-slate-200"
            >
              <option value="">All Categories</option>
              <option value="Pokemon">Pokémon</option>
              <option value="Trainer">Trainer</option>
              <option value="Energy">Energy</option>
            </select>

            <select
              value={stage}
              onChange={(e) => {
                setStage(e.target.value);
                setPage(1);
              }}
              className="rounded-lg border border-slate-700 bg-[#0d111a] px-2.5 py-1.5 text-xs text-slate-200"
            >
              <option value="">All Stages</option>
              {STAGES.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>

            <select
              value={trainerType}
              onChange={(e) => {
                setTrainerType(e.target.value);
                setPage(1);
              }}
              className="rounded-lg border border-slate-700 bg-[#0d111a] px-2.5 py-1.5 text-xs text-slate-200"
            >
              <option value="">All Trainers</option>
              {TRAINER_TYPES.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>

            <select
              value={format}
              onChange={(e) => {
                setFormat(e.target.value as "" | "standard" | "expanded" | "glc");
                setPage(1);
              }}
              className="rounded-lg border border-slate-700 bg-[#0d111a] px-2.5 py-1.5 text-xs text-slate-200"
            >
              <option value="">Any Format</option>
              <option value="standard">Standard Legal</option>
              <option value="expanded">Expanded Legal</option>
              <option value="glc">GLC Legal</option>
            </select>

            <select
              value={rarity}
              onChange={(e) => {
                setRarity(e.target.value);
                setPage(1);
              }}
              className="rounded-lg border border-slate-700 bg-[#0d111a] px-2.5 py-1.5 text-xs text-slate-200"
            >
              <option value="">All Rarities</option>
              {facets.rarities.map((r) => (
                <option key={r.name} value={r.name}>
                  {r.name} ({r.count})
                </option>
              ))}
            </select>

            <select
              value={setCode}
              onChange={(e) => {
                setSetCode(e.target.value);
                setPage(1);
              }}
              className="rounded-lg border border-slate-700 bg-[#0d111a] px-2.5 py-1.5 text-xs text-slate-200"
            >
              <option value="">All Sets</option>
              {facets.sets.map((s) => (
                <option key={s.setId} value={s.setId}>
                  {s.setCode.toUpperCase()} — {s.setName} ({s.count})
                </option>
              ))}
            </select>

            <select
              value={location}
              onChange={(e) => {
                setLocation(e.target.value);
                setPage(1);
              }}
              className="rounded-lg border border-slate-700 bg-[#0d111a] px-2.5 py-1.5 text-xs text-slate-200"
            >
              <option value="">All Locations</option>
              {facets.locations.map((loc) => (
                <option key={loc.name} value={loc.name}>
                  {loc.name} ({loc.count})
                </option>
              ))}
            </select>

            <select
              value={finish}
              onChange={(e) => {
                setFinish(e.target.value as Finish | "");
                setPage(1);
              }}
              className="rounded-lg border border-slate-700 bg-[#0d111a] px-2.5 py-1.5 text-xs text-slate-200"
            >
              <option value="">All Finishes</option>
              {(Object.keys(FINISH_LABELS) as Finish[]).map((f) => (
                <option key={f} value={f}>
                  {FINISH_LABELS[f]}
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-800/80 pt-3 text-xs">
            <div className="flex flex-wrap items-center gap-3">
              <label className="inline-flex cursor-pointer items-center gap-2 text-slate-300">
                <input
                  type="checkbox"
                  checked={unallocatedOnly}
                  onChange={(e) => {
                    setUnallocatedOnly(e.target.checked);
                    setPage(1);
                  }}
                  className="rounded border-slate-600 bg-slate-900 accent-amber-500"
                />
                Only cards not in active decks
              </label>

              <input
                type="text"
                maxLength={2}
                value={regulationMark}
                onChange={(e) => {
                  setRegulationMark(e.target.value.toUpperCase());
                  setPage(1);
                }}
                placeholder="Reg (G/H/I)"
                className="w-24 rounded-lg border border-slate-700 bg-[#0d111a] px-2 py-1 text-xs uppercase text-white placeholder-slate-500"
              />

              <div className="flex items-center gap-1">
                <input
                  type="number"
                  min={0}
                  step={10}
                  value={hpMin}
                  onChange={(e) => {
                    setHpMin(e.target.value);
                    setPage(1);
                  }}
                  placeholder="HP min"
                  className="w-20 rounded-lg border border-slate-700 bg-[#0d111a] px-2 py-1 text-xs text-white placeholder-slate-500"
                />
                <input
                  type="number"
                  min={0}
                  step={10}
                  value={hpMax}
                  onChange={(e) => {
                    setHpMax(e.target.value);
                    setPage(1);
                  }}
                  placeholder="HP max"
                  className="w-20 rounded-lg border border-slate-700 bg-[#0d111a] px-2 py-1 text-xs text-white placeholder-slate-500"
                />
              </div>

              <div className="flex items-center gap-1">
                <input
                  type="number"
                  min={0}
                  step="0.5"
                  value={minPriceEur}
                  onChange={(e) => {
                    setMinPriceEur(e.target.value);
                    setPage(1);
                  }}
                  placeholder="€ min"
                  className="w-20 rounded-lg border border-slate-700 bg-[#0d111a] px-2 py-1 text-xs text-white placeholder-slate-500"
                />
                <input
                  type="number"
                  min={0}
                  step="0.5"
                  value={maxPriceEur}
                  onChange={(e) => {
                    setMaxPriceEur(e.target.value);
                    setPage(1);
                  }}
                  placeholder="€ max"
                  className="w-20 rounded-lg border border-slate-700 bg-[#0d111a] px-2 py-1 text-xs text-white placeholder-slate-500"
                />
              </div>
            </div>

            <div className="flex items-center gap-2">
              <span className="text-slate-500">Sort:</span>
              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value)}
                className="rounded-lg border border-slate-700 bg-[#0d111a] px-2 py-1 text-xs text-slate-200"
              >
                <option value="created_at">Date Added</option>
                <option value="name">Card Name</option>
                <option value="price_eur">Price (EUR)</option>
                <option value="hp">HP</option>
                <option value="quantity">Quantity</option>
                <option value="set_code">Set</option>
              </select>
              <button
                type="button"
                onClick={() => setSortDir((d) => (d === "asc" ? "desc" : "asc"))}
                className="rounded-lg border border-slate-700 bg-[#0d111a] px-2 py-1 text-xs text-slate-200 hover:bg-slate-800"
              >
                {sortDir === "asc" ? "↑ Asc" : "↓ Desc"}
              </button>
              <button
                type="button"
                onClick={resetFilters}
                className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs text-slate-400 hover:bg-slate-800 hover:text-white"
              >
                <RotateCcw className="h-3 w-3" />
                Reset
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Results */}
      {loading && !result ? (
        <div className="py-16 text-center text-slate-400">Searching your vault...</div>
      ) : result && result.items.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-800 py-16 text-center">
          <p className="text-slate-300">No cards match the current filters.</p>
          <div className="mt-3 flex justify-center gap-3">
            <button
              type="button"
              onClick={resetFilters}
              className="rounded-lg border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs text-slate-200"
            >
              Clear Filters
            </button>
            <Link
              to="/add"
              className="rounded-lg bg-amber-500 px-3 py-1.5 text-xs font-semibold text-slate-950"
            >
              Add Cards to Vault
            </Link>
          </div>
        </div>
      ) : viewMode === "grid" ? (
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6">
          {result?.items.map((entry) => (
            <div
              key={entry.id}
              onClick={() => setSelectedCardId(entry.cardId)}
              className="group cursor-pointer rounded-xl border border-slate-800/80 bg-[#121722] p-2 transition-all hover:border-amber-500/50 hover:shadow-lg hover:shadow-amber-500/5"
            >
              <div className="relative">
                <CardImage card={entry.card} size="high" />
                {entry.finish !== "normal" && (
                  <span className="holo-badge absolute left-2 top-2 rounded px-1.5 py-0.5 text-[10px] font-bold uppercase text-slate-950 shadow">
                    {FINISH_LABELS[entry.finish]}
                  </span>
                )}
                <div className="absolute bottom-2 left-2 right-2 flex items-center justify-between">
                  <span className="rounded-md bg-slate-950/90 px-2 py-0.5 font-mono text-xs font-semibold text-amber-300 backdrop-blur">
                    {formatPrice(entry.unitPrice)}
                  </span>
                  <div className="flex items-center rounded-md bg-slate-950/90 backdrop-blur ring-1 ring-slate-700/80">
                    <button
                      type="button"
                      onClick={(e) => void quickAdjustQty(entry, -1, e)}
                      className="px-1.5 py-0.5 text-slate-300 hover:text-white"
                      title="Remove 1 copy"
                    >
                      <Minus className="h-3 w-3" />
                    </button>
                    <span className="px-1 font-mono text-xs font-bold text-white">×{entry.quantity}</span>
                    <button
                      type="button"
                      onClick={(e) => void quickAdjustQty(entry, 1, e)}
                      className="px-1.5 py-0.5 text-slate-300 hover:text-white"
                      title="Add 1 copy"
                    >
                      <Plus className="h-3 w-3" />
                    </button>
                  </div>
                </div>
              </div>
              <div className="mt-2 px-0.5">
                <div className="truncate text-xs font-semibold text-slate-100">{entry.card.name}</div>
                <div className="mt-0.5 flex items-center justify-between text-[11px] text-slate-500">
                  <span className="uppercase">
                    {entry.card.setCode} #{entry.card.localId}
                  </span>
                  <span className="max-w-[90px] truncate">{entry.location}</span>
                </div>
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-slate-800 bg-[#121722]">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-800 bg-[#0d111a] text-xs uppercase tracking-wider text-slate-400">
              <tr>
                <th className="px-4 py-3">Qty</th>
                <th className="px-4 py-3">Card</th>
                <th className="px-4 py-3">Type / HP</th>
                <th className="px-4 py-3">Category</th>
                <th className="px-4 py-3">Set</th>
                <th className="px-4 py-3">Finish / Cond</th>
                <th className="px-4 py-3">Location</th>
                <th className="px-4 py-3 text-right">Unit EUR</th>
                <th className="px-4 py-3 text-right">Total</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70">
              {result?.items.map((entry) => (
                <tr
                  key={entry.id}
                  onClick={() => setSelectedCardId(entry.cardId)}
                  className="cursor-pointer hover:bg-slate-800/40"
                >
                  <td className="px-4 py-2.5">
                    <div className="inline-flex items-center gap-1 font-mono text-xs">
                      <button
                        type="button"
                        onClick={(e) => void quickAdjustQty(entry, -1, e)}
                        className="rounded bg-slate-800 p-0.5 hover:bg-slate-700"
                      >
                        <Minus className="h-3 w-3" />
                      </button>
                      <span className="min-w-[20px] text-center font-bold">{entry.quantity}</span>
                      <button
                        type="button"
                        onClick={(e) => void quickAdjustQty(entry, 1, e)}
                        className="rounded bg-slate-800 p-0.5 hover:bg-slate-700"
                      >
                        <Plus className="h-3 w-3" />
                      </button>
                    </div>
                  </td>
                  <td className="px-4 py-2.5 font-medium text-white">
                    {entry.card.name}
                    {entry.inDecks.length > 0 && (
                      <span className="ml-2 rounded bg-indigo-500/20 px-1.5 py-0.5 text-[10px] text-indigo-300">
                        {entry.inDecks.length} deck{entry.inDecks.length > 1 ? "s" : ""}
                      </span>
                    )}
                  </td>
                  <td className="px-4 py-2.5">
                    <div className="flex items-center gap-1.5">
                      <PokemonTypePips types={entry.card.types} size="xs" />
                      {entry.card.hp !== null && (
                        <span className="font-mono text-xs text-slate-300">{entry.card.hp} HP</span>
                      )}
                    </div>
                  </td>
                  <td className="px-4 py-2.5 text-xs text-slate-400">
                    {entry.card.category}
                    {entry.card.stage ? ` • ${entry.card.stage}` : ""}
                    {entry.card.trainerType ? ` • ${entry.card.trainerType}` : ""}
                  </td>
                  <td className="px-4 py-2.5 font-mono text-xs uppercase text-slate-300">
                    {entry.card.setCode} #{entry.card.localId}
                  </td>
                  <td className="px-4 py-2.5 text-xs">
                    <span className="text-slate-300">{FINISH_LABELS[entry.finish]}</span>{" "}
                    <span className="text-slate-500">/ {entry.condition}</span>
                  </td>
                  <td className="px-4 py-2.5 text-xs text-slate-400">{entry.location}</td>
                  <td className="px-4 py-2.5 text-right font-mono text-xs text-amber-300">
                    {formatPrice(entry.unitPrice)}
                  </td>
                  <td className="px-4 py-2.5 text-right font-mono text-xs font-semibold text-white">
                    {entry.totalEur !== null ? formatEur(entry.totalEur) : "—"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Pagination */}
      {totalPages > 1 && (
        <div className="flex items-center justify-center gap-3 pt-2 text-sm">
          <button
            type="button"
            disabled={page <= 1}
            onClick={() => setPage((p) => p - 1)}
            className="rounded-lg border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs text-slate-200 disabled:opacity-40"
          >
            Previous
          </button>
          <span className="font-mono text-xs text-slate-400">
            Page {page} / {totalPages}
          </span>
          <button
            type="button"
            disabled={page >= totalPages}
            onClick={() => setPage((p) => p + 1)}
            className="rounded-lg border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs text-slate-200 disabled:opacity-40"
          >
            Next
          </button>
        </div>
      )}

      <CardDetailModal
        cardId={selectedCardId}
        onClose={() => setSelectedCardId(null)}
        onChanged={() => {
          void loadCollection();
          void loadFacets();
        }}
      />
    </div>
  );
}
