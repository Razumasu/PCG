import { and, desc, eq, inArray } from "drizzle-orm";
import {
  calculateOpeningHandBasicOdds,
  getDefaultFinishForCard,
  getEffectivePrice,
  getEnergyProvidedTypes,
  isBasicPokemon,
  normalizePokemonType,
  parseImportInput,
  POKEMON_TYPES,
  validateDeck,
  type Card,
  type DeckAnalytics,
  type DeckBoard,
  type DeckCardEntry,
  type DeckDetail,
  type DeckFormat,
  type DeckStatus,
  type DeckSummary,
  type DeckValidationResult,
  type PokemonType,
} from "@pcg/shared";
import { db, pool } from "../db/index.js";
import { cards, deckCards, decks } from "../db/schema.js";
import { dbRowToCard, resolveCard } from "./cardService.js";

async function getOwnershipMaps(cardKeys: string[], cardIds: string[]) {
  const ownedByKey = new Map<string, number>();
  const ownedByCard = new Map<string, number>();
  const activeAllocatedByKey = new Map<string, number>();

  if (cardKeys.length > 0) {
    const [keyRes, allocRes] = await Promise.all([
      pool.query<{ card_key: string; qty: string }>(
        `SELECT c.card_key, SUM(ci.quantity)::text AS qty
         FROM collection_items ci
         INNER JOIN cards c ON c.id = ci.card_id
         WHERE c.card_key = ANY($1::text[])
         GROUP BY c.card_key`,
        [cardKeys]
      ),
      pool.query<{ card_key: string; qty: string }>(
        `SELECT c.card_key, SUM(dc.quantity)::text AS qty
         FROM deck_cards dc
         INNER JOIN decks d ON d.id = dc.deck_id
         INNER JOIN cards c ON c.id = dc.card_id
         WHERE d.status = 'active'
           AND dc.board IN ('mainboard', 'sideboard')
           AND c.card_key = ANY($1::text[])
         GROUP BY c.card_key`,
        [cardKeys]
      ),
    ]);

    for (const r of keyRes.rows) {
      ownedByKey.set(r.card_key, Number.parseInt(r.qty, 10));
    }
    for (const r of allocRes.rows) {
      activeAllocatedByKey.set(r.card_key, Number.parseInt(r.qty, 10));
    }
  }

  if (cardIds.length > 0) {
    const cardRes = await pool.query<{ card_id: string; qty: string }>(
      `SELECT card_id, SUM(quantity)::text AS qty
       FROM collection_items
       WHERE card_id = ANY($1::text[])
       GROUP BY card_id`,
      [cardIds]
    );
    for (const r of cardRes.rows) {
      ownedByCard.set(r.card_id, Number.parseInt(r.qty, 10));
    }
  }

  return { ownedByKey, ownedByCard, activeAllocatedByKey };
}

function emptyTypeCounter(): Record<PokemonType, number> {
  return Object.fromEntries(POKEMON_TYPES.map((t) => [t, 0])) as Record<PokemonType, number>;
}

