import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import {
  AlertTriangle,
  ArrowLeft,
  Check,
  CheckCircle2,
  Copy,
  Download,
  Eye,
  Minus,
  Plus,
  Search,
  Shuffle,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import {
  formatEur,
  formatPrice,
  isBasicPokemon,
  POKEMON_TYPES,
  type Card,
  type CollectionEntry,
  type DeckBoard,
  type DeckCardEntry,
  type DeckDetail,
  type DeckFormat,
  type DeckStatus,
} from "@pcg/shared";
import { api, type TcgdexSearchCard } from "../api";
import { CardImage } from "../components/CardImage";
import { CardDetailModal } from "../components/CardDetailModal";
import { PokemonTypePips, TypePip } from "../components/TypeSymbols";

const ROLE_PRESETS = [
  "",
  "Main Attacker",
  "Secondary Attacker",
  "Support Pokémon",
  "Draw / Consistency",
  "Ball Search",
  "Gust / Disruption",
  "Switching / Mobility",
  "Recovery",
  "Energy Acceleration",
  "Stadium",
  "Tool",
  "ACE SPEC",
  "Basic Energy",
  "Special Energy",
];

type GroupMode = "category" | "role" | "subtype" | "ownership";

export function DeckBuilderPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();

  const [deck, setDeck] = useState<DeckDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<"list" | "analytics" | "missing" | "notes">("list");
  const [boardFilter, setBoardFilter] = useState<DeckBoard>("mainboard");
  const [groupMode, setGroupMode] = useState<GroupMode>("category");
  const [showValidation, setShowValidation] = useState(false);

  // Hovered & modal card
  const [hoveredCard, setHoveredCard] = useState<Card | null>(null);
  const [detailCardId, setDetailCardId] = useState<string | null>(null);

  // Notes editor
  const [notesDraft, setNotesDraft] = useState("");
  const [savingNotes, setSavingNotes] = useState(false);
  const [copiedWants, setCopiedWants] = useState(false);

  // Right-side Add Cards panel
  const [addSource, setAddSource] = useState<"collection" | "tcgdex">("collection");
  const [addBoard, setAddBoard] = useState<DeckBoard>("mainboard");
  const [addQuery, setAddQuery] = useState("");
  const [respectDeckRules, setRespectDeckRules] = useState(true);
  const [collectionMatches, setCollectionMatches] = useState<CollectionEntry[]>([]);
  const [tcgdexMatches, setTcgdexMatches] = useState<TcgdexSearchCard[]>([]);
  const [searchingAdd, setSearchingAdd] = useState(false);

  // Import decklist modal
  const [showImport, setShowImport] = useState(false);
  const [importText, setImportText] = useState("");
  const [importing, setImporting] = useState(false);

  // Opening Hand + 6 Prize Cards Simulator
  const [showHand, setShowHand] = useState(false);
  const [shuffledDeck, setShuffledDeck] = useState<Card[]>([]);
  const [handCount, setHandCount] = useState(7);
  const [revealPrizes, setRevealPrizes] = useState(false);

  const loadDeck = useCallback(async () => {
    if (!id) return;
    try {
      const d = await api.getDeck(id);
      setDeck(d);
      setNotesDraft(d.description);
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    void loadDeck();
  }, [loadDeck]);

  const runAddSearch = useCallback(async () => {
    if (!deck) return;
    setSearchingAdd(true);
    try {
      const formatFilter =
        respectDeckRules && deck.format !== "casual" ? deck.format : undefined;

      if (addSource === "collection") {
        const res = await api.searchCollection({
          q: addQuery || undefined,
          format: formatFilter,
          sortBy: "name",
          sortDir: "asc",
          page: 1,
          pageSize: 40,
        });
        setCollectionMatches(res.items);
      } else {
        if (!addQuery.trim()) {
          setTcgdexMatches([]);
          return;
        }
        const res = await api.searchTcgdex({
          q: addQuery.trim(),
          format: formatFilter,
          page: 1,
          pageSize: 20,
        });
        setTcgdexMatches(res.cards);
      }
    } finally {
      setSearchingAdd(false);
    }
  }, [deck, addSource, addQuery, respectDeckRules]);

  useEffect(() => {
    const t = setTimeout(() => {
      void runAddSearch();
    }, 250);
    return () => clearTimeout(t);
  }, [runAddSearch]);

  const handleAddCardToDeck = async (card: Card, targetBoard: DeckBoard = addBoard) => {
    if (!deck) return;
    const existing = deck.cards.find((c) => c.cardId === card.id && c.board === targetBoard);
    const nextQty = (existing?.quantity ?? 0) + 1;
    const res = await api.upsertDeckCards(deck.id, [
      { cardId: card.id, quantity: nextQty, board: targetBoard },
    ]);
    setDeck(res.deck);
  };

  const handleUpdateDeckCard = async (
    entry: DeckCardEntry,
    patch: { quantity?: number; board?: DeckBoard; category?: string | null }
  ) => {
    if (!deck) return;
    const updated = await api.updateDeckCard(deck.id, entry.id, patch);
    setDeck(updated);
  };

  const handleMetaUpdate = async (patch: {
    name?: string;
    format?: DeckFormat;
    status?: DeckStatus;
    description?: string;
  }) => {
    if (!deck) return;
    const updated = await api.updateDeckMetadata(deck.id, patch);
    setDeck(updated);
  };

  const handleDeleteDeck = async () => {
    if (!deck || !confirm(`Delete deck "${deck.name}"? Your collection cards will NOT be affected.`)) {
      return;
    }
    await api.deleteDeck(deck.id);
    navigate("/decks");
  };

  const handleImportSubmit = async () => {
    if (!deck || !importText.trim()) return;
    setImporting(true);
    try {
      const res = await api.importDecklist(deck.id, importText);
      setDeck(res.deck);
      setImportText("");
      setShowImport(false);
    } finally {
      setImporting(false);
    }
  };

  const drawNewOpeningHand = () => {
    if (!deck) return;
    const poolCards: Card[] = [];
    for (const entry of deck.cards) {
      if (entry.board !== "mainboard") continue;
      for (let i = 0; i < entry.quantity; i++) {
        poolCards.push(entry.card);
      }
    }
    // Fisher-Yates shuffle
    for (let i = poolCards.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [poolCards[i], poolCards[j]] = [poolCards[j], poolCards[i]];
    }
    setShuffledDeck(poolCards);
    setHandCount(7);
    setRevealPrizes(false);
    setShowHand(true);
  };

  const filteredEntries = useMemo(() => {
    if (!deck) return [];
    return deck.cards.filter((c) => c.board === boardFilter);
  }, [deck, boardFilter]);

  const groupedEntries = useMemo(() => {
    const groups = new Map<string, DeckCardEntry[]>();
    for (const entry of filteredEntries) {
      let key: string;
      if (groupMode === "role") {
        key = entry.category?.trim() || entry.card.category;
      } else if (groupMode === "subtype") {
        if (entry.card.category === "Pokemon") {
          key = `Pokémon — ${entry.card.stage || "Basic"}`;
        } else if (entry.card.category === "Trainer") {
          key = `Trainer — ${entry.card.trainerType || "Other"}`;
        } else {
          key = `Energy — ${entry.card.energyType || "Basic"}`;
        }
      } else if (groupMode === "ownership") {
        key =
          entry.missingQuantity > 0
            ? "Missing from Collection"
            : entry.isSharedAcrossActiveDecks
              ? "Owned (Shared Across Active Decks)"
              : "Owned";
      } else {
        key = entry.card.category === "Pokemon" ? "Pokémon" : entry.card.category;
      }

      const list = groups.get(key) ?? [];
      list.push(entry);
      groups.set(key, list);
    }

    const order = ["Pokémon", "Trainer", "Energy"];
    return Array.from(groups.entries()).sort(([a], [b]) => {
      const ia = order.indexOf(a);
      const ib = order.indexOf(b);
      if (ia !== -1 && ib !== -1) return ia - ib;
      if (ia !== -1) return -1;
      if (ib !== -1) return 1;
      return a.localeCompare(b);
    });
  }, [filteredEntries, groupMode]);

  if (loading || !deck) {
    return <div className="py-20 text-center text-slate-400">Loading deck...</div>;
  }

  const missingEntries = deck.cards.filter((c) => c.board !== "maybeboard" && c.missingQuantity > 0);
  const errorIssues = deck.validation.issues.filter((i) => i.severity === "error");
  const warningIssues = deck.validation.issues.filter((i) => i.severity === "warning");

  const copyWantsList = () => {
    const text = missingEntries
      .map((c) => `${c.missingQuantity} ${c.card.name} (${c.card.setCode.toUpperCase()} ${c.card.localId})`)
      .join("\n");
    void navigator.clipboard.writeText(text);
    setCopiedWants(true);
    setTimeout(() => setCopiedWants(false), 2000);
  };

  const maxAttackCurve = Math.max(1, ...deck.analytics.attackCostCurve.map((b) => b.count));

  // Hand simulator breakdown: first 7 (+ extra draws) vs 6 prizes (indices 7..12 when handCount=7)
  const openingSeven = shuffledDeck.slice(0, 7);
  const isMulligan = openingSeven.length > 0 && !openingSeven.some((c) => isBasicPokemon(c));
  const prizeCards = shuffledDeck.slice(7, 13);
  const extraDrawn = shuffledDeck.slice(13, 13 + Math.max(0, handCount - 7));
  const handCards = [...openingSeven, ...extraDrawn];

  return (
    <div className="space-y-5">
      {/* Top Bar */}
      <div className="rounded-2xl border border-slate-800 bg-[#121722] p-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-3">
            <Link
              to="/decks"
              className="rounded-lg border border-slate-700 bg-slate-800/80 p-2 text-slate-300 hover:text-white"
            >
              <ArrowLeft className="h-4 w-4" />
            </Link>
            <div>
              <div className="flex flex-wrap items-center gap-2.5">
                <input
                  type="text"
                  defaultValue={deck.name}
                  onBlur={(e) => {
                    const next = e.target.value.trim();
                    if (next && next !== deck.name) void handleMetaUpdate({ name: next });
                  }}
                  className="bg-transparent text-xl font-bold text-white focus:rounded focus:bg-slate-900 focus:px-2 focus:outline-none"
                />
                <PokemonTypePips types={deck.validation.pokemonTypes} size="sm" />
              </div>
              <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-400">
                <select
                  value={deck.format}
                  onChange={(e) => void handleMetaUpdate({ format: e.target.value as DeckFormat })}
                  className="rounded border border-slate-700 bg-slate-900 px-2 py-0.5 text-xs font-medium text-amber-300"
                >
                  <option value="standard">Standard</option>
                  <option value="expanded">Expanded</option>
                  <option value="glc">GLC (Singleton)</option>
                  <option value="casual">Casual</option>
                </select>
                <select
                  value={deck.status}
                  onChange={(e) => void handleMetaUpdate({ status: e.target.value as DeckStatus })}
                  className="rounded border border-slate-700 bg-slate-900 px-2 py-0.5 text-xs text-slate-200"
                >
                  <option value="active">Active</option>
                  <option value="draft">Draft</option>
                  <option value="archived">Archived</option>
                </select>
                <span>•</span>
                <span className="font-mono text-slate-200">
                  {deck.analytics.totalPlayableCards}
                  {deck.format !== "casual" ? " / 60" : ""} cards
                </span>
                <span className="text-slate-500">
                  ({deck.analytics.pokemonCount}P / {deck.analytics.trainerCount}T / {deck.analytics.energyCount}E)
                </span>
                <span>•</span>
                <span>
                  Value: <strong className="font-mono text-amber-300">{formatEur(deck.analytics.totalValueEur)}</strong>
                </span>
                {deck.analytics.missingCardCount > 0 && (
                  <span className="text-rose-300">
                    ({deck.analytics.missingCardCount} missing • {formatEur(deck.analytics.missingValueEur)})
                  </span>
                )}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setShowValidation((v) => !v)}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold ${
                deck.validation.valid && warningIssues.length === 0
                  ? "border-emerald-500/40 bg-emerald-500/15 text-emerald-300"
                  : errorIssues.length > 0
                    ? "border-rose-500/40 bg-rose-500/15 text-rose-300"
                    : "border-amber-500/40 bg-amber-500/15 text-amber-300"
              }`}
            >
              {deck.validation.valid ? (
                <CheckCircle2 className="h-3.5 w-3.5" />
              ) : (
                <AlertTriangle className="h-3.5 w-3.5" />
              )}
              {deck.validation.valid
                ? warningIssues.length > 0
                  ? `Legal (${warningIssues.length} warn)`
                  : "Format Legal"
                : `${errorIssues.length} Rule Issue${errorIssues.length !== 1 ? "s" : ""}`}
            </button>
            <button
              type="button"
              onClick={drawNewOpeningHand}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-700"
            >
              <Shuffle className="h-3.5 w-3.5 text-amber-400" />
              Test Hand & Prizes
            </button>
            <button
              type="button"
              onClick={() => setShowImport(true)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-700"
            >
              <Upload className="h-3.5 w-3.5" />
              Import PTCGL
            </button>
            <a
              href={`/api/decks/${deck.id}/export`}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-700"
            >
              <Download className="h-3.5 w-3.5" />
              Export PTCGL
            </a>
            <button
              type="button"
              onClick={() => void handleDeleteDeck()}
              className="rounded-lg border border-slate-700 bg-slate-800 p-1.5 text-slate-400 hover:border-rose-500/40 hover:text-rose-400"
              title="Delete deck"
            >
              <Trash2 className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Validation Expandable Drawer */}
        {showValidation && (
          <div className="mt-4 rounded-xl border border-slate-800 bg-[#0d111a] p-3.5">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
              {deck.format.toUpperCase()} Format Validation
            </h3>
            {deck.validation.issues.length === 0 ? (
              <p className="mt-2 text-xs text-emerald-400">All Pokémon TCG format rules satisfied!</p>
            ) : (
              <ul className="mt-2 space-y-1.5 text-xs">
                {deck.validation.issues.map((issue, idx) => (
                  <li
                    key={idx}
                    className={`flex items-start gap-2 ${
                      issue.severity === "error" ? "text-rose-300" : "text-amber-300"
                    }`}
                  >
                    <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                    <span>{issue.message}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </div>

      {/* Main Split Layout */}
      <div className="grid gap-6 xl:grid-cols-[1fr_380px]">
        {/* Left: Decklist / Analytics / Missing / Notes */}
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-2">
            <div className="flex flex-wrap gap-1.5">
              {(
                [
                  { id: "list", label: `Decklist (${deck.analytics.totalPlayableCards})` },
                  { id: "analytics", label: "Analytics & Ratios" },
                  { id: "missing", label: `Missing / Buy (${deck.analytics.missingCardCount})` },
                  { id: "notes", label: "Strategy Notes" },
                ] as const
              ).map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setActiveTab(t.id)}
                  className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                    activeTab === t.id
                      ? "bg-amber-500 text-slate-950"
                      : "text-slate-400 hover:bg-slate-800 hover:text-white"
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>

            {activeTab === "list" && (
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <select
                  value={boardFilter}
                  onChange={(e) => setBoardFilter(e.target.value as DeckBoard)}
                  className="rounded-lg border border-slate-700 bg-[#121722] px-2.5 py-1 text-slate-200"
                >
                  <option value="mainboard">Main Deck ({deck.analytics.mainboardCount})</option>
                  <option value="sideboard">Tech / Swap-ins ({deck.analytics.sideboardCount})</option>
                  <option value="maybeboard">Maybeboard ({deck.analytics.maybeboardCount})</option>
                </select>

                <select
                  value={groupMode}
                  onChange={(e) => setGroupMode(e.target.value as GroupMode)}
                  className="rounded-lg border border-slate-700 bg-[#121722] px-2.5 py-1 text-slate-200"
                >
                  <option value="category">Group: Pokémon / Trainer / Energy</option>
                  <option value="subtype">Group: Stage & Trainer Type</option>
                  <option value="role">Group: Role / Tag</option>
                  <option value="ownership">Group: Ownership</option>
                </select>
              </div>
            )}
          </div>

          {activeTab === "list" && (
            <div className="space-y-4">
              {groupedEntries.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-slate-800 py-14 text-center text-sm text-slate-500">
                  No cards in this board yet. Add cards from your collection or TCGdex using the panel on the right →
                </div>
              ) : (
                groupedEntries.map(([groupName, entries]) => {
                  const groupQty = entries.reduce((s, e) => s + e.quantity, 0);
                  return (
                    <div
                      key={groupName}
                      className="overflow-hidden rounded-xl border border-slate-800 bg-[#121722]"
                    >
                      <div className="flex items-center justify-between border-b border-slate-800 bg-[#0d111a] px-3.5 py-2 text-xs font-semibold uppercase tracking-wider text-slate-300">
                        <span>{groupName}</span>
                        <span className="font-mono text-amber-400">{groupQty}</span>
                      </div>
                      <div className="divide-y divide-slate-800/60">
                        {entries.map((entry) => (
                          <div
                            key={entry.id}
                            onMouseEnter={() => setHoveredCard(entry.card)}
                            className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-xs hover:bg-slate-800/40"
                          >
                            <div className="flex min-w-0 flex-1 items-center gap-2.5">
                              <div className="inline-flex items-center rounded border border-slate-700 bg-slate-900">
                                <button
                                  type="button"
                                  onClick={() =>
                                    void handleUpdateDeckCard(entry, { quantity: entry.quantity - 1 })
                                  }
                                  className="px-1 py-0.5 text-slate-400 hover:text-white"
                                >
                                  <Minus className="h-3 w-3" />
                                </button>
                                <span className="min-w-[20px] text-center font-mono font-bold text-white">
                                  {entry.quantity}
                                </span>
                                <button
                                  type="button"
                                  onClick={() =>
                                    void handleUpdateDeckCard(entry, { quantity: entry.quantity + 1 })
                                  }
                                  className="px-1 py-0.5 text-slate-400 hover:text-white"
                                >
                                  <Plus className="h-3 w-3" />
                                </button>
                              </div>

                              <button
                                type="button"
                                onClick={() => setDetailCardId(entry.cardId)}
                                className="truncate font-medium text-slate-100 hover:text-amber-300"
                              >
                                {entry.card.name}
                              </button>

                              <span className="hidden font-mono text-[10px] uppercase text-slate-500 sm:inline">
                                {entry.card.setCode} {entry.card.localId}
                              </span>

                              {entry.missingQuantity > 0 ? (
                                <span
                                  title={`You own ${entry.ownedQuantity}, need ${entry.quantity}`}
                                  className="rounded bg-rose-500/20 px-1.5 py-0.5 text-[10px] font-semibold text-rose-300"
                                >
                                  Missing {entry.missingQuantity}
                                </span>
                              ) : entry.isSharedAcrossActiveDecks ? (
                                <span
                                  title={`Used ${entry.activeDeckAllocationTotal}× across active decks, you own ${entry.ownedQuantity}`}
                                  className="rounded bg-amber-500/20 px-1.5 py-0.5 text-[10px] font-semibold text-amber-300"
                                >
                                  Shared
                                </span>
                              ) : (
                                <span className="rounded bg-emerald-500/15 px-1.5 py-0.5 text-[10px] text-emerald-400">
                                  Owned
                                </span>
                              )}
                            </div>

                            <div className="flex items-center gap-2">
                              <PokemonTypePips types={entry.card.types} size="xs" />
                              <select
                                value={entry.category ?? ""}
                                onChange={(e) =>
                                  void handleUpdateDeckCard(entry, {
                                    category: e.target.value || null,
                                  })
                                }
                                title="Deck role / category"
                                className="rounded border border-slate-800 bg-[#0d111a] px-1.5 py-0.5 text-[11px] text-slate-300"
                              >
                                {ROLE_PRESETS.map((r) => (
                                  <option key={r} value={r}>
                                    {r || "Role..."}
                                  </option>
                                ))}
                              </select>
                              <select
                                value={entry.board}
                                onChange={(e) =>
                                  void handleUpdateDeckCard(entry, {
                                    board: e.target.value as DeckBoard,
                                  })
                                }
                                title="Move to board"
                                className="rounded border border-slate-800 bg-[#0d111a] px-1.5 py-0.5 text-[11px] text-slate-400"
                              >
                                <option value="mainboard">Main</option>
                                <option value="sideboard">Tech</option>
                                <option value="maybeboard">Maybe</option>
                              </select>
                              <span className="w-14 text-right font-mono text-amber-300">
                                {formatPrice(entry.unitPrice)}
                              </span>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          )}

          {activeTab === "analytics" && (
            <div className="space-y-4">
              {/* Top Quick Metrics */}
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <div className="rounded-xl border border-slate-800 bg-[#121722] p-3.5 text-center">
                  <div className="text-[11px] text-slate-400">Basic Pokémon</div>
                  <div className="mt-1 font-mono text-xl font-bold text-white">
                    {deck.analytics.basicPokemonCount}
                  </div>
                </div>
                <div className="rounded-xl border border-slate-800 bg-[#121722] p-3.5 text-center">
                  <div className="text-[11px] text-slate-400">Opening Basic Odds</div>
                  <div className="mt-1 font-mono text-xl font-bold text-emerald-400">
                    {deck.analytics.openingHandBasicOdds}%
                  </div>
                </div>
                <div className="rounded-xl border border-slate-800 bg-[#121722] p-3.5 text-center">
                  <div className="text-[11px] text-slate-400">Avg Pokémon HP</div>
                  <div className="mt-1 font-mono text-xl font-bold text-rose-300">
                    {deck.analytics.averageHp}
                  </div>
                </div>
                <div className="rounded-xl border border-slate-800 bg-[#121722] p-3.5 text-center">
                  <div className="text-[11px] text-slate-400">Avg Retreat Cost</div>
                  <div className="mt-1 font-mono text-xl font-bold text-amber-300">
                    {deck.analytics.averageRetreatCost}
                  </div>
                </div>
              </div>

              <div className="grid gap-4 md:grid-cols-2">
                {/* Attack Energy Cost Curve */}
                <div className="rounded-2xl border border-slate-800 bg-[#121722] p-5">
                  <div className="flex items-center justify-between">
                    <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-300">
                      Attack Energy Curve (Min Attack Cost)
                    </h3>
                  </div>
                  <div className="mt-5 flex h-40 items-end gap-3">
                    {deck.analytics.attackCostCurve.map((b) => {
                      const pct = (b.count / maxAttackCurve) * 100;
                      return (
                        <div key={b.bucket} className="flex flex-1 flex-col items-center gap-1">
                          <span className="font-mono text-[11px] text-slate-300">{b.count}</span>
                          <div className="flex h-28 w-full items-end rounded-t-md bg-slate-900/70 p-0.5">
                            <div
                              className="w-full rounded-t bg-amber-500 transition-all"
                              style={{ height: `${b.count > 0 ? Math.max(10, pct) : 0}%` }}
                            />
                          </div>
                          <span className="font-mono text-xs text-slate-400">{b.bucket}E</span>
                        </div>
                      );
                    })}
                  </div>

                  {/* Evolution Stages & Trainer Subtypes */}
                  <div className="mt-5 grid grid-cols-2 gap-3 border-t border-slate-800 pt-4 text-xs">
                    <div>
                      <h4 className="mb-1.5 font-semibold uppercase tracking-wider text-slate-400">
                        Pokémon Stages
                      </h4>
                      <div className="space-y-1">
                        {deck.analytics.stageBreakdown.map((s) => (
                          <div key={s.stage} className="flex justify-between rounded bg-[#0d111a] px-2 py-1">
                            <span className="text-slate-300">{s.stage}</span>
                            <span className="font-mono font-bold text-white">{s.count}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                    <div>
                      <h4 className="mb-1.5 font-semibold uppercase tracking-wider text-slate-400">
                        Trainer Split
                      </h4>
                      <div className="space-y-1">
                        {deck.analytics.trainerTypeBreakdown.map((t) => (
                          <div key={t.trainerType} className="flex justify-between rounded bg-[#0d111a] px-2 py-1">
                            <span className="text-slate-300">{t.trainerType}</span>
                            <span className="font-mono font-bold text-white">{t.count}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                </div>

                {/* Energy Demand vs Supply */}
                <div className="rounded-2xl border border-slate-800 bg-[#121722] p-5">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-300">
                    Attack Energy Demand vs. Energy Cards
                  </h3>
                  <div className="mt-4 space-y-2.5">
                    {POKEMON_TYPES.map((t) => {
                      const demand = deck.analytics.energyDemand[t] ?? 0;
                      const supply = deck.analytics.energySupply[t] ?? 0;
                      if (demand === 0 && supply === 0) return null;
                      return (
                        <div key={t} className="flex items-center justify-between text-xs">
                          <div className="flex items-center gap-2">
                            <TypePip type={t} size="sm" />
                            <span className="text-slate-300">
                              {t} ({demand} attack symbol{demand !== 1 ? "s" : ""})
                            </span>
                          </div>
                          <span className="font-mono text-emerald-300">
                            {supply} energy card{supply !== 1 ? "s" : ""}
                          </span>
                        </div>
                      );
                    })}
                  </div>

                  <div className="mt-5 border-t border-slate-800 pt-4">
                    <h4 className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-400">
                      Deck Composition
                    </h4>
                    <div className="grid grid-cols-3 gap-2 text-center text-xs">
                      <div className="rounded-lg bg-[#0d111a] p-2.5">
                        <div className="text-slate-400">Pokémon</div>
                        <div className="mt-0.5 font-mono text-base font-bold text-white">
                          {deck.analytics.pokemonCount}
                        </div>
                      </div>
                      <div className="rounded-lg bg-[#0d111a] p-2.5">
                        <div className="text-slate-400">Trainers</div>
                        <div className="mt-0.5 font-mono text-base font-bold text-sky-300">
                          {deck.analytics.trainerCount}
                        </div>
                      </div>
                      <div className="rounded-lg bg-[#0d111a] p-2.5">
                        <div className="text-slate-400">Energy</div>
                        <div className="mt-0.5 font-mono text-base font-bold text-amber-300">
                          {deck.analytics.energyCount}
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {activeTab === "missing" && (
            <div className="rounded-2xl border border-slate-800 bg-[#121722] p-5">
              <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-semibold text-white">
                    Missing Cards Shopping List ({deck.analytics.missingCardCount} cards)
                  </h3>
                  <p className="text-xs text-slate-400">
                    Estimated EUR cost to complete:{" "}
                    <strong className="font-mono text-amber-300">
                      {formatEur(deck.analytics.missingValueEur)}
                    </strong>
                  </p>
                </div>
                {missingEntries.length > 0 && (
                  <button
                    type="button"
                    onClick={copyWantsList}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-700"
                  >
                    {copiedWants ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
                    {copiedWants ? "Copied!" : "Copy Cardmarket Wants List"}
                  </button>
                )}
              </div>

              {missingEntries.length === 0 ? (
                <p className="py-8 text-center text-sm text-emerald-400">
                  You already own every card needed for this deck!
                </p>
              ) : (
                <div className="divide-y divide-slate-800">
                  {missingEntries.map((entry) => (
                    <div key={entry.id} className="flex items-center justify-between py-2.5 text-sm">
                      <div>
                        <span className="font-mono font-bold text-rose-300">
                          {entry.missingQuantity}×
                        </span>{" "}
                        <button
                          type="button"
                          onClick={() => setDetailCardId(entry.cardId)}
                          className="font-medium text-white hover:text-amber-300"
                        >
                          {entry.card.name}
                        </button>
                        <span className="ml-2 text-xs text-slate-500">
                          (Own {entry.ownedQuantity} / Need {entry.quantity})
                        </span>
                      </div>
                      <span className="font-mono text-xs text-amber-300">
                        {entry.unitPrice.eur !== null
                          ? formatEur(entry.unitPrice.eur * entry.missingQuantity)
                          : "N/A"}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {activeTab === "notes" && (
            <div className="space-y-3 rounded-2xl border border-slate-800 bg-[#121722] p-5">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-semibold text-white">Deck Strategy & AI Agent Notes</h3>
                  <p className="text-xs text-slate-400">
                    Shared directly with your AI agents via MCP (<code className="text-amber-300">get_deck</code> /{" "}
                    <code className="text-amber-300">update_deck_metadata</code>).
                  </p>
                </div>
                <button
                  type="button"
                  disabled={savingNotes}
                  onClick={async () => {
                    setSavingNotes(true);
                    try {
                      await handleMetaUpdate({ description: notesDraft });
                    } finally {
                      setSavingNotes(false);
                    }
                  }}
                  className="rounded-lg bg-amber-500 px-4 py-1.5 text-xs font-semibold text-slate-950 hover:bg-amber-400 disabled:opacity-50"
                >
                  {savingNotes ? "Saving..." : "Save Notes"}
                </button>
              </div>
              <textarea
                rows={12}
                value={notesDraft}
                onChange={(e) => setNotesDraft(e.target.value)}
                placeholder="Write your prize map, turn-1 setup goals, matchup notes, or upgrade ideas here..."
                className="w-full rounded-xl border border-slate-700 bg-[#0d111a] p-3.5 text-sm text-slate-100 focus:border-amber-500 focus:outline-none"
              />
            </div>
          )}
        </div>

        {/* Right Column: Card Preview + Add Cards Panel */}
        <div className="space-y-4">
          {hoveredCard && (
            <div className="hidden rounded-2xl border border-slate-800 bg-[#121722] p-3 xl:block">
              <div className="mx-auto max-w-[230px]">
                <CardImage card={hoveredCard} size="high" />
              </div>
            </div>
          )}

          {/* Add Cards Drawer */}
          <div className="space-y-3 rounded-2xl border border-slate-800 bg-[#121722] p-4">
            <div className="flex items-center justify-between">
              <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-300">
                Add Cards to Deck
              </h2>
              <select
                value={addBoard}
                onChange={(e) => setAddBoard(e.target.value as DeckBoard)}
                className="rounded border border-slate-700 bg-[#0d111a] px-2 py-0.5 text-xs text-amber-300"
              >
                <option value="mainboard">→ Main Deck</option>
                <option value="sideboard">→ Tech / Swap</option>
                <option value="maybeboard">→ Maybeboard</option>
              </select>
            </div>

            <div className="grid grid-cols-2 gap-1 rounded-lg bg-[#0d111a] p-1 text-xs">
              <button
                type="button"
                onClick={() => setAddSource("collection")}
                className={`rounded-md py-1.5 font-semibold ${
                  addSource === "collection" ? "bg-amber-500 text-slate-950" : "text-slate-400"
                }`}
              >
                My Collection
              </button>
              <button
                type="button"
                onClick={() => setAddSource("tcgdex")}
                className={`rounded-md py-1.5 font-semibold ${
                  addSource === "tcgdex" ? "bg-amber-500 text-slate-950" : "text-slate-400"
                }`}
              >
                All TCGdex
              </button>
            </div>

            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-500" />
              <input
                type="text"
                value={addQuery}
                onChange={(e) => setAddQuery(e.target.value)}
                placeholder={
                  addSource === "collection"
                    ? "Filter owned cards..."
                    : "Search any Pokémon card on TCGdex..."
                }
                className="w-full rounded-lg border border-slate-700 bg-[#0d111a] py-2 pl-8 pr-3 text-xs text-white placeholder-slate-500 focus:border-amber-500 focus:outline-none"
              />
            </div>

            {deck.format !== "casual" && (
              <label className="flex cursor-pointer items-center gap-2 text-[11px] text-slate-400">
                <input
                  type="checkbox"
                  checked={respectDeckRules}
                  onChange={(e) => setRespectDeckRules(e.target.checked)}
                  className="accent-amber-500"
                />
                Auto-filter by {deck.format.toUpperCase()} legality
              </label>
            )}

            <div className="max-h-[460px] divide-y divide-slate-800/70 overflow-y-auto pr-1">
              {searchingAdd ? (
                <div className="py-8 text-center text-xs text-slate-500">Searching...</div>
              ) : addSource === "collection" ? (
                collectionMatches.length === 0 ? (
                  <div className="py-8 text-center text-xs text-slate-500">
                    No matching owned cards. Switch to &ldquo;All TCGdex&rdquo; to brew with cards you don&apos;t own yet.
                  </div>
                ) : (
                  collectionMatches.map((entry) => (
                    <div
                      key={entry.id}
                      onMouseEnter={() => setHoveredCard(entry.card)}
                      className="flex items-center justify-between gap-2 py-2 text-xs"
                    >
                      <div className="min-w-0">
                        <div className="truncate font-medium text-slate-100">{entry.card.name}</div>
                        <div className="flex items-center gap-1.5 text-[11px] text-slate-500">
                          <PokemonTypePips types={entry.card.types} size="xs" />
                          <span>Own ×{entry.quantity}</span>
                          <span className="font-mono text-amber-300">{formatPrice(entry.unitPrice)}</span>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => void handleAddCardToDeck(entry.card)}
                        className="shrink-0 rounded-lg bg-slate-800 p-1.5 text-amber-300 hover:bg-amber-500 hover:text-slate-950"
                        title={`Add to ${addBoard}`}
                      >
                        <Plus className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))
                )
              ) : tcgdexMatches.length === 0 ? (
                <div className="py-8 text-center text-xs text-slate-500">
                  Type a card name or Set + Number (e.g. &ldquo;OBF 125&rdquo;) to browse all TCGdex cards.
                </div>
              ) : (
                tcgdexMatches.map((card) => (
                  <div
                    key={card.id}
                    onMouseEnter={() => setHoveredCard(card)}
                    className="flex items-center justify-between gap-2 py-2 text-xs"
                  >
                    <div className="min-w-0">
                      <div className="truncate font-medium text-slate-100">
                        {card.name}{" "}
                        {card.ownedQuantity > 0 && (
                          <span className="text-[10px] text-emerald-400">(Own {card.ownedQuantity})</span>
                        )}
                      </div>
                      <div className="flex items-center gap-1.5 text-[11px] text-slate-500">
                        <PokemonTypePips types={card.types} size="xs" />
                        <span className="uppercase">
                          {card.setCode} #{card.localId}
                        </span>
                        <span className="font-mono text-amber-300">
                          {card.prices.eur !== null ? `€${card.prices.eur.toFixed(2)}` : "N/A"}
                        </span>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => void handleAddCardToDeck(card)}
                      className="shrink-0 rounded-lg bg-slate-800 p-1.5 text-amber-300 hover:bg-amber-500 hover:text-slate-950"
                      title={`Add to ${addBoard}`}
                    >
                      <Plus className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Import PTCGL Decklist Modal */}
      {showImport && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
          onClick={() => setShowImport(false)}
        >
          <div
            className="w-full max-w-lg rounded-2xl border border-slate-700 bg-[#121722] p-6"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-base font-bold text-white">Import PTCGL Decklist into {deck.name}</h3>
              <button type="button" onClick={() => setShowImport(false)}>
                <X className="h-5 w-5 text-slate-400" />
              </button>
            </div>
            <textarea
              rows={10}
              value={importText}
              onChange={(e) => setImportText(e.target.value)}
              placeholder={`Pokémon: 16\n4 Charmander MEW 4\n2 Charmeleon PAF 8\n3 Charizard ex OBF 125\n\nTrainer: 34\n4 Ultra Ball SVI 196\n1 Prime Catcher TEF 157\n\nEnergy: 10\n6 Basic {R} Energy SVE 2`}
              className="w-full rounded-xl border border-slate-700 bg-[#0d111a] p-3 font-mono text-xs text-white"
            />
            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowImport(false)}
                className="rounded-lg border border-slate-700 px-3 py-1.5 text-xs text-slate-300"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={importing || !importText.trim()}
                onClick={() => void handleImportSubmit()}
                className="rounded-lg bg-amber-500 px-4 py-1.5 text-xs font-semibold text-slate-950 disabled:opacity-50"
              >
                {importing ? "Importing..." : "Import Cards"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Sample Opening Hand & 6 Prize Cards Modal */}
      {showHand && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
          onClick={() => setShowHand(false)}
        >
          <div
            className="max-h-[90vh] w-full max-w-5xl overflow-y-auto rounded-2xl border border-slate-700 bg-[#121722] p-6"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-3">
                <h3 className="text-base font-bold text-white">
                  Opening Hand ({handCards.length} cards)
                </h3>
                {isMulligan ? (
                  <span className="inline-flex items-center gap-1 rounded-full bg-rose-500/20 px-2.5 py-0.5 text-xs font-semibold text-rose-300 ring-1 ring-rose-500/40">
                    <AlertTriangle className="h-3.5 w-3.5" /> Mulligan! No Basic Pokémon
                  </span>
                ) : openingSeven.length > 0 ? (
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/20 px-2.5 py-0.5 text-xs font-semibold text-emerald-300 ring-1 ring-emerald-500/40">
                    <CheckCircle2 className="h-3.5 w-3.5" /> Playable Hand (Has Basic)
                  </span>
                ) : null}
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={drawNewOpeningHand}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-amber-500 px-3 py-1.5 text-xs font-semibold text-slate-950 hover:bg-amber-400"
                >
                  <Shuffle className="h-3.5 w-3.5" /> New Hand / Mulligan
                </button>
                <button
                  type="button"
                  disabled={13 + Math.max(0, handCount - 7) >= shuffledDeck.length}
                  onClick={() => setHandCount((c) => c + 1)}
                  className="rounded-lg border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs text-slate-200 disabled:opacity-40"
                >
                  + Draw Turn Card
                </button>
                <button type="button" onClick={() => setShowHand(false)} className="p-1 text-slate-400">
                  <X className="h-5 w-5" />
                </button>
              </div>
            </div>

            {shuffledDeck.length === 0 ? (
              <p className="py-10 text-center text-sm text-slate-500">Add cards to your main deck first.</p>
            ) : (
              <div className="space-y-6">
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 md:grid-cols-7">
                  {handCards.map((card, i) => (
                    <div key={`${card.id}-${i}`}>
                      <CardImage
                        card={card}
                        size="low"
                        className={isBasicPokemon(card) ? "ring-2 ring-emerald-400/70" : ""}
                      />
                      <div className="mt-1 truncate text-center text-[11px] text-slate-300">{card.name}</div>
                    </div>
                  ))}
                </div>

                {/* 6 Prize Cards Check */}
                {prizeCards.length > 0 && (
                  <div className="border-t border-slate-800 pt-4">
                    <div className="mb-3 flex items-center justify-between">
                      <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                        6 Prize Cards ({revealPrizes ? "Revealed" : "Face Down"})
                      </h4>
                      <button
                        type="button"
                        onClick={() => setRevealPrizes((r) => !r)}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800 px-2.5 py-1 text-xs text-slate-200 hover:bg-slate-700"
                      >
                        <Eye className="h-3.5 w-3.5" />
                        {revealPrizes ? "Hide Prizes" : "Peek Prizes"}
                      </button>
                    </div>
                    <div className="grid grid-cols-3 gap-3 sm:grid-cols-6">
                      {prizeCards.map((card, i) => (
                        <div key={`prize-${card.id}-${i}`}>
                          {revealPrizes ? (
                            <>
                              <CardImage card={card} size="low" />
                              <div className="mt-1 truncate text-center text-[11px] text-slate-400">
                                {card.name}
                              </div>
                            </>
                          ) : (
                            <div className="flex aspect-[245/342] items-center justify-center rounded-[4.5%/3.2%] border border-slate-700 bg-gradient-to-br from-indigo-950 via-slate-900 to-slate-950 text-xs font-bold text-slate-500">
                              Prize #{i + 1}
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      <CardDetailModal
        cardId={detailCardId}
        onClose={() => setDetailCardId(null)}
        onChanged={() => void loadDeck()}
      />
    </div>
  );
}
