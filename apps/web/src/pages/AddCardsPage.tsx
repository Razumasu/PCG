import { useEffect, useState } from "react";
import { Check, Loader2, Plus, Search, Upload, Sparkles, AlertTriangle } from "lucide-react";
import {
  FINISH_LABELS,
  formatPrice,
  getDefaultFinishForCard,
  getEffectivePrice,
  POKEMON_TYPES,
  type Card,
  type CardCategory,
  type CollectionEntry,
  type Condition,
  type Finish,
  type PokemonType,
} from "@pcg/shared";
import { api, type TcgdexSearchCard } from "../api";
import { CardImage } from "../components/CardImage";
import { CardRulesPanel, PokemonTypePips } from "../components/TypeSymbols";

export function AddCardsPage() {
  const [tab, setTab] = useState<"quick" | "bulk">("quick");

  // Quick Add state
  const [query, setQuery] = useState("");
  const [searchCategory, setSearchCategory] = useState<CardCategory | "">("");
  const [searchType, setSearchType] = useState<PokemonType | "">("");
  const [searching, setSearching] = useState(false);
  const [results, setResults] = useState<TcgdexSearchCard[]>([]);
  const [selectedCard, setSelectedCard] = useState<Card | null>(null);
  const [printings, setPrintings] = useState<Card[]>([]);
  const [loadingPrintings, setLoadingPrintings] = useState(false);

  // Sticky entry form
  const [quantity, setQuantity] = useState(1);
  const [finish, setFinish] = useState<Finish>("normal");
  const [condition, setCondition] = useState<Condition>("NM");
  const [language, setLanguage] = useState("en");
  const [location, setLocation] = useState("Unsorted");
  const [purchasePriceEur, setPurchasePriceEur] = useState("");
  const [notes, setNotes] = useState("");
  const [existingLocations, setExistingLocations] = useState<string[]>([]);

  const [adding, setAdding] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [sessionAdded, setSessionAdded] = useState<CollectionEntry[]>([]);

  // Bulk Import state
  const [bulkText, setBulkText] = useState("");
  const [bulkLocation, setBulkLocation] = useState("Unsorted");
  const [bulkCondition, setBulkCondition] = useState<Condition>("NM");
  const [bulkLanguage, setBulkLanguage] = useState("en");
  const [importing, setImporting] = useState(false);
  const [importResult, setImportResult] = useState<{
    importedRows: number;
    totalQuantityAdded: number;
    failedRows: Array<{ lineNumber: number; raw: string; reason: string }>;
  } | null>(null);

  useEffect(() => {
    void api.getCollectionFacets().then((f) => {
      setExistingLocations(f.locations.map((l) => l.name));
    });
  }, []);

  const handleSearch = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!query.trim() && !searchCategory && !searchType) return;
    setSearching(true);
    setSelectedCard(null);
    setPrintings([]);
    try {
      const res = await api.searchTcgdex({
        q: query.trim() || undefined,
        category: searchCategory || undefined,
        types: searchType || undefined,
        page: 1,
        pageSize: 24,
      });
      setResults(res.cards);
      if (res.cards.length === 1) {
        void selectCardForPrintings(res.cards[0]);
      }
    } finally {
      setSearching(false);
    }
  };

  const pickCard = (card: Card) => {
    setSelectedCard(card);
    setFinish(getDefaultFinishForCard(card));
  };

  const selectCardForPrintings = async (card: Card) => {
    pickCard(card);
    setLoadingPrintings(true);
    try {
      const res = await api.getCardPrintings(card.name);
      setPrintings(res.printings.length > 0 ? res.printings : [card]);
    } catch {
      setPrintings([card]);
    } finally {
      setLoadingPrintings(false);
    }
  };

  const handleAdd = async () => {
    if (!selectedCard) return;
    setAdding(true);
    setToast(null);
    try {
      const entry = await api.addToCollection({
        cardId: selectedCard.id,
        quantity,
        finish,
        condition,
        language,
        location: location.trim() || "Unsorted",
        purchasePriceEur: purchasePriceEur !== "" ? Number(purchasePriceEur) : null,
        notes: notes.trim() || null,
      });
      setSessionAdded((prev) => [entry, ...prev.filter((x) => x.id !== entry.id)]);
      setToast(
        `Added ${quantity}× ${selectedCard.name} (${selectedCard.setCode.toUpperCase()} #${selectedCard.localId}) to ${entry.location}`
      );
      setQuantity(1);
      setPurchasePriceEur("");
      setNotes("");
      if (!existingLocations.includes(entry.location)) {
        setExistingLocations((prev) => [...prev, entry.location]);
      }
    } catch (err) {
      setToast(`Error: ${err instanceof Error ? err.message : String(err)}`);
    } finally {
      setAdding(false);
    }
  };

  const handleBulkFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    setBulkText(text);
  };

  const handleBulkImport = async () => {
    if (!bulkText.trim()) return;
    setImporting(true);
    setImportResult(null);
    try {
      const res = await api.bulkImportCollection({
        input: bulkText,
        defaultLocation: bulkLocation.trim() || "Unsorted",
        defaultCondition: bulkCondition,
        defaultLanguage: bulkLanguage.trim() || "en",
      });
      setImportResult(res);
    } finally {
      setImporting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-white">Add & Import Cards</h1>
          <p className="text-sm text-slate-400">
            Look up any Pokémon card via TCGdex by name, Set + Number (e.g.{" "}
            <code className="text-amber-300">MEW 006</code>), or TCGdex ID — high-res scans, attacks, and Cardmarket EUR prices load automatically.
          </p>
        </div>
        <div className="inline-flex rounded-xl border border-slate-800 bg-[#121722] p-1">
          <button
            type="button"
            onClick={() => setTab("quick")}
            className={`rounded-lg px-4 py-1.5 text-sm font-medium transition-colors ${
              tab === "quick" ? "bg-amber-500 text-slate-950" : "text-slate-400 hover:text-white"
            }`}
          >
            Quick Add & Printing Picker
          </button>
          <button
            type="button"
            onClick={() => setTab("bulk")}
            className={`rounded-lg px-4 py-1.5 text-sm font-medium transition-colors ${
              tab === "bulk" ? "bg-amber-500 text-slate-950" : "text-slate-400 hover:text-white"
            }`}
          >
            Bulk List / PTCGL / CSV
          </button>
        </div>
      </div>

      {toast && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-2.5 text-sm text-emerald-200">
          <Check className="h-4 w-4 shrink-0" />
          {toast}
        </div>
      )}

      {tab === "quick" ? (
        <div className="grid gap-6 xl:grid-cols-[1fr_380px]">
          {/* Left: TCGdex Search & Printing Picker */}
          <div className="space-y-5">
            <form onSubmit={(e) => void handleSearch(e)} className="flex flex-wrap gap-2">
              <div className="relative min-w-[240px] flex-1">
                <Search className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-slate-500" />
                <input
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder='Search card name (e.g. "Charizard ex"), Set + Number ("MEW 006", "OBF 125"), or ID ("sv03.5-006")...'
                  className="w-full rounded-xl border border-slate-700 bg-[#121722] py-2.5 pl-10 pr-4 text-sm text-white placeholder-slate-500 focus:border-amber-500 focus:outline-none"
                />
              </div>
              <select
                value={searchCategory}
                onChange={(e) => setSearchCategory(e.target.value as CardCategory | "")}
                className="rounded-xl border border-slate-700 bg-[#121722] px-3 py-2 text-xs text-slate-200"
              >
                <option value="">All Categories</option>
                <option value="Pokemon">Pokémon</option>
                <option value="Trainer">Trainer</option>
                <option value="Energy">Energy</option>
              </select>
              <select
                value={searchType}
                onChange={(e) => setSearchType(e.target.value as PokemonType | "")}
                className="rounded-xl border border-slate-700 bg-[#121722] px-3 py-2 text-xs text-slate-200"
              >
                <option value="">Any Type</option>
                {POKEMON_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
              <button
                type="submit"
                disabled={searching}
                className="inline-flex items-center gap-2 rounded-xl bg-amber-500 px-5 py-2.5 text-sm font-semibold text-slate-950 hover:bg-amber-400 disabled:opacity-50"
              >
                {searching ? <Loader2 className="h-4 w-4 animate-spin" /> : <Search className="h-4 w-4" />}
                Search TCGdex
              </button>
            </form>

            {/* Selected Card + Visual Printing Picker */}
            {selectedCard && (
              <div className="space-y-5 rounded-2xl border border-amber-500/30 bg-[#121722] p-5">
                <div className="grid gap-5 sm:grid-cols-[200px_1fr]">
                  <CardImage card={selectedCard} size="high" useRemoteDirect />
                  <div className="space-y-3">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <h2 className="text-xl font-bold text-white">{selectedCard.name}</h2>
                        <PokemonTypePips types={selectedCard.types} size="sm" />
                        {selectedCard.hp !== null && (
                          <span className="rounded bg-rose-500/15 px-1.5 py-0.5 font-mono text-xs font-bold text-rose-300">
                            {selectedCard.hp} HP
                          </span>
                        )}
                      </div>
                      <p className="text-sm text-slate-400">
                        {selectedCard.category}
                        {selectedCard.stage ? ` • ${selectedCard.stage}` : ""}
                        {selectedCard.trainerType ? ` • ${selectedCard.trainerType}` : ""} •{" "}
                        <span className="font-mono uppercase text-amber-300">
                          {selectedCard.setCode} #{selectedCard.localId}
                        </span>{" "}
                        ({selectedCard.setName}) • {selectedCard.rarity}
                      </p>
                    </div>

                    <div className="max-h-48 overflow-y-auto rounded-xl border border-slate-800 bg-[#0d111a] p-3">
                      <CardRulesPanel card={selectedCard} />
                    </div>

                    {/* Add Form */}
                    <div className="grid gap-3 pt-1 sm:grid-cols-3">
                      <div>
                        <label className="mb-1 block text-xs text-slate-400">Quantity</label>
                        <input
                          type="number"
                          min={1}
                          max={999}
                          value={quantity}
                          onChange={(e) => setQuantity(Math.max(1, Number(e.target.value) || 1))}
                          className="w-full rounded-lg border border-slate-700 bg-[#0d111a] px-3 py-1.5 text-sm text-white"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-xs text-slate-400">Finish</label>
                        <select
                          value={finish}
                          onChange={(e) => setFinish(e.target.value as Finish)}
                          className="w-full rounded-lg border border-slate-700 bg-[#0d111a] px-3 py-1.5 text-sm text-white"
                        >
                          {(Object.keys(FINISH_LABELS) as Finish[]).map((f) => (
                            <option key={f} value={f}>
                              {FINISH_LABELS[f]}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="mb-1 block text-xs text-slate-400">Condition</label>
                        <select
                          value={condition}
                          onChange={(e) => setCondition(e.target.value as Condition)}
                          className="w-full rounded-lg border border-slate-700 bg-[#0d111a] px-3 py-1.5 text-sm text-white"
                        >
                          <option value="NM">Near Mint (NM)</option>
                          <option value="LP">Lightly Played (LP)</option>
                          <option value="MP">Moderately Played (MP)</option>
                          <option value="HP">Heavily Played (HP)</option>
                          <option value="DMG">Damaged (DMG)</option>
                        </select>
                      </div>
                    </div>

                    <div className="grid gap-3 sm:grid-cols-3">
                      <div>
                        <label className="mb-1 block text-xs text-slate-400">Storage Location</label>
                        <input
                          type="text"
                          list="location-options"
                          value={location}
                          onChange={(e) => setLocation(e.target.value)}
                          placeholder="e.g. Trade Binder, ETB 151"
                          className="w-full rounded-lg border border-slate-700 bg-[#0d111a] px-3 py-1.5 text-sm text-white"
                        />
                        <datalist id="location-options">
                          {existingLocations.map((loc) => (
                            <option key={loc} value={loc} />
                          ))}
                        </datalist>
                      </div>
                      <div>
                        <label className="mb-1 block text-xs text-slate-400">Paid EUR (optional)</label>
                        <input
                          type="number"
                          min={0}
                          step="0.01"
                          value={purchasePriceEur}
                          onChange={(e) => setPurchasePriceEur(e.target.value)}
                          placeholder={
                            selectedCard.prices.eur !== null ? selectedCard.prices.eur.toFixed(2) : "0.00"
                          }
                          className="w-full rounded-lg border border-slate-700 bg-[#0d111a] px-3 py-1.5 text-sm text-white"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-xs text-slate-400">Language</label>
                        <input
                          type="text"
                          value={language}
                          onChange={(e) => setLanguage(e.target.value)}
                          className="w-full rounded-lg border border-slate-700 bg-[#0d111a] px-3 py-1.5 text-sm uppercase text-white"
                        />
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                      <div className="text-sm">
                        <span className="text-slate-400">Market Price: </span>
                        <span className="font-mono font-bold text-amber-300">
                          {formatPrice(getEffectivePrice(selectedCard.prices, finish))}
                        </span>
                      </div>
                      <button
                        type="button"
                        disabled={adding}
                        onClick={() => void handleAdd()}
                        className="inline-flex items-center gap-2 rounded-xl bg-emerald-500 px-5 py-2 text-sm font-semibold text-slate-950 shadow-lg shadow-emerald-500/20 hover:bg-emerald-400 disabled:opacity-50"
                      >
                        {adding ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
                        Add {quantity}× to Vault
                      </button>
                    </div>
                  </div>
                </div>

                {/* Visual Printing Picker */}
                <div className="border-t border-slate-800 pt-4">
                  <div className="mb-2 flex items-center justify-between">
                    <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                      Pick Exact Set / Art Printing ({printings.length} found)
                    </h3>
                    {loadingPrintings && (
                      <span className="inline-flex items-center gap-1 text-xs text-slate-400">
                        <Loader2 className="h-3 w-3 animate-spin" /> Loading printings...
                      </span>
                    )}
                  </div>
                  <div className="flex gap-2.5 overflow-x-auto pb-2">
                    {printings.slice(0, 36).map((p) => {
                      const active = p.id === selectedCard.id;
                      const price = getEffectivePrice(p.prices, getDefaultFinishForCard(p));
                      return (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() => pickCard(p)}
                          className={`w-28 shrink-0 rounded-xl border p-1.5 text-left transition-all ${
                            active
                              ? "border-amber-400 bg-amber-500/15 ring-1 ring-amber-400"
                              : "border-slate-800 bg-[#0d111a] hover:border-slate-600"
                          }`}
                        >
                          <CardImage card={p} size="low" useRemoteDirect />
                          <div className="mt-1 truncate font-mono text-[10px] font-bold uppercase text-slate-200">
                            {p.setCode} #{p.localId}
                          </div>
                          <div className="truncate text-[10px] text-slate-500">{p.setName}</div>
                          <div className="font-mono text-[10px] text-amber-300">{formatPrice(price)}</div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}

            {/* Search Results Grid */}
            {results.length > 0 && (
              <div>
                <h3 className="mb-3 text-xs font-semibold uppercase tracking-wider text-slate-400">
                  Search Results ({results.length}) — Click a card to pick printing & add
                </h3>
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
                  {results.map((card) => (
                    <button
                      key={card.id}
                      type="button"
                      onClick={() => void selectCardForPrintings(card)}
                      className={`group rounded-xl border p-2 text-left transition-all ${
                        selectedCard?.id === card.id
                          ? "border-amber-400 bg-amber-500/10"
                          : "border-slate-800 bg-[#121722] hover:border-slate-600"
                      }`}
                    >
                      <div className="relative">
                        <CardImage card={card} size="low" useRemoteDirect />
                        {card.ownedQuantity > 0 && (
                          <span className="absolute right-1.5 top-1.5 rounded bg-emerald-500/90 px-1.5 py-0.5 font-mono text-[10px] font-bold text-slate-950">
                            Own {card.ownedQuantity}
                          </span>
                        )}
                      </div>
                      <div className="mt-1.5 truncate text-xs font-semibold text-white">{card.name}</div>
                      <div className="flex items-center justify-between text-[11px] text-slate-500">
                        <span className="uppercase">
                          {card.setCode} #{card.localId}
                        </span>
                        <span className="font-mono text-amber-300">
                          {formatPrice(getEffectivePrice(card.prices, getDefaultFinishForCard(card)))}
                        </span>
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Right: Session Log */}
          <div className="h-fit rounded-2xl border border-slate-800 bg-[#121722] p-5">
            <h2 className="inline-flex items-center gap-2 text-sm font-semibold uppercase tracking-wider text-slate-300">
              <Sparkles className="h-4 w-4 text-amber-400" />
              Added This Session ({sessionAdded.length})
            </h2>
            {sessionAdded.length === 0 ? (
              <p className="mt-4 text-xs leading-relaxed text-slate-500">
                Cards you add appear here. Your storage location, finish, and condition stay sticky so cataloging a whole binder or Elite Trainer Box goes quickly.
              </p>
            ) : (
              <div className="mt-3 divide-y divide-slate-800/70">
                {sessionAdded.map((entry) => (
                  <div key={entry.id} className="flex items-center justify-between py-2.5 text-xs">
                    <div className="min-w-0">
                      <div className="truncate font-medium text-white">{entry.card.name}</div>
                      <div className="text-slate-500">
                        {entry.card.setCode.toUpperCase()} #{entry.card.localId} • {FINISH_LABELS[entry.finish]} •{" "}
                        {entry.location}
                      </div>
                    </div>
                    <div className="text-right font-mono">
                      <div className="font-bold text-emerald-400">×{entry.quantity}</div>
                      <div className="text-amber-300">{formatPrice(entry.unitPrice)}</div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      ) : (
        /* BULK IMPORT TAB */
        <div className="grid gap-6 lg:grid-cols-[1fr_360px]">
          <div className="space-y-4 rounded-2xl border border-slate-800 bg-[#121722] p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-300">
                Paste Card List, PTCGL Export, or Upload CSV
              </h2>
              <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-700">
                <Upload className="h-3.5 w-3.5" />
                Upload .csv / .txt
                <input
                  type="file"
                  accept=".csv,.txt"
                  onChange={(e) => void handleBulkFileUpload(e)}
                  className="hidden"
                />
              </label>
            </div>

            <textarea
              rows={14}
              value={bulkText}
              onChange={(e) => setBulkText(e.target.value)}
              placeholder={`Paste PTCGL / Limitless lists, plain text, or CSV exports:\n\n4 Charmander MEW 4\n2 Charmeleon PAF 8\n3 Charizard ex OBF 125\n4 Ultra Ball SVI 196 *RH*\n1 Prime Catcher TEF 157\n6 Basic {R} Energy SVE 2`}
              className="w-full rounded-xl border border-slate-700 bg-[#0d111a] p-3.5 font-mono text-xs text-slate-100 placeholder-slate-600 focus:border-amber-500 focus:outline-none"
            />

            <div className="grid gap-3 sm:grid-cols-3">
              <div>
                <label className="mb-1 block text-xs text-slate-400">Default Location</label>
                <input
                  type="text"
                  value={bulkLocation}
                  onChange={(e) => setBulkLocation(e.target.value)}
                  className="w-full rounded-lg border border-slate-700 bg-[#0d111a] px-3 py-1.5 text-sm text-white"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs text-slate-400">Default Condition</label>
                <select
                  value={bulkCondition}
                  onChange={(e) => setBulkCondition(e.target.value as Condition)}
                  className="w-full rounded-lg border border-slate-700 bg-[#0d111a] px-3 py-1.5 text-sm text-white"
                >
                  <option value="NM">NM</option>
                  <option value="LP">LP</option>
                  <option value="MP">MP</option>
                  <option value="HP">HP</option>
                  <option value="DMG">DMG</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs text-slate-400">Default Language</label>
                <input
                  type="text"
                  value={bulkLanguage}
                  onChange={(e) => setBulkLanguage(e.target.value)}
                  className="w-full rounded-lg border border-slate-700 bg-[#0d111a] px-3 py-1.5 text-sm uppercase text-white"
                />
              </div>
            </div>

            <button
              type="button"
              disabled={importing || !bulkText.trim()}
              onClick={() => void handleBulkImport()}
              className="inline-flex items-center gap-2 rounded-xl bg-amber-500 px-5 py-2.5 text-sm font-semibold text-slate-950 hover:bg-amber-400 disabled:opacity-50"
            >
              {importing ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />}
              {importing ? "Resolving via TCGdex & Importing..." : "Import Into Collection"}
            </button>
          </div>

          <div className="h-fit space-y-4 rounded-2xl border border-slate-800 bg-[#121722] p-5 text-xs text-slate-400">
            <h3 className="text-sm font-semibold uppercase tracking-wider text-slate-200">Supported Formats</h3>
            <ul className="list-disc space-y-1.5 pl-4">
              <li>
                <strong className="text-slate-200">PTCGL / Limitless:</strong>{" "}
                <code>3 Charizard ex OBF 125</code>, <code>4 Ultra Ball SVI 196</code>
              </li>
              <li>
                <strong className="text-slate-200">Finish markers:</strong> <code>*H*</code> (Holo),{" "}
                <code>*RH*</code> (Reverse Holo), <code>*1E*</code> (1st Edition), <code>*P*</code> (Promo)
              </li>
              <li>
                <strong className="text-slate-200">CSV exports:</strong> Collectr, TCGplayer, Dragon Shield Pokémon,
                and PCG Vault CSV exports.
              </li>
              <li>Duplicate entries automatically increment quantity cleanly.</li>
            </ul>

            {importResult && (
              <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3.5 text-slate-100">
                <div className="font-semibold text-emerald-300">Import Complete</div>
                <div className="mt-1">
                  Imported <strong>{importResult.importedRows}</strong> lines (+{importResult.totalQuantityAdded} total
                  cards).
                </div>
                {importResult.failedRows.length > 0 && (
                  <div className="mt-3 border-t border-slate-700 pt-2">
                    <div className="flex items-center gap-1 font-semibold text-rose-300">
                      <AlertTriangle className="h-3.5 w-3.5" />
                      {importResult.failedRows.length} Unmatched Line(s):
                    </div>
                    <ul className="mt-1 space-y-1 font-mono text-[11px] text-rose-200">
                      {importResult.failedRows.map((f) => (
                        <li key={f.lineNumber}>
                          L{f.lineNumber}: {f.raw} ({f.reason})
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