function buildDeckAnalytics(entries: DeckCardEntry[]): DeckAnalytics {
  const mainboard = entries.filter((e) => e.board === "mainboard");
  const sideboard = entries.filter((e) => e.board === "sideboard");
  const maybeboard = entries.filter((e) => e.board === "maybeboard");

  const mainboardCount = mainboard.reduce((s, e) => s + e.quantity, 0);
  const sideboardCount = sideboard.reduce((s, e) => s + e.quantity, 0);
  const maybeboardCount = maybeboard.reduce((s, e) => s + e.quantity, 0);

  let pokemonCount = 0;
  let trainerCount = 0;
  let energyCount = 0;
  let basicPokemonCount = 0;
  let hpSum = 0;
  let hpCards = 0;
  let retreatSum = 0;
  let retreatCards = 0;

  const buckets = ["0", "1", "2", "3", "4+"];
  const attackCurveMap = new Map(buckets.map((b) => [b, 0]));
  const energyDemand = emptyTypeCounter();
  const energySupply = emptyTypeCounter();
  const stageCounts = new Map<string, number>();
  const trainerTypeCounts = new Map<string, number>();
  const typeCounts = new Map<string, number>();
  const categoryCounts = new Map<string, number>();

  for (const entry of mainboard) {
    const c = entry.card;
    const role = entry.category?.trim() || c.category;
    categoryCounts.set(role, (categoryCounts.get(role) ?? 0) + entry.quantity);

    if (c.category === "Pokemon") {
      pokemonCount += entry.quantity;
      if (isBasicPokemon(c)) {
        basicPokemonCount += entry.quantity;
      }
      const stageLabel = c.stage || "Basic";
      stageCounts.set(stageLabel, (stageCounts.get(stageLabel) ?? 0) + entry.quantity);

      if (c.hp !== null) {
        hpSum += c.hp * entry.quantity;
        hpCards += entry.quantity;
      }
      if (c.retreat !== null) {
        retreatSum += c.retreat * entry.quantity;
        retreatCards += entry.quantity;
      }

      for (const t of c.types) {
        typeCounts.set(t, (typeCounts.get(t) ?? 0) + entry.quantity);
      }

      // Compute primary attack cost curve & energy demand
      if (c.attacks.length > 0) {
        const minCost = Math.min(...c.attacks.map((a) => a.cost.length));
        const bucket = minCost >= 4 ? "4+" : String(Math.max(0, minCost));
        attackCurveMap.set(bucket, (attackCurveMap.get(bucket) ?? 0) + entry.quantity);

        // Sum energy demand from the Pokémon's heaviest attack
        const maxAtk = c.attacks.reduce((best, cur) => (cur.cost.length > best.cost.length ? cur : best), c.attacks[0]);
        for (const costItem of maxAtk.cost) {
          const norm = normalizePokemonType(costItem);
          if (norm) {
            energyDemand[norm] += entry.quantity;
          }
        }
      }
    } else if (c.category === "Trainer") {
      trainerCount += entry.quantity;
      const tType = c.trainerType || "Other";
      trainerTypeCounts.set(tType, (trainerTypeCounts.get(tType) ?? 0) + entry.quantity);
    } else if (c.category === "Energy") {
      energyCount += entry.quantity;
      const provided = getEnergyProvidedTypes(c);
      for (const t of provided) {
        energySupply[t] += entry.quantity;
      }
    }
  }

  let totalValueEur = 0;
  let ownedValueEur = 0;
  let missingValueEur = 0;
  let ownedCardCount = 0;
  let missingCardCount = 0;
  let sharedCardCount = 0;

  // Track cardKey quantities across mainboard+sideboard so duplicate printings don't double-count ownership
  const usedOwnedByKey = new Map<string, number>();

  for (const entry of [...mainboard, ...sideboard]) {
    const alreadyAllocated = usedOwnedByKey.get(entry.card.cardKey) ?? 0;
    const remainingOwned = Math.max(0, entry.ownedQuantity - alreadyAllocated);
    const coveredByOwned = Math.min(entry.quantity, remainingOwned);
    const missing = entry.quantity - coveredByOwned;
    usedOwnedByKey.set(entry.card.cardKey, alreadyAllocated + coveredByOwned);

    ownedCardCount += coveredByOwned;
    missingCardCount += missing;
    if (entry.isSharedAcrossActiveDecks) {
      sharedCardCount += 1;
    }

    const eur = entry.unitPrice.eur ?? 0;
    totalValueEur += eur * entry.quantity;
    ownedValueEur += eur * coveredByOwned;
    missingValueEur += eur * missing;
  }

  const stageOrder = ["Basic", "Stage1", "Stage2", "VMAX", "VSTAR", "MEGA", "BREAK", "RESTORED"];
  const stageBreakdown = Array.from(stageCounts.entries())
    .sort((a, b) => {
      const ia = stageOrder.indexOf(a[0]);
      const ib = stageOrder.indexOf(b[0]);
      if (ia !== -1 && ib !== -1) return ia - ib;
      if (ia !== -1) return -1;
      if (ib !== -1) return 1;
      return b[1] - a[1];
    })
    .map(([stage, count]) => ({ stage, count }));

  const trainerTypeBreakdown = Array.from(trainerTypeCounts.entries())
    .sort((a, b) => b[1] - a[1])
    .map(([trainerType, count]) => ({ trainerType, count }));

  const typeBreakdown = Array.from(typeCounts.entries())
    .sort((a, b) => b[1] - a[1])
    .map(([type, count]) => ({ type, count }));

  const categoryBreakdown = Array.from(categoryCounts.entries())
    .sort((a, b) => b[1] - a[1])
    .map(([category, count]) => ({ category, count }));

  return {
    totalPlayableCards: mainboardCount,
    mainboardCount,
    sideboardCount,
    maybeboardCount,
    pokemonCount,
    trainerCount,
    energyCount,
    basicPokemonCount,
    openingHandBasicOdds: calculateOpeningHandBasicOdds(mainboardCount, basicPokemonCount),
    averageHp: hpCards > 0 ? Math.round(hpSum / hpCards) : 0,
    averageRetreatCost: retreatCards > 0 ? Number((retreatSum / retreatCards).toFixed(2)) : 0,
    attackCostCurve: buckets.map((bucket) => ({ bucket, count: attackCurveMap.get(bucket) ?? 0 })),
    energyDemand,
    energySupply,
    stageBreakdown,
    trainerTypeBreakdown,
    typeBreakdown,
    categoryBreakdown,
    totalValueEur: Number(totalValueEur.toFixed(2)),
    ownedValueEur: Number(ownedValueEur.toFixed(2)),
    missingValueEur: Number(missingValueEur.toFixed(2)),
    ownedCardCount,
    missingCardCount,
    sharedCardCount,
  };
}

