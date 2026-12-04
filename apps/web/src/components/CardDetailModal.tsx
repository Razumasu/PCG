import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ExternalLink, Minus, Plus, Trash2, X, Layers, MapPin } from "lucide-react";
import {
  FINISH_LABELS,
  formatPrice,
  type Card,
  type CollectionEntry,
  type Condition,
  type Finish,
} from "@pcg/shared";
import { api } from "../api";
import { CardImage } from "./CardImage";
import { CardRulesPanel, PokemonTypePips } from "./TypeSymbols";

interface CardDetailModalProps {
  cardId: string | null;
  onClose: () => void;
  onChanged?: () => void;
}

const TRACKED_FORMATS = [
  { key: "standard", label: "Standard" },
  { key: "expanded", label: "Expanded" },
  { key: "glc", label: "GLC" },
];

export function CardDetailModal({ cardId, onClose, onChanged }: CardDetailModalProps) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [data, setData] = useState<{
    card: Card;
    ownedCopies: CollectionEntry[];
    totalOwnedByName: number;
    inDecks: Array<{
      deckId: string;
      deckName: string;
      format: string;
      status: string;
      quantity: number;
      board: string;
    }>;
  } | null>(null);

  const load = async (id: string) => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.getCardDetail(id);
      setData(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load card");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (cardId) {
      void load(cardId);
    } else {
      setData(null);
    }
  }, [cardId]);

  if (!cardId) return null;

  const handleQtyChange = async (item: CollectionEntry, delta: number) => {
    const nextQty = item.quantity + delta;
    await api.updateCollectionItem(item.id, { quantity: Math.max(0, nextQty) });
    await load(cardId);
    onChanged?.();
  };

  const handleFieldUpdate = async (
    item: CollectionEntry,
    patch: { location?: string; condition?: Condition; finish?: Finish; notes?: string }
  ) => {
    await api.updateCollectionItem(item.id, patch);
    await load(cardId);
    onChanged?.();
  };

  const handleDelete = async (itemId: string) => {
    await api.deleteCollectionItem(itemId);
    await load(cardId);
    onChanged?.();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="relative max-h-[90vh] w-full max-w-4xl overflow-y-auto rounded-2xl border border-slate-700/80 bg-[#121722] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={onClose}
          className="absolute right-4 top-4 z-10 rounded-lg bg-slate-800/80 p-1.5 text-slate-300 hover:bg-slate-700 hover:text-white"
        >
          <X className="h-5 w-5" />
        </button>

        {loading && !data && (
          <div className="flex h-64 items-center justify-center text-slate-400">Loading card details...</div>
        )}

        {error && <div className="p-6 text-rose-400">Error: {error}</div>}

        {data && (
          <div className="grid gap-6 p-6 md:grid-cols-[270px_1fr]">
            {/* Left Column: High-res Card Scan & Prices */}
            <div className="space-y-3">
              <CardImage card={data.card} size="high" />
              <div className="rounded-xl border border-slate-800 bg-[#0d111a] p-3 text-xs space-y-1">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                  Cardmarket (EUR)
                </div>
                <div className="flex items-center justify-between text-slate-400">
                  <span>Trend / Avg</span>
                  <span className="font-mono font-semibold text-amber-300">
                    {data.card.prices.eur !== null ? `€${data.card.prices.eur.toFixed(2)}` : "N/A"}
                  </span>
                </div>
                {data.card.prices.eurHolo !== null && (
                  <div className="flex items-center justify-between text-slate-400">
                    <span>Holo / Reverse</span>
                    <span className="font-mono font-semibold text-amber-300">
                      €{data.card.prices.eurHolo.toFixed(2)}
                    </span>
                  </div>
                )}
                {data.card.prices.eurLow !== null && (
                  <div className="flex items-center justify-between text-slate-500">
                    <span>Low</span>
                    <span className="font-mono">€{data.card.prices.eurLow.toFixed(2)}</span>
                  </div>
                )}

                {(data.card.prices.usd !== null ||
                  data.card.prices.usdHolo !== null ||
                  data.card.prices.usdReverse !== null) && (
                  <div className="mt-2 border-t border-slate-800 pt-2 space-y-1">
                    <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                      TCGplayer (USD)
                    </div>
                    {data.card.prices.usd !== null && (
                      <div className="flex items-center justify-between text-slate-400">
                        <span>Normal</span>
                        <span className="font-mono">${data.card.prices.usd.toFixed(2)}</span>
                      </div>
                    )}
                    {data.card.prices.usdHolo !== null && (
                      <div className="flex items-center justify-between text-slate-400">
                        <span>Holofoil</span>
                        <span className="font-mono">${data.card.prices.usdHolo.toFixed(2)}</span>
                      </div>
                    )}
                    {data.card.prices.usdReverse !== null && (
                      <div className="flex items-center justify-between text-slate-400">
                        <span>Reverse Holo</span>
                        <span className="font-mono">${data.card.prices.usdReverse.toFixed(2)}</span>
                      </div>
                    )}
                  </div>
                )}
              </div>

              {data.card.tcgdexUri && (
                <a
                  href={data.card.tcgdexUri}
                  target="_blank"
                  rel="noreferrer"
                  className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800/60 px-3 py-2 text-xs font-medium text-slate-200 hover:bg-slate-800"
                >
                  Open on TCGdex <ExternalLink className="h-3.5 w-3.5" />
                </a>
              )}
            </div>

            {/* Right Column: Stats, Rules, Legalities, Owned Copies, Deck Usage */}
            <div className="space-y-5 pr-4">
              <div>
                <div className="flex flex-wrap items-center gap-2.5">
                  <h2 className="text-2xl font-bold text-white">{data.card.name}</h2>
                  <PokemonTypePips types={data.card.types} size="md" />
                  {data.card.hp !== null && (
                    <span className="rounded-md bg-rose-500/15 px-2 py-0.5 font-mono text-sm font-bold text-rose-300">
                      {data.card.hp} HP
                    </span>
                  )}
                </div>
                <div className="mt-1 flex flex-wrap items-center gap-2 text-sm text-slate-400">
                  <span>
                    {data.card.category}
                    {data.card.stage ? ` • ${data.card.stage}` : ""}
                    {data.card.trainerType ? ` • ${data.card.trainerType}` : ""}
                    {data.card.energyType ? ` • ${data.card.energyType}` : ""}
                  </span>
                  <span>•</span>
                  <span className="font-mono uppercase text-amber-300">
                    {data.card.setCode} #{data.card.localId}
                  </span>
                  <span>({data.card.setName})</span>
                </div>
                <div className="mt-2 flex flex-wrap items-center gap-3 text-xs text-slate-400">
                  <span>Rarity: <strong className="text-slate-200">{data.card.rarity}</strong></span>
                  {data.card.regulationMark && (
                    <span>
                      Reg Mark:{" "}
                      <span className="rounded border border-slate-600 px-1 font-mono font-bold text-slate-200">
                        {data.card.regulationMark}
                      </span>
                    </span>
                  )}
                  {data.card.evolveFrom && (
                    <span>Evolves from: <strong className="text-slate-200">{data.card.evolveFrom}</strong></span>
                  )}
                  {data.card.illustrator && <span>Illus. {data.card.illustrator}</span>}
                </div>
              </div>

              {/* Abilities / Attacks / Effect */}
              <div className="rounded-xl border border-slate-800 bg-[#0d111a] p-4">
                <CardRulesPanel card={data.card} />
              </div>

              {/* Format Legalities */}
              <div>
                <h3 className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-400">
                  Format Legalities
                </h3>
                <div className="grid grid-cols-3 gap-2">
                  {TRACKED_FORMATS.map(({ key, label }) => {
                    const status = data.card.legalities?.[key] ?? "not_legal";
                    const isLegal = status === "legal";
                    return (
                      <div
                        key={key}
                        className={`rounded-lg border px-2 py-1.5 text-center text-xs ${
                          isLegal
                            ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-300"
                            : "border-slate-800 bg-slate-900/50 text-slate-500"
                        }`}
                      >
                        <div className="font-semibold">{label}</div>
                        <div className="text-[10px] opacity-80">{isLegal ? "legal" : "not legal"}</div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Owned Copies */}
              <div>
                <div className="mb-2 flex items-center justify-between">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                    Owned Copies ({data.totalOwnedByName} total across printings)
                  </h3>
                </div>
                {data.ownedCopies.length === 0 ? (
                  <p className="rounded-lg border border-dashed border-slate-800 p-3 text-sm text-slate-500">
                    You do not currently own any copies of this card.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {data.ownedCopies.map((copy) => (
                      <div
                        key={copy.id}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-800 bg-[#0d111a] p-3 text-sm"
                      >
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="rounded bg-slate-800 px-1.5 py-0.5 font-mono text-xs uppercase text-slate-200">
                            {copy.card.setCode} #{copy.card.localId}
                          </span>
                          <select
                            value={copy.finish}
                            onChange={(e) => void handleFieldUpdate(copy, { finish: e.target.value as Finish })}
                            className="rounded border border-slate-700 bg-slate-900 px-1.5 py-0.5 text-xs text-slate-200"
                          >
                            {(Object.keys(FINISH_LABELS) as Finish[]).map((f) => (
                              <option key={f} value={f}>
                                {FINISH_LABELS[f]}
                              </option>
                            ))}
                          </select>
                          <select
                            value={copy.condition}
                            onChange={(e) => void handleFieldUpdate(copy, { condition: e.target.value as Condition })}
                            className="rounded border border-slate-700 bg-slate-900 px-1.5 py-0.5 text-xs text-slate-200"
                          >
                            <option value="NM">NM</option>
                            <option value="LP">LP</option>
                            <option value="MP">MP</option>
                            <option value="HP">HP</option>
                            <option value="DMG">DMG</option>
                          </select>
                          <span className="inline-flex items-center gap-1 text-xs text-slate-400">
                            <MapPin className="h-3 w-3" />
                            <input
                              type="text"
                              defaultValue={copy.location}
                              onBlur={(e) => {
                                if (e.target.value.trim() !== copy.location) {
                                  void handleFieldUpdate(copy, { location: e.target.value.trim() });
                                }
                              }}
                              className="w-28 rounded border border-transparent bg-transparent px-1 py-0.5 text-xs text-slate-200 hover:border-slate-700 focus:border-amber-500 focus:bg-slate-900 focus:outline-none"
                            />
                          </span>
                        </div>

                        <div className="flex items-center gap-2">
                          <span className="font-mono text-xs text-amber-300">
                            {formatPrice(copy.unitPrice)}
                          </span>
                          <div className="inline-flex items-center rounded-lg border border-slate-700 bg-slate-900">
                            <button
                              type="button"
                              onClick={() => void handleQtyChange(copy, -1)}
                              className="p-1 text-slate-300 hover:bg-slate-800 hover:text-white"
                            >
                              <Minus className="h-3.5 w-3.5" />
                            </button>
                            <span className="min-w-[24px] text-center font-mono text-xs font-bold text-white">
                              {copy.quantity}
                            </span>
                            <button
                              type="button"
                              onClick={() => void handleQtyChange(copy, 1)}
                              className="p-1 text-slate-300 hover:bg-slate-800 hover:text-white"
                            >
                              <Plus className="h-3.5 w-3.5" />
                            </button>
                          </div>
                          <button
                            type="button"
                            onClick={() => void handleDelete(copy.id)}
                            className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-500/15 hover:text-rose-400"
                            title="Remove from collection"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Deck Usage */}
              <div>
                <h3 className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-400">
                  Used in Decks ({data.inDecks.length})
                </h3>
                {data.inDecks.length === 0 ? (
                  <p className="text-xs text-slate-500">Not currently included in any deck.</p>
                ) : (
                  <div className="flex flex-wrap gap-2">
                    {data.inDecks.map((d, i) => (
                      <Link
                        key={`${d.deckId}-${d.board}-${i}`}
                        to={`/decks/${d.deckId}`}
                        onClick={onClose}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800/70 px-2.5 py-1.5 text-xs text-slate-200 hover:border-amber-500/50 hover:text-amber-300"
                      >
                        <Layers className="h-3.5 w-3.5 text-amber-400" />
                        <span className="font-medium">{d.deckName}</span>
                        <span className="text-slate-400">
                          ({d.board} ×{d.quantity})
                        </span>
                      </Link>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