export async function getDeckDetail(deckId: string): Promise<DeckDetail | null> {
  const deckRows = await db.select().from(decks).where(eq(decks.id, deckId)).limit(1);
  const deck = deckRows[0];
  if (!deck) return null;

  const rows = await db
    .select({
      dc: deckCards,
      card: cards,
    })
    .from(deckCards)
    .innerJoin(cards, eq(deckCards.cardId, cards.id))
    .where(eq(deckCards.deckId, deckId))
    .orderBy(cards.category, cards.name);

  const cardKeys = Array.from(new Set(rows.map((r) => r.card.cardKey)));
  const cardIds = Array.from(new Set(rows.map((r) => r.card.id)));
  const { ownedByKey, ownedByCard, activeAllocatedByKey } = await getOwnershipMaps(cardKeys, cardIds);

  const entries: DeckCardEntry[] = rows.map(({ dc, card: cRow }) => {
    const card = dbRowToCard(cRow);
    const ownedQuantity = ownedByKey.get(card.cardKey) ?? 0;
    const exactPrintingOwnedQuantity = ownedByCard.get(card.id) ?? 0;
    const missingQuantity = Math.max(0, dc.quantity - ownedQuantity);
    const activeDeckAllocationTotal = activeAllocatedByKey.get(card.cardKey) ?? 0;
    const isSharedAcrossActiveDecks =
      deck.status === "active" &&
      dc.board !== "maybeboard" &&
      ownedQuantity > 0 &&
      activeDeckAllocationTotal > ownedQuantity;

    const unitPrice = getEffectivePrice(card.prices, getDefaultFinishForCard(card));
    return {
      id: dc.id,
      deckId: dc.deckId,
      cardId: dc.cardId,
      quantity: dc.quantity,
      board: dc.board as DeckBoard,
      category: dc.category,
      notes: dc.notes,
      card,
      ownedQuantity,
      exactPrintingOwnedQuantity,
      missingQuantity,
      activeDeckAllocationTotal,
      isSharedAcrossActiveDecks,
      unitPrice,
      lineValueEur: unitPrice.eur !== null ? Number((unitPrice.eur * dc.quantity).toFixed(2)) : null,
    };
  });

  const format = deck.format as DeckFormat;
  const validation = validateDeck(
    format,
    entries.map((e) => ({ card: e.card, quantity: e.quantity, board: e.board }))
  );
  const analytics = buildDeckAnalytics(entries);

  return {
    id: deck.id,
    name: deck.name,
    format,
    description: deck.description,
    tags: deck.tags ?? [],
    status: deck.status as DeckStatus,
    coverCardId: deck.coverCardId,
    createdAt: deck.createdAt.toISOString(),
    updatedAt: deck.updatedAt.toISOString(),
    cards: entries,
    validation,
    analytics,
  };
}

export async function listDecks(formatFilter?: DeckFormat): Promise<DeckSummary[]> {
  const deckRows = formatFilter
    ? await db.select().from(decks).where(eq(decks.format, formatFilter)).orderBy(desc(decks.updatedAt))
    : await db.select().from(decks).orderBy(desc(decks.updatedAt));

  if (deckRows.length === 0) return [];

  const deckIds = deckRows.map((d) => d.id);
  const allDeckCardRows = await db
    .select({
      dc: deckCards,
      card: cards,
    })
    .from(deckCards)
    .innerJoin(cards, eq(deckCards.cardId, cards.id))
    .where(inArray(deckCards.deckId, deckIds));

  const cardKeys = Array.from(new Set(allDeckCardRows.map((r) => r.card.cardKey)));
  const cardIds = Array.from(new Set(allDeckCardRows.map((r) => r.card.id)));
  const { ownedByKey, ownedByCard, activeAllocatedByKey } = await getOwnershipMaps(cardKeys, cardIds);

  const cardsByDeck = new Map<string, DeckCardEntry[]>();
  const deckStatusMap = new Map(deckRows.map((d) => [d.id, d.status as DeckStatus]));

  for (const { dc, card: cRow } of allDeckCardRows) {
    const card = dbRowToCard(cRow);
    const ownedQuantity = ownedByKey.get(card.cardKey) ?? 0;
    const exactPrintingOwnedQuantity = ownedByCard.get(card.id) ?? 0;
    const missingQuantity = Math.max(0, dc.quantity - ownedQuantity);
    const activeDeckAllocationTotal = activeAllocatedByKey.get(card.cardKey) ?? 0;
    const deckStatus = deckStatusMap.get(dc.deckId) ?? "active";
    const unitPrice = getEffectivePrice(card.prices, getDefaultFinishForCard(card));

    const entry: DeckCardEntry = {
      id: dc.id,
      deckId: dc.deckId,
      cardId: dc.cardId,
      quantity: dc.quantity,
      board: dc.board as DeckBoard,
      category: dc.category,
      notes: dc.notes,
      card,
      ownedQuantity,
      exactPrintingOwnedQuantity,
      missingQuantity,
      activeDeckAllocationTotal,
      isSharedAcrossActiveDecks:
        deckStatus === "active" &&
        dc.board !== "maybeboard" &&
        ownedQuantity > 0 &&
        activeDeckAllocationTotal > ownedQuantity,
      unitPrice,
      lineValueEur: unitPrice.eur !== null ? Number((unitPrice.eur * dc.quantity).toFixed(2)) : null,
    };

    const list = cardsByDeck.get(dc.deckId) ?? [];
    list.push(entry);
    cardsByDeck.set(dc.deckId, list);
  }

  return deckRows.map((d) => {
    const entries = cardsByDeck.get(d.id) ?? [];
    const format = d.format as DeckFormat;
    const validation = validateDeck(
      format,
      entries.map((e) => ({ card: e.card, quantity: e.quantity, board: e.board }))
    );
    const analytics = buildDeckAnalytics(entries);

    // Prefer highest-HP Pokémon as automatic cover card
    const mainPokemon = entries
      .filter((e) => e.board === "mainboard" && e.card.category === "Pokemon")
      .sort((a, b) => (b.card.hp ?? 0) - (a.card.hp ?? 0));
    const coverCardId = d.coverCardId ?? mainPokemon[0]?.cardId ?? entries[0]?.cardId ?? null;
    const coverImageUrl = coverCardId ? `/api/images/${encodeURIComponent(coverCardId)}/high` : null;

    return {
      id: d.id,
      name: d.name,
      format,
      description: d.description,
      tags: d.tags ?? [],
      status: d.status as DeckStatus,
      coverCardId,
      coverImageUrl,
      pokemonTypes: validation.pokemonTypes,
      cardCount: analytics.totalPlayableCards,
      pokemonCount: analytics.pokemonCount,
      trainerCount: analytics.trainerCount,
      energyCount: analytics.energyCount,
      sideboardCount: analytics.sideboardCount,
      maybeboardCount: analytics.maybeboardCount,
      ownedCardCount: analytics.ownedCardCount,
      missingCardCount: analytics.missingCardCount,
      totalValueEur: analytics.totalValueEur,
      missingValueEur: analytics.missingValueEur,
      isValid: validation.valid,
      errorCount: validation.issues.filter((i) => i.severity === "error").length,
      warningCount: validation.issues.filter((i) => i.severity === "warning").length,
      createdAt: d.createdAt.toISOString(),
      updatedAt: d.updatedAt.toISOString(),
    };
  });
}

export async function createDeck(input: {
  name: string;
  format: DeckFormat;
  description?: string;
  tags?: string[];
  status?: DeckStatus;
  cards?: Array<{
    cardId?: string;
    name?: string;
    setCode?: string;
    localId?: string;
    quantity: number;
    board: DeckBoard;
    category?: string | null;
    notes?: string | null;
  }>;
}): Promise<DeckDetail> {
  const [deck] = await db
    .insert(decks)
    .values({
      name: input.name.trim(),
      format: input.format,
      description: input.description ?? "",
      tags: input.tags ?? [],
      status: input.status ?? "active",
    })
    .returning();

  if (input.cards && input.cards.length > 0) {
    await upsertDeckCards(deck.id, input.cards);
  }

  return (await getDeckDetail(deck.id))!;
}

export async function updateDeckMetadata(
  deckId: string,
  updates: {
    name?: string;
    format?: DeckFormat;
    description?: string;
    tags?: string[];
    status?: DeckStatus;
    coverCardId?: string | null;
  }
): Promise<DeckDetail | null> {
  const patch: Record<string, unknown> = { updatedAt: new Date() };
  if (updates.name !== undefined) patch.name = updates.name.trim();
  if (updates.format !== undefined) patch.format = updates.format;
  if (updates.description !== undefined) patch.description = updates.description;
  if (updates.tags !== undefined) patch.tags = updates.tags;
  if (updates.status !== undefined) patch.status = updates.status;
  if (updates.coverCardId !== undefined) patch.coverCardId = updates.coverCardId;

  const updated = await db
    .update(decks)
    .set(patch)
    .where(eq(decks.id, deckId))
    .returning({ id: decks.id });

  if (updated.length === 0) return null;
  return getDeckDetail(deckId);
}

export async function upsertDeckCards(
  deckId: string,
  operations: Array<{
    cardId?: string;
    name?: string;
    setCode?: string;
    localId?: string;
    quantity: number;
    board: DeckBoard;
    category?: string | null;
    notes?: string | null;
  }>
): Promise<{
  deck: DeckDetail;
  failed: Array<{ card: string; reason: string }>;
}> {
  const deckRows = await db.select().from(decks).where(eq(decks.id, deckId)).limit(1);
  const deck = deckRows[0];
  if (!deck) {
    throw new Error("Deck not found");
  }

  const failed: Array<{ card: string; reason: string }> = [];
  let autoCoverId: string | null = deck.coverCardId;

  for (const op of operations) {
    let resolved: Card;
    try {
      resolved = await resolveCard(op, true);
    } catch (err) {
      failed.push({
        card: op.name ?? op.cardId ?? `${op.setCode ?? ""} ${op.localId ?? ""}`,
        reason: err instanceof Error ? err.message : "Card not found",
      });
      continue;
    }

    if (op.quantity <= 0) {
      await db
        .delete(deckCards)
        .where(
          and(
            eq(deckCards.deckId, deckId),
            eq(deckCards.cardId, resolved.id),
            eq(deckCards.board, op.board)
          )
        );
      continue;
    }

    await db
      .insert(deckCards)
      .values({
        deckId,
        cardId: resolved.id,
        quantity: op.quantity,
        board: op.board,
        category: op.category ?? null,
        notes: op.notes ?? null,
      })
      .onConflictDoUpdate({
        target: [deckCards.deckId, deckCards.cardId, deckCards.board],
        set: {
          quantity: op.quantity,
          category: op.category !== undefined ? op.category : deckCards.category,
          notes: op.notes !== undefined ? op.notes : deckCards.notes,
          updatedAt: new Date(),
        },
      });

    if (!autoCoverId && resolved.category === "Pokemon") {
      autoCoverId = resolved.id;
    }
  }

  await db
    .update(decks)
    .set({
      coverCardId: autoCoverId,
      updatedAt: new Date(),
    })
    .where(eq(decks.id, deckId));

  return {
    deck: (await getDeckDetail(deckId))!,
    failed,
  };
}

export async function removeDeckCardById(deckId: string, deckCardId: string): Promise<DeckDetail | null> {
  await db
    .delete(deckCards)
    .where(and(eq(deckCards.id, deckCardId), eq(deckCards.deckId, deckId)));
  await db.update(decks).set({ updatedAt: new Date() }).where(eq(decks.id, deckId));
  return getDeckDetail(deckId);
}

export async function updateDeckCardById(
  deckId: string,
  deckCardId: string,
  updates: {
    quantity?: number;
    board?: DeckBoard;
    category?: string | null;
    notes?: string | null;
  }
): Promise<DeckDetail | null> {
  const rows = await db
    .select()
    .from(deckCards)
    .where(and(eq(deckCards.id, deckCardId), eq(deckCards.deckId, deckId)))
    .limit(1);
  const existing = rows[0];
  if (!existing) return null;

  if (updates.quantity !== undefined && updates.quantity <= 0) {
    return removeDeckCardById(deckId, deckCardId);
  }

  const nextBoard = updates.board ?? (existing.board as DeckBoard);
  const nextQty = updates.quantity ?? existing.quantity;
  const nextCat = updates.category !== undefined ? updates.category : existing.category;
  const nextNotes = updates.notes !== undefined ? updates.notes : existing.notes;

  if (nextBoard !== existing.board) {
    const colliding = await db
      .select()
      .from(deckCards)
      .where(
        and(
          eq(deckCards.deckId, deckId),
          eq(deckCards.cardId, existing.cardId),
          eq(deckCards.board, nextBoard)
        )
      )
      .limit(1);

    if (colliding[0] && colliding[0].id !== deckCardId) {
      await db
        .update(deckCards)
        .set({
          quantity: colliding[0].quantity + nextQty,
          category: nextCat ?? colliding[0].category,
          notes: nextNotes ?? colliding[0].notes,
          updatedAt: new Date(),
        })
        .where(eq(deckCards.id, colliding[0].id));
      await db.delete(deckCards).where(eq(deckCards.id, deckCardId));
    } else {
      await db
        .update(deckCards)
        .set({
          quantity: nextQty,
          board: nextBoard,
          category: nextCat,
          notes: nextNotes,
          updatedAt: new Date(),
        })
        .where(eq(deckCards.id, deckCardId));
    }
  } else {
    await db
      .update(deckCards)
      .set({
        quantity: nextQty,
        category: nextCat,
        notes: nextNotes,
        updatedAt: new Date(),
      })
      .where(eq(deckCards.id, deckCardId));
  }

  await db.update(decks).set({ updatedAt: new Date() }).where(eq(decks.id, deckId));
  return getDeckDetail(deckId);
}

export async function importDecklistIntoDeck(
  deckId: string,
  input: string
): Promise<{
  deck: DeckDetail;
  importedCount: number;
  failedRows: Array<{ lineNumber: number; raw: string; reason: string }>;
}> {
  const parsed = parseImportInput(input);

  let importedCount = 0;
  const failedRows: Array<{ lineNumber: number; raw: string; reason: string }> = [];

  for (const row of parsed) {
    let card: Card | null = null;
    try {
      card = await resolveCard(
        { name: row.name, setCode: row.setCode, localId: row.localId },
        true
      );
    } catch (err) {
      if (row.setCode || row.localId) {
        try {
          card = await resolveCard({ name: row.name }, true);
        } catch {
          // ignore
        }
      }
      if (!card) {
        failedRows.push({
          lineNumber: row.lineNumber,
          raw: row.raw,
          reason: err instanceof Error ? err.message : "Card not found",
        });
        continue;
      }
    }

    await db
      .insert(deckCards)
      .values({
        deckId,
        cardId: card.id,
        quantity: row.quantity,
        board: row.board ?? "mainboard",
      })
      .onConflictDoUpdate({
        target: [deckCards.deckId, deckCards.cardId, deckCards.board],
        set: {
          quantity: row.quantity,
          updatedAt: new Date(),
        },
      });
    importedCount++;
  }

  await db.update(decks).set({ updatedAt: new Date() }).where(eq(decks.id, deckId));
  return {
    deck: (await getDeckDetail(deckId))!,
    importedCount,
    failedRows,
  };
}

export async function exportDeckText(deckId: string): Promise<string | null> {
  const detail = await getDeckDetail(deckId);
  if (!detail) return null;

  const main = detail.cards.filter((c) => c.board === "mainboard");
  const pokemon = main.filter((c) => c.card.category === "Pokemon");
  const trainers = main.filter((c) => c.card.category === "Trainer");
  const energy = main.filter((c) => c.card.category === "Energy");
  const sideboard = detail.cards.filter((c) => c.board === "sideboard");
  const maybeboard = detail.cards.filter((c) => c.board === "maybeboard");

  const formatLine = (c: DeckCardEntry) =>
    `${c.quantity} ${c.card.name} ${c.card.setCode.toUpperCase()} ${c.card.localId}`;

  const blocks: string[] = [];

  if (pokemon.length > 0) {
    const qty = pokemon.reduce((s, c) => s + c.quantity, 0);
    blocks.push([`Pokémon: ${qty}`, ...pokemon.map(formatLine)].join("\n"));
  }
  if (trainers.length > 0) {
    const qty = trainers.reduce((s, c) => s + c.quantity, 0);
    blocks.push([`Trainer: ${qty}`, ...trainers.map(formatLine)].join("\n"));
  }
  if (energy.length > 0) {
    const qty = energy.reduce((s, c) => s + c.quantity, 0);
    blocks.push([`Energy: ${qty}`, ...energy.map(formatLine)].join("\n"));
  }
  if (main.length > 0) {
    blocks.push(`Total Cards: ${detail.analytics.mainboardCount}`);
  }
  if (sideboard.length > 0) {
    blocks.push(["Sideboard", ...sideboard.map(formatLine)].join("\n"));
  }
  if (maybeboard.length > 0) {
    blocks.push(["Maybeboard", ...maybeboard.map(formatLine)].join("\n"));
  }

  return blocks.join("\n\n");
}

export async function deleteDeck(deckId: string): Promise<boolean> {
  const deleted = await db
    .delete(decks)
    .where(eq(decks.id, deckId))
    .returning({ id: decks.id });
  return deleted.length > 0;
}

export async function validateProposedDeck(
  format: DeckFormat,
  proposedCards: Array<{
    name?: string;
    cardId?: string;
    setCode?: string;
    localId?: string;
    quantity: number;
    board: DeckBoard;
  }>
): Promise<{
  validation: DeckValidationResult;
  missingFromCollection: Array<{ name: string; needed: number; owned: number; estimatedEur: number | null }>;
  unresolved: string[];
}> {
  const resolvedEntries: Array<{ card: Card; quantity: number; board: DeckBoard }> = [];
  const unresolved: string[] = [];

  for (const item of proposedCards) {
    try {
      const card = await resolveCard(
        {
          cardId: item.cardId,
          name: item.name,
          setCode: item.setCode,
          localId: item.localId,
        },
        true
      );
      resolvedEntries.push({ card, quantity: item.quantity, board: item.board });
    } catch {
      unresolved.push(item.name ?? item.cardId ?? `${item.setCode ?? ""} ${item.localId ?? ""}`);
    }
  }

  const validation = validateDeck(format, resolvedEntries);
  const cardKeys = Array.from(new Set(resolvedEntries.map((e) => e.card.cardKey)));
  const { ownedByKey } = await getOwnershipMaps(cardKeys, []);

  const neededByKey = new Map<string, { card: Card; needed: number }>();
  for (const entry of resolvedEntries) {
    if (entry.board === "maybeboard") continue;
    const existing = neededByKey.get(entry.card.cardKey);
    if (existing) {
      existing.needed += entry.quantity;
    } else {
      neededByKey.set(entry.card.cardKey, { card: entry.card, needed: entry.quantity });
    }
  }

  const missingFromCollection: Array<{
    name: string;
    needed: number;
    owned: number;
    estimatedEur: number | null;
  }> = [];

  for (const [cardKey, { card, needed }] of neededByKey.entries()) {
    const owned = ownedByKey.get(cardKey) ?? 0;
    if (owned < needed) {
      const price = getEffectivePrice(card.prices, getDefaultFinishForCard(card));
      missingFromCollection.push({
        name: card.name,
        needed,
        owned,
        estimatedEur: price.eur !== null ? Number((price.eur * (needed - owned)).toFixed(2)) : null,
      });
    }
  }

  return { validation, missingFromCollection, unresolved };
}
