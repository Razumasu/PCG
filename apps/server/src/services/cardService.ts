import { and, desc, eq, inArray, or, sql } from "drizzle-orm";
import {
  getDefaultFinishForCard,
  getEffectivePrice,
  normalizeCardKey,
  parseImportInput,
  POKEMON_TYPES,
  type Card,
  type CardCategory,
  type CollectionEntry,
  type Condition,
  type DashboardStats,
  type DeckBoard,
  type DeckFormat,
  type DeckStatus,
  type Finish,
  type PokemonType,
  type SyncRunInfo,
  type TypeFilterMode,
} from "@pcg/shared";
import { db, pool } from "../db/index.js";
import {
  cardPriceSnapshots,
  cards,
  collectionItems,
  deckCards,
  decks,
  syncRuns,
} from "../db/schema.js";
import {
  fetchTcgdexCardsByIds,
  getTcgdexCardById,
  getTcgdexCardByName,
  getTcgdexCardBySetAndNumber,
  resolveSetId,
} from "./tcgdex.js";

export function dbRowToCard(row: typeof cards.$inferSelect): Card {
  return {
    id: row.id,
    cardKey: row.cardKey,
    name: row.name,
    setId: row.setId,
    setCode: row.setCode,
    setName: row.setName,
    seriesName: row.seriesName,
    localId: row.localId,
    lang: row.lang,
    category: row.category as CardCategory,
    types: (row.types ?? []) as PokemonType[],
    hp: row.hp,
    stage: row.stage,
    suffix: row.suffix,
    evolveFrom: row.evolveFrom,
    trainerType: row.trainerType,
    energyType: row.energyType,
    rarity: row.rarity,
    regulationMark: row.regulationMark,
    illustrator: row.illustrator,
    dexIds: row.dexIds ?? [],
    abilities: row.abilities ?? [],
    attacks: row.attacks ?? [],
    weaknesses: row.weaknesses ?? [],
    resistances: row.resistances ?? [],
    retreat: row.retreat,
    effect: row.effect,
    description: row.description,
    rulesText: row.rulesText,
    variants: row.variants ?? {
      normal: true,
      reverse: false,
      holo: false,
      firstEdition: false,
      wPromo: false,
    },
    legalities: row.legalities ?? {},
    releasedAt: row.releasedAt,
    imageUris: row.imageUris ?? null,
    prices: {
      eur: row.priceEur,
      eurHolo: row.priceEurHolo,
      eurLow: row.priceEurLow,
      eurTrend: row.priceEurTrend,
      usd: row.priceUsd,
      usdHolo: row.priceUsdHolo,
      usdReverse: row.priceUsdReverse,
      usdFirstEd: row.priceUsdFirstEd,
    },
    cardmarketId: row.cardmarketId,
    tcgplayerId: row.tcgplayerId,
    tcgdexUri: row.tcgdexUri,
    priceUpdatedAt: row.priceUpdatedAt ? row.priceUpdatedAt.toISOString() : null,
  };
}

function todayIsoDate(): string {
  return new Date().toISOString().slice(0, 10);
}

export async function upsertCards(cardList: Card[]): Promise<void> {
  if (cardList.length === 0) return;
  const now = new Date();
  const today = todayIsoDate();

  for (const card of cardList) {
    await db
      .insert(cards)
      .values({
        id: card.id,
        cardKey: card.cardKey,
        name: card.name,
        setId: card.setId,
        setCode: card.setCode.toLowerCase(),
        setName: card.setName,
        seriesName: card.seriesName,
        localId: card.localId,
        lang: card.lang,
        category: card.category,
        types: card.types,
        hp: card.hp,
        stage: card.stage,
        suffix: card.suffix,
        evolveFrom: card.evolveFrom,
        trainerType: card.trainerType,
        energyType: card.energyType,
        rarity: card.rarity,
        regulationMark: card.regulationMark,
        illustrator: card.illustrator,
        dexIds: card.dexIds,
        abilities: card.abilities,
        attacks: card.attacks,
        weaknesses: card.weaknesses,
        resistances: card.resistances,
        retreat: card.retreat,
        effect: card.effect,
        description: card.description,
        rulesText: card.rulesText,
        variants: card.variants,
        legalities: card.legalities,
        releasedAt: card.releasedAt,
        imageUris: card.imageUris,
        priceEur: card.prices.eur,
        priceEurHolo: card.prices.eurHolo,
        priceEurLow: card.prices.eurLow,
        priceEurTrend: card.prices.eurTrend,
        priceUsd: card.prices.usd,
        priceUsdHolo: card.prices.usdHolo,
        priceUsdReverse: card.prices.usdReverse,
        priceUsdFirstEd: card.prices.usdFirstEd,
        cardmarketId: card.cardmarketId,
        tcgplayerId: card.tcgplayerId,
        tcgdexUri: card.tcgdexUri,
        priceUpdatedAt: now,
        updatedAt: now,
      })
      .onConflictDoUpdate({
        target: cards.id,
        set: {
          cardKey: card.cardKey,
          name: card.name,
          setId: card.setId,
          setCode: card.setCode.toLowerCase(),
          setName: card.setName,
          seriesName: card.seriesName,
          localId: card.localId,
          lang: card.lang,
          category: card.category,
          types: card.types,
          hp: card.hp,
          stage: card.stage,
          suffix: card.suffix,
          evolveFrom: card.evolveFrom,
          trainerType: card.trainerType,
          energyType: card.energyType,
          rarity: card.rarity,
          regulationMark: card.regulationMark,
          illustrator: card.illustrator,
          dexIds: card.dexIds,
          abilities: card.abilities,
          attacks: card.attacks,
          weaknesses: card.weaknesses,
          resistances: card.resistances,
          retreat: card.retreat,
          effect: card.effect,
          description: card.description,
          rulesText: card.rulesText,
          variants: card.variants,
          legalities: card.legalities,
          releasedAt: card.releasedAt,
          imageUris: card.imageUris,
          priceEur: card.prices.eur,
          priceEurHolo: card.prices.eurHolo,
          priceEurLow: card.prices.eurLow,
          priceEurTrend: card.prices.eurTrend,
          priceUsd: card.prices.usd,
          priceUsdHolo: card.prices.usdHolo,
          priceUsdReverse: card.prices.usdReverse,
          priceUsdFirstEd: card.prices.usdFirstEd,
          cardmarketId: card.cardmarketId,
          tcgplayerId: card.tcgplayerId,
          tcgdexUri: card.tcgdexUri,
          priceUpdatedAt: now,
          updatedAt: now,
        },
      });

    if (
      card.prices.eur !== null ||
      card.prices.eurHolo !== null ||
      card.prices.usd !== null ||
      card.prices.usdHolo !== null
    ) {
      await db
        .insert(cardPriceSnapshots)
        .values({
          cardId: card.id,
          recordedDate: today,
          priceEur: card.prices.eur,
          priceEurHolo: card.prices.eurHolo,
          priceUsd: card.prices.usd,
          priceUsdHolo: card.prices.usdHolo,
        })
        .onConflictDoUpdate({
          target: [cardPriceSnapshots.cardId, cardPriceSnapshots.recordedDate],
          set: {
            priceEur: card.prices.eur,
            priceEurHolo: card.prices.eurHolo,
            priceUsd: card.prices.usd,
            priceUsdHolo: card.prices.usdHolo,
          },
        });
    }
  }
}

export async function getLocalCardById(cardId: string): Promise<Card | null> {
  const rows = await db.select().from(cards).where(eq(cards.id, cardId)).limit(1);
  return rows[0] ? dbRowToCard(rows[0]) : null;
}

export async function resolveCard(
  lookup: {
    cardId?: string;
    name?: string;
    setCode?: string;
    localId?: string;
  },
  preferOwned = false
): Promise<Card> {
  if (lookup.cardId) {
    const local = await getLocalCardById(lookup.cardId);
    if (local) return local;
    const remote = await getTcgdexCardById(lookup.cardId);
    await upsertCards([remote]);
    return remote;
  }

  if (lookup.setCode && lookup.localId) {
    const setLower = lookup.setCode.toLowerCase();
    const resolvedSetId = await resolveSetId(setLower);
    const numStripped = lookup.localId.replace(/^0+/, "") || lookup.localId;
    const numPadded = /^\d+$/.test(numStripped) ? numStripped.padStart(3, "0") : numStripped;

    const local = await db
      .select()
      .from(cards)
      .where(
        and(
          or(eq(cards.setCode, setLower), eq(cards.setId, resolvedSetId), eq(cards.setId, setLower)),
          inArray(cards.localId, Array.from(new Set([lookup.localId, numStripped, numPadded])))
        )
      )
      .limit(1);
    if (local[0]) return dbRowToCard(local[0]);

    const remote = await getTcgdexCardBySetAndNumber(setLower, lookup.localId);
    await upsertCards([remote]);
    return remote;
  }

  if (lookup.name) {
    const trimmed = lookup.name.trim();
    const key = normalizeCardKey(trimmed);

    if (preferOwned && !lookup.setCode) {
      const ownedRes = await pool.query<{ id: string }>(
        `SELECT c.id
         FROM cards c
         INNER JOIN collection_items ci ON ci.card_id = c.id
         WHERE c.card_key = $1
         ORDER BY ci.quantity DESC, c.released_at DESC NULLS LAST
         LIMIT 1`,
        [key]
      );
      if (ownedRes.rows[0]) {
        const local = await getLocalCardById(ownedRes.rows[0].id);
        if (local) return local;
      }
    }

    if (lookup.setCode) {
      const setLower = lookup.setCode.toLowerCase();
      const resolvedSetId = await resolveSetId(setLower);
      const local = await db
        .select()
        .from(cards)
        .where(
          and(
            eq(cards.cardKey, key),
            or(eq(cards.setCode, setLower), eq(cards.setId, resolvedSetId))
          )
        )
        .limit(1);
      if (local[0]) return dbRowToCard(local[0]);
    } else {
      const local = await db
        .select()
        .from(cards)
        .where(eq(cards.cardKey, key))
        .limit(1);
      if (local[0]) return dbRowToCard(local[0]);
    }

    const remote = await getTcgdexCardByName(trimmed, lookup.setCode);
    await upsertCards([remote]);
    return remote;
  }

  throw new Error("Provide cardId, name, or setCode + localId to identify a card.");
}

async function getDeckUsageByCardKeys(
  cardKeys: string[]
): Promise<
  Map<
    string,
    Array<{
      deckId: string;
      deckName: string;
      format: DeckFormat;
      status: DeckStatus;
      quantity: number;
      board: DeckBoard;
    }>
  >
> {
  const map = new Map<
    string,
    Array<{
      deckId: string;
      deckName: string;
      format: DeckFormat;
      status: DeckStatus;
      quantity: number;
      board: DeckBoard;
    }>
  >();
  if (cardKeys.length === 0) return map;

  const rows = await db
    .select({
      cardKey: cards.cardKey,
      deckId: decks.id,
      deckName: decks.name,
      format: decks.format,
      status: decks.status,
      quantity: deckCards.quantity,
      board: deckCards.board,
    })
    .from(deckCards)
    .innerJoin(decks, eq(deckCards.deckId, decks.id))
    .innerJoin(cards, eq(deckCards.cardId, cards.id))
    .where(inArray(cards.cardKey, cardKeys));

  for (const r of rows) {
    const list = map.get(r.cardKey) ?? [];
    list.push({
      deckId: r.deckId,
      deckName: r.deckName,
      format: r.format as DeckFormat,
      status: r.status as DeckStatus,
      quantity: r.quantity,
      board: r.board as DeckBoard,
    });
    map.set(r.cardKey, list);
  }
  return map;
}

export async function addCollectionItem(input: {
  cardId?: string;
  name?: string;
  setCode?: string;
  localId?: string;
  quantity: number;
  finish: Finish;
  condition: Condition;
  language: string;
  location: string;
  purchasePriceEur?: number | null;
  notes?: string | null;
}): Promise<CollectionEntry> {
  const card = await resolveCard(input, false);
  const location = input.location.trim() || "Unsorted";
  const language = input.language.trim().toLowerCase() || "en";
  const now = new Date();

  const inserted = await db
    .insert(collectionItems)
    .values({
      cardId: card.id,
      quantity: input.quantity,
      finish: input.finish,
      condition: input.condition,
      language,
      location,
      purchasePriceEur: input.purchasePriceEur ?? null,
      notes: input.notes ?? null,
      createdAt: now,
      updatedAt: now,
    })
    .onConflictDoUpdate({
      target: [
        collectionItems.cardId,
        collectionItems.finish,
        collectionItems.condition,
        collectionItems.language,
        collectionItems.location,
      ],
      set: {
        quantity: sql`${collectionItems.quantity} + ${input.quantity}`,
        purchasePriceEur:
          input.purchasePriceEur !== undefined ? input.purchasePriceEur : collectionItems.purchasePriceEur,
        notes: input.notes !== undefined ? input.notes : collectionItems.notes,
        updatedAt: now,
      },
    })
    .returning();

  const row = inserted[0];
  const unitPrice = getEffectivePrice(card.prices, row.finish as Finish);
  const usageMap = await getDeckUsageByCardKeys([card.cardKey]);

  return {
    id: row.id,
    cardId: row.cardId,
    quantity: row.quantity,
    finish: row.finish as Finish,
    condition: row.condition as Condition,
    language: row.language,
    location: row.location,
    purchasePriceEur: row.purchasePriceEur,
    notes: row.notes,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
    card,
    unitPrice,
    totalEur: unitPrice.eur !== null ? Number((unitPrice.eur * row.quantity).toFixed(2)) : null,
    inDecks: usageMap.get(card.cardKey) ?? [],
  };
}

export async function updateCollectionItem(
  id: string,
  updates: {
    quantity?: number;
    finish?: Finish;
    condition?: Condition;
    language?: string;
    location?: string;
    purchasePriceEur?: number | null;
    notes?: string | null;
  }
): Promise<CollectionEntry | null> {
  const existingRows = await db
    .select()
    .from(collectionItems)
    .where(eq(collectionItems.id, id))
    .limit(1);
  const existing = existingRows[0];
  if (!existing) return null;

  if (updates.quantity !== undefined && updates.quantity <= 0) {
    await db.delete(collectionItems).where(eq(collectionItems.id, id));
    return null;
  }

  const nextFinish = updates.finish ?? (existing.finish as Finish);
  const nextCondition = updates.condition ?? (existing.condition as Condition);
  const nextLanguage = updates.language?.trim().toLowerCase() ?? existing.language;
  const nextLocation = updates.location !== undefined ? updates.location.trim() || "Unsorted" : existing.location;
  const nextQuantity = updates.quantity ?? existing.quantity;
  const nextPurchasePrice =
    updates.purchasePriceEur !== undefined ? updates.purchasePriceEur : existing.purchasePriceEur;
  const nextNotes = updates.notes !== undefined ? updates.notes : existing.notes;
  const now = new Date();

  const slotChanged =
    nextFinish !== existing.finish ||
    nextCondition !== existing.condition ||
    nextLanguage !== existing.language ||
    nextLocation !== existing.location;

  let finalRow: typeof collectionItems.$inferSelect;
  if (slotChanged) {
    const colliding = await db
      .select()
      .from(collectionItems)
      .where(
        and(
          eq(collectionItems.cardId, existing.cardId),
          eq(collectionItems.finish, nextFinish),
          eq(collectionItems.condition, nextCondition),
          eq(collectionItems.language, nextLanguage),
          eq(collectionItems.location, nextLocation)
        )
      )
      .limit(1);

    if (colliding[0] && colliding[0].id !== id) {
      const merged = await db
        .update(collectionItems)
        .set({
          quantity: colliding[0].quantity + nextQuantity,
          notes: nextNotes ?? colliding[0].notes,
          purchasePriceEur: nextPurchasePrice ?? colliding[0].purchasePriceEur,
          updatedAt: now,
        })
        .where(eq(collectionItems.id, colliding[0].id))
        .returning();
      await db.delete(collectionItems).where(eq(collectionItems.id, id));
      finalRow = merged[0];
    } else {
      const updated = await db
        .update(collectionItems)
        .set({
          quantity: nextQuantity,
          finish: nextFinish,
          condition: nextCondition,
          language: nextLanguage,
          location: nextLocation,
          purchasePriceEur: nextPurchasePrice,
          notes: nextNotes,
          updatedAt: now,
        })
        .where(eq(collectionItems.id, id))
        .returning();
      finalRow = updated[0];
    }
  } else {
    const updated = await db
      .update(collectionItems)
      .set({
        quantity: nextQuantity,
        purchasePriceEur: nextPurchasePrice,
        notes: nextNotes,
        updatedAt: now,
      })
      .where(eq(collectionItems.id, id))
      .returning();
    finalRow = updated[0];
  }

  const card = await getLocalCardById(finalRow.cardId);
  if (!card) return null;
  const unitPrice = getEffectivePrice(card.prices, finalRow.finish as Finish);
  const usageMap = await getDeckUsageByCardKeys([card.cardKey]);

  return {
    id: finalRow.id,
    cardId: finalRow.cardId,
    quantity: finalRow.quantity,
    finish: finalRow.finish as Finish,
    condition: finalRow.condition as Condition,
    language: finalRow.language,
    location: finalRow.location,
    purchasePriceEur: finalRow.purchasePriceEur,
    notes: finalRow.notes,
    createdAt: finalRow.createdAt.toISOString(),
    updatedAt: finalRow.updatedAt.toISOString(),
    card,
    unitPrice,
    totalEur: unitPrice.eur !== null ? Number((unitPrice.eur * finalRow.quantity).toFixed(2)) : null,
    inDecks: usageMap.get(card.cardKey) ?? [],
  };
}

export async function deleteCollectionItem(id: string): Promise<boolean> {
  const deleted = await db
    .delete(collectionItems)
    .where(eq(collectionItems.id, id))
    .returning({ id: collectionItems.id });
  return deleted.length > 0;
}

export interface CollectionSearchFilters {
  q?: string;
  rulesText?: string;
  category?: CardCategory;
  types?: PokemonType[];
  typeMode?: TypeFilterMode;
  stage?: string;
  trainerType?: string;
  energyType?: string;
  hpMin?: number;
  hpMax?: number;
  rarity?: string;
  regulationMark?: string;
  setCode?: string;
  finish?: Finish;
  condition?: Condition;
  location?: string;
  format?: "standard" | "expanded" | "glc";
  minPriceEur?: number;
  maxPriceEur?: number;
  unallocatedOnly?: boolean;
  sortBy?: "name" | "price_eur" | "hp" | "quantity" | "created_at" | "set_code";
  sortDir?: "asc" | "desc";
  page?: number;
  pageSize?: number;
}

const EFFECTIVE_EUR_SQL = `CASE
  WHEN ci.finish IN ('holo', 'reverse_holo', 'first_edition')
  THEN COALESCE(NULLIF(c.price_eur_holo, 0), NULLIF(c.price_eur, 0), NULLIF(c.price_eur_trend, 0), NULLIF(c.price_eur_low, 0))
  ELSE COALESCE(NULLIF(c.price_eur, 0), NULLIF(c.price_eur_trend, 0), NULLIF(c.price_eur_low, 0), NULLIF(c.price_eur_holo, 0))
END`;

export async function searchCollection(filters: CollectionSearchFilters): Promise<{
  items: CollectionEntry[];
  total: number;
  totalQuantity: number;
  totalValueEur: number;
  page: number;
  pageSize: number;
}> {
  const conditions: string[] = [];
  const params: unknown[] = [];
  const push = (val: unknown) => {
    params.push(val);
    return `$${params.length}`;
  };

  if (filters.q && filters.q.trim()) {
    const p = push(`%${filters.q.trim()}%`);
    conditions.push(
      `(c.name ILIKE ${p} OR COALESCE(c.rules_text, '') ILIKE ${p} OR c.set_name ILIKE ${p} OR c.set_code ILIKE ${p} OR c.set_id ILIKE ${p} OR COALESCE(c.illustrator, '') ILIKE ${p} OR COALESCE(ci.notes, '') ILIKE ${p})`
    );
  }

  if (filters.rulesText && filters.rulesText.trim()) {
    const p = push(`%${filters.rulesText.trim()}%`);
    conditions.push(`COALESCE(c.rules_text, '') ILIKE ${p}`);
  }

  if (filters.category) {
    conditions.push(`c.category = ${push(filters.category)}`);
  }

  const mode = filters.typeMode ?? "includes";
  if (filters.types && filters.types.length > 0) {
    const p = push(filters.types);
    if (mode === "subset") {
      conditions.push(`(c.types <@ ${p}::text[] AND cardinality(c.types) > 0)`);
    } else if (mode === "exact") {
      conditions.push(`c.types @> ${p}::text[] AND c.types <@ ${p}::text[]`);
    } else {
      conditions.push(`c.types && ${p}::text[]`);
    }
  }

  if (filters.stage && filters.stage.trim()) {
    conditions.push(`LOWER(COALESCE(c.stage, '')) = LOWER(${push(filters.stage.trim())})`);
  }
  if (filters.trainerType && filters.trainerType.trim()) {
    conditions.push(`LOWER(COALESCE(c.trainer_type, '')) = LOWER(${push(filters.trainerType.trim())})`);
  }
  if (filters.energyType && filters.energyType.trim()) {
    conditions.push(`LOWER(COALESCE(c.energy_type, '')) = LOWER(${push(filters.energyType.trim())})`);
  }
  if (filters.hpMin !== undefined) {
    conditions.push(`c.hp >= ${push(filters.hpMin)}`);
  }
  if (filters.hpMax !== undefined) {
    conditions.push(`c.hp <= ${push(filters.hpMax)}`);
  }
  if (filters.rarity && filters.rarity.trim()) {
    conditions.push(`LOWER(c.rarity) = LOWER(${push(filters.rarity.trim())})`);
  }
  if (filters.regulationMark && filters.regulationMark.trim()) {
    conditions.push(`UPPER(COALESCE(c.regulation_mark, '')) = UPPER(${push(filters.regulationMark.trim())})`);
  }
  if (filters.setCode && filters.setCode.trim()) {
    const p = push(filters.setCode.trim());
    conditions.push(`(LOWER(c.set_code) = LOWER(${p}) OR LOWER(c.set_id) = LOWER(${p}))`);
  }
  if (filters.finish) {
    conditions.push(`ci.finish = ${push(filters.finish)}`);
  }
  if (filters.condition) {
    conditions.push(`ci.condition = ${push(filters.condition)}`);
  }
  if (filters.location) {
    conditions.push(`ci.location = ${push(filters.location)}`);
  }
  if (filters.format) {
    conditions.push(`c.legalities ->> ${push(filters.format)} = 'legal'`);
  }

  if (filters.minPriceEur !== undefined) {
    conditions.push(`(${EFFECTIVE_EUR_SQL}) >= ${push(filters.minPriceEur)}`);
  }
  if (filters.maxPriceEur !== undefined) {
    conditions.push(`(${EFFECTIVE_EUR_SQL}) <= ${push(filters.maxPriceEur)}`);
  }

  if (filters.unallocatedOnly) {
    conditions.push(`
      NOT EXISTS (
        SELECT 1
        FROM deck_cards dc
        INNER JOIN decks d ON d.id = dc.deck_id
        INNER JOIN cards dc_card ON dc_card.id = dc.card_id
        WHERE d.status = 'active'
          AND dc.board IN ('mainboard', 'sideboard')
          AND dc_card.card_key = c.card_key
      )
    `);
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "";

  const sortDir = filters.sortDir === "asc" ? "ASC" : "DESC";
  let orderBySql: string;
  switch (filters.sortBy) {
    case "name":
      orderBySql = `c.name ${sortDir}, c.set_id ASC`;
      break;
    case "price_eur":
      orderBySql = `(${EFFECTIVE_EUR_SQL}) ${sortDir} NULLS LAST, c.name ASC`;
      break;
    case "hp":
      orderBySql = `c.hp ${sortDir} NULLS LAST, c.name ASC`;
      break;
    case "quantity":
      orderBySql = `ci.quantity ${sortDir}, c.name ASC`;
      break;
    case "set_code":
      orderBySql = `c.set_code ${sortDir}, c.local_id ASC`;
      break;
    case "created_at":
    default:
      orderBySql = `ci.created_at ${sortDir}, c.name ASC`;
      break;
  }

  const page = Math.max(1, filters.page ?? 1);
  const pageSize = Math.min(200, Math.max(1, filters.pageSize ?? 48));
  const offset = (page - 1) * pageSize;

  const summaryRes = await pool.query<{
    total: string;
    total_qty: string | null;
    total_eur: string | null;
  }>(
    `SELECT
       COUNT(*)::text AS total,
       COALESCE(SUM(ci.quantity), 0)::text AS total_qty,
       COALESCE(SUM(COALESCE(${EFFECTIVE_EUR_SQL}, 0) * ci.quantity), 0)::text AS total_eur
     FROM collection_items ci
     INNER JOIN cards c ON c.id = ci.card_id
     ${whereClause}`,
    params
  );

  const limitParam = push(pageSize);
  const offsetParam = push(offset);

  const rowsRes = await pool.query(
    `SELECT
       ci.id AS ci_id,
       ci.card_id AS ci_card_id,
       ci.quantity AS ci_quantity,
       ci.finish AS ci_finish,
       ci.condition AS ci_condition,
       ci.language AS ci_language,
       ci.location AS ci_location,
       ci.purchase_price_eur AS ci_purchase_price_eur,
       ci.notes AS ci_notes,
       ci.created_at AS ci_created_at,
       ci.updated_at AS ci_updated_at,
       c.*
     FROM collection_items ci
     INNER JOIN cards c ON c.id = ci.card_id
     ${whereClause}
     ORDER BY ${orderBySql}
     LIMIT ${limitParam} OFFSET ${offsetParam}`,
    params
  );

  const cardKeys = Array.from(new Set(rowsRes.rows.map((r) => r.card_key as string)));
  const usageMap = await getDeckUsageByCardKeys(cardKeys);

  const items: CollectionEntry[] = rowsRes.rows.map((r) => {
    const card: Card = {
      id: r.id,
      cardKey: r.card_key,
      name: r.name,
      setId: r.set_id,
      setCode: r.set_code,
      setName: r.set_name,
      seriesName: r.series_name,
      localId: r.local_id,
      lang: r.lang,
      category: r.category as CardCategory,
      types: (r.types ?? []) as PokemonType[],
      hp: r.hp !== null ? Number(r.hp) : null,
      stage: r.stage,
      suffix: r.suffix,
      evolveFrom: r.evolve_from,
      trainerType: r.trainer_type,
      energyType: r.energy_type,
      rarity: r.rarity,
      regulationMark: r.regulation_mark,
      illustrator: r.illustrator,
      dexIds: r.dex_ids ?? [],
      abilities: r.abilities ?? [],
      attacks: r.attacks ?? [],
      weaknesses: r.weaknesses ?? [],
      resistances: r.resistances ?? [],
      retreat: r.retreat !== null ? Number(r.retreat) : null,
      effect: r.effect,
      description: r.description,
      rulesText: r.rules_text,
      variants: r.variants ?? { normal: true, reverse: false, holo: false, firstEdition: false, wPromo: false },
      legalities: r.legalities ?? {},
      releasedAt: r.released_at,
      imageUris: r.image_uris ?? null,
      prices: {
        eur: r.price_eur !== null ? Number(r.price_eur) : null,
        eurHolo: r.price_eur_holo !== null ? Number(r.price_eur_holo) : null,
        eurLow: r.price_eur_low !== null ? Number(r.price_eur_low) : null,
        eurTrend: r.price_eur_trend !== null ? Number(r.price_eur_trend) : null,
        usd: r.price_usd !== null ? Number(r.price_usd) : null,
        usdHolo: r.price_usd_holo !== null ? Number(r.price_usd_holo) : null,
        usdReverse: r.price_usd_reverse !== null ? Number(r.price_usd_reverse) : null,
        usdFirstEd: r.price_usd_first_ed !== null ? Number(r.price_usd_first_ed) : null,
      },
      cardmarketId: r.cardmarket_id !== null ? Number(r.cardmarket_id) : null,
      tcgplayerId: r.tcgplayer_id !== null ? Number(r.tcgplayer_id) : null,
      tcgdexUri: r.tcgdex_uri,
      priceUpdatedAt: r.price_updated_at ? new Date(r.price_updated_at).toISOString() : null,
    };

    const finish = r.ci_finish as Finish;
    const quantity = Number(r.ci_quantity);
    const unitPrice = getEffectivePrice(card.prices, finish);

    return {
      id: r.ci_id,
      cardId: r.ci_card_id,
      quantity,
      finish,
      condition: r.ci_condition as Condition,
      language: r.ci_language,
      location: r.ci_location,
      purchasePriceEur: r.ci_purchase_price_eur !== null ? Number(r.ci_purchase_price_eur) : null,
      notes: r.ci_notes,
      createdAt: new Date(r.ci_created_at).toISOString(),
      updatedAt: new Date(r.ci_updated_at).toISOString(),
      card,
      unitPrice,
      totalEur: unitPrice.eur !== null ? Number((unitPrice.eur * quantity).toFixed(2)) : null,
      inDecks: usageMap.get(card.cardKey) ?? [],
    };
  });

  const summary = summaryRes.rows[0];
  return {
    items,
    total: Number.parseInt(summary?.total ?? "0", 10),
    totalQuantity: Number.parseInt(summary?.total_qty ?? "0", 10),
    totalValueEur: Number(Number.parseFloat(summary?.total_eur ?? "0").toFixed(2)),
    page,
    pageSize,
  };
}

export async function getCollectionFacets(): Promise<{
  locations: Array<{ name: string; count: number }>;
  sets: Array<{ setId: string; setCode: string; setName: string; count: number }>;
  rarities: Array<{ name: string; count: number }>;
}> {
  const [locRes, setRes, rarityRes] = await Promise.all([
    pool.query<{ location: string; count: string }>(
      `SELECT location, SUM(quantity)::text AS count
       FROM collection_items
       GROUP BY location
       ORDER BY SUM(quantity) DESC, location ASC`
    ),
    pool.query<{ set_id: string; set_code: string; set_name: string; count: string }>(
      `SELECT c.set_id, MIN(c.set_code) AS set_code, MIN(c.set_name) AS set_name, SUM(ci.quantity)::text AS count
       FROM collection_items ci
       INNER JOIN cards c ON c.id = ci.card_id
       GROUP BY c.set_id
       ORDER BY SUM(ci.quantity) DESC, c.set_id ASC`
    ),
    pool.query<{ rarity: string; count: string }>(
      `SELECT c.rarity, SUM(ci.quantity)::text AS count
       FROM collection_items ci
       INNER JOIN cards c ON c.id = ci.card_id
       GROUP BY c.rarity
       ORDER BY SUM(ci.quantity) DESC, c.rarity ASC`
    ),
  ]);

  return {
    locations: locRes.rows.map((r) => ({ name: r.location, count: Number.parseInt(r.count, 10) })),
    sets: setRes.rows.map((r) => ({
      setId: r.set_id,
      setCode: r.set_code,
      setName: r.set_name,
      count: Number.parseInt(r.count, 10),
    })),
    rarities: rarityRes.rows.map((r) => ({ name: r.rarity, count: Number.parseInt(r.count, 10) })),
  };
}

export async function getCardDetailWithOwnership(cardIdOrName: string): Promise<{
  card: Card;
  ownedCopies: CollectionEntry[];
  totalOwnedByName: number;
  inDecks: Array<{
    deckId: string;
    deckName: string;
    format: DeckFormat;
    status: DeckStatus;
    quantity: number;
    board: DeckBoard;
  }>;
}> {
  const trimmed = cardIdOrName.trim();
  const looksLikeCardId = /^[A-Za-z0-9.]+-[A-Za-z0-9]+$/.test(trimmed);

  let card: Card;
  if (looksLikeCardId) {
    try {
      card = await resolveCard({ cardId: trimmed }, true);
    } catch {
      card = await resolveCard({ name: trimmed }, true);
    }
  } else {
    card = await resolveCard({ name: trimmed }, true);
  }

  const ownedRows = await db
    .select({
      item: collectionItems,
      card: cards,
    })
    .from(collectionItems)
    .innerJoin(cards, eq(collectionItems.cardId, cards.id))
    .where(eq(cards.cardKey, card.cardKey));

  const usageMap = await getDeckUsageByCardKeys([card.cardKey]);
  const inDecks = usageMap.get(card.cardKey) ?? [];

  const ownedCopies: CollectionEntry[] = ownedRows.map(({ item, card: cRow }) => {
    const c = dbRowToCard(cRow);
    const unitPrice = getEffectivePrice(c.prices, item.finish as Finish);
    return {
      id: item.id,
      cardId: item.cardId,
      quantity: item.quantity,
      finish: item.finish as Finish,
      condition: item.condition as Condition,
      language: item.language,
      location: item.location,
      purchasePriceEur: item.purchasePriceEur,
      notes: item.notes,
      createdAt: item.createdAt.toISOString(),
      updatedAt: item.updatedAt.toISOString(),
      card: c,
      unitPrice,
      totalEur: unitPrice.eur !== null ? Number((unitPrice.eur * item.quantity).toFixed(2)) : null,
      inDecks,
    };
  });

  const totalOwnedByName = ownedCopies.reduce((sum, c) => sum + c.quantity, 0);

  return {
    card,
    ownedCopies,
    totalOwnedByName,
    inDecks,
  };
}

export async function getDashboardStats(): Promise<DashboardStats> {
  const [
    totalsRes,
    deckCountsRes,
    categoryRes,
    typeRes,
    rarityRes,
    legalityRes,
    topCardsRes,
    historyRes,
    lastSyncRows,
  ] = await Promise.all([
    pool.query<{
      total_cards: string;
      unique_cards: string;
      unique_printings: string;
      total_eur: string;
      unpriced_eur: string;
    }>(`
      SELECT
        COALESCE(SUM(ci.quantity), 0)::text AS total_cards,
        COUNT(DISTINCT c.card_key)::text AS unique_cards,
        COUNT(DISTINCT c.id)::text AS unique_printings,
        COALESCE(SUM(COALESCE(${EFFECTIVE_EUR_SQL}, 0) * ci.quantity), 0)::text AS total_eur,
        COALESCE(SUM(CASE WHEN (${EFFECTIVE_EUR_SQL}) IS NULL THEN ci.quantity ELSE 0 END), 0)::text AS unpriced_eur
      FROM collection_items ci
      INNER JOIN cards c ON c.id = ci.card_id
    `),
    pool.query<{ total: string; active: string }>(`
      SELECT
        COUNT(*)::text AS total,
        COUNT(*) FILTER (WHERE status = 'active')::text AS active
      FROM decks
    `),
    pool.query<{ category: string; count: string }>(`
      SELECT c.category, SUM(ci.quantity)::text AS count
      FROM collection_items ci
      INNER JOIN cards c ON c.id = ci.card_id
      GROUP BY c.category
    `),
    pool.query<{ ptype: string; count: string }>(`
      SELECT t.ptype, SUM(ci.quantity)::text AS count
      FROM collection_items ci
      INNER JOIN cards c ON c.id = ci.card_id
      CROSS JOIN LATERAL unnest(c.types) AS t(ptype)
      WHERE c.category = 'Pokemon'
      GROUP BY t.ptype
    `),
    pool.query<{ rarity: string; count: string }>(`
      SELECT c.rarity, SUM(ci.quantity)::text AS count
      FROM collection_items ci
      INNER JOIN cards c ON c.id = ci.card_id
      GROUP BY c.rarity
      ORDER BY SUM(ci.quantity) DESC
      LIMIT 8
    `),
    pool.query<{ standard: string; expanded: string; glc: string }>(`
      SELECT
        COALESCE(SUM(ci.quantity) FILTER (WHERE c.legalities ->> 'standard' = 'legal'), 0)::text AS standard,
        COALESCE(SUM(ci.quantity) FILTER (WHERE c.legalities ->> 'expanded' = 'legal'), 0)::text AS expanded,
        COALESCE(SUM(ci.quantity) FILTER (WHERE c.legalities ->> 'glc' = 'legal'), 0)::text AS glc
      FROM collection_items ci
      INNER JOIN cards c ON c.id = ci.card_id
    `),
    pool.query<{
      collection_item_id: string;
      card_id: string;
      name: string;
      set_code: string;
      local_id: string;
      finish: string;
      quantity: number;
      unit_eur: number;
      total_eur: number;
    }>(`
      SELECT
        ci.id AS collection_item_id,
        c.id AS card_id,
        c.name,
        c.set_code,
        c.local_id,
        ci.finish,
        ci.quantity,
        (${EFFECTIVE_EUR_SQL}) AS unit_eur,
        (${EFFECTIVE_EUR_SQL}) * ci.quantity AS total_eur
      FROM collection_items ci
      INNER JOIN cards c ON c.id = ci.card_id
      WHERE (${EFFECTIVE_EUR_SQL}) IS NOT NULL
      ORDER BY (${EFFECTIVE_EUR_SQL}) DESC, ci.quantity DESC
      LIMIT 10
    `),
    pool.query<{ recorded_date: string; total_eur: string; priced_cards: string }>(`
      SELECT
        s.recorded_date::text AS recorded_date,
        COALESCE(SUM(
          COALESCE(
            CASE
              WHEN ci.finish IN ('holo', 'reverse_holo', 'first_edition')
              THEN COALESCE(NULLIF(s.price_eur_holo, 0), NULLIF(s.price_eur, 0))
              ELSE COALESCE(NULLIF(s.price_eur, 0), NULLIF(s.price_eur_holo, 0))
            END,
            0
          ) * ci.quantity
        ), 0)::text AS total_eur,
        COALESCE(SUM(ci.quantity), 0)::text AS priced_cards
      FROM card_price_snapshots s
      INNER JOIN collection_items ci ON ci.card_id = s.card_id
      GROUP BY s.recorded_date
      ORDER BY s.recorded_date ASC
      LIMIT 90
    `),
    db.select().from(syncRuns).orderBy(desc(syncRuns.startedAt)).limit(1),
  ]);

  const recentSearch = await searchCollection({
    sortBy: "created_at",
    sortDir: "desc",
    page: 1,
    pageSize: 8,
  });

  const totals = totalsRes.rows[0];
  const catMap = new Map(categoryRes.rows.map((r) => [r.category, Number.parseInt(r.count, 10)]));
  const categoryBreakdown: Array<{ category: CardCategory; count: number }> = (
    ["Pokemon", "Trainer", "Energy"] as CardCategory[]
  ).map((category) => ({
    category,
    count: catMap.get(category) ?? 0,
  }));

  const typeMap = new Map(typeRes.rows.map((r) => [r.ptype, Number.parseInt(r.count, 10)]));
  const typeBreakdown = POKEMON_TYPES.map((type) => ({
    type,
    count: typeMap.get(type) ?? 0,
  })).filter((x) => x.count > 0 || typeMap.size === 0);

  const rarityBreakdown = rarityRes.rows.map((r) => ({
    rarity: r.rarity,
    count: Number.parseInt(r.count, 10),
  }));

  const leg = legalityRes.rows[0];
  const formatLegalityBreakdown = [
    { format: "Standard", count: Number.parseInt(leg?.standard ?? "0", 10) },
    { format: "Expanded", count: Number.parseInt(leg?.expanded ?? "0", 10) },
    { format: "GLC", count: Number.parseInt(leg?.glc ?? "0", 10) },
  ];

  const syncRow = lastSyncRows[0];
  const lastPriceSync: SyncRunInfo | null = syncRow
    ? {
        id: syncRow.id,
        kind: syncRow.kind,
        status: syncRow.status as SyncRunInfo["status"],
        cardsUpdated: syncRow.cardsUpdated,
        errorMessage: syncRow.errorMessage,
        startedAt: syncRow.startedAt.toISOString(),
        finishedAt: syncRow.finishedAt ? syncRow.finishedAt.toISOString() : null,
      }
    : null;

  return {
    totalCards: Number.parseInt(totals?.total_cards ?? "0", 10),
    uniqueCards: Number.parseInt(totals?.unique_cards ?? "0", 10),
    uniquePrintings: Number.parseInt(totals?.unique_printings ?? "0", 10),
    totalValueEur: Number(Number.parseFloat(totals?.total_eur ?? "0").toFixed(2)),
    unpricedEurCards: Number.parseInt(totals?.unpriced_eur ?? "0", 10),
    deckCount: Number.parseInt(deckCountsRes.rows[0]?.total ?? "0", 10),
    activeDeckCount: Number.parseInt(deckCountsRes.rows[0]?.active ?? "0", 10),
    categoryBreakdown,
    typeBreakdown: typeBreakdown.slice(0, 11),
    rarityBreakdown,
    formatLegalityBreakdown,
    topValuableCards: topCardsRes.rows.map((r) => ({
      collectionItemId: r.collection_item_id,
      cardId: r.card_id,
      name: r.name,
      setCode: r.set_code,
      localId: r.local_id,
      finish: r.finish as Finish,
      quantity: Number(r.quantity),
      unitPriceEur: Number(Number(r.unit_eur).toFixed(2)),
      totalValueEur: Number(Number(r.total_eur).toFixed(2)),
    })),
    recentAdditions: recentSearch.items,
    valueHistory: historyRes.rows.map((r) => ({
      date: r.recorded_date,
      totalValueEur: Number(Number.parseFloat(r.total_eur).toFixed(2)),
      pricedCards: Number.parseInt(r.priced_cards, 10),
    })),
    lastPriceSync,
  };
}

let activePriceSyncPromise: Promise<SyncRunInfo> | null = null;

export async function refreshAllPrices(): Promise<SyncRunInfo> {
  if (activePriceSyncPromise) {
    return activePriceSyncPromise;
  }

  activePriceSyncPromise = (async () => {
    const [run] = await db
      .insert(syncRuns)
      .values({
        kind: "price_refresh",
        status: "running",
        cardsUpdated: 0,
      })
      .returning();

    try {
      const cardRows = await db.select({ id: cards.id }).from(cards);
      if (cardRows.length === 0) {
        const [done] = await db
          .update(syncRuns)
          .set({ status: "completed", cardsUpdated: 0, finishedAt: new Date() })
          .where(eq(syncRuns.id, run.id))
          .returning();
        return {
          id: done.id,
          kind: done.kind,
          status: "completed",
          cardsUpdated: 0,
          errorMessage: null,
          startedAt: done.startedAt.toISOString(),
          finishedAt: done.finishedAt?.toISOString() ?? null,
        };
      }

      const { found } = await fetchTcgdexCardsByIds(cardRows.map((c) => c.id));
      await upsertCards(found);

      const [done] = await db
        .update(syncRuns)
        .set({
          status: "completed",
          cardsUpdated: found.length,
          finishedAt: new Date(),
        })
        .where(eq(syncRuns.id, run.id))
        .returning();

      return {
        id: done.id,
        kind: done.kind,
        status: "completed",
        cardsUpdated: done.cardsUpdated,
        errorMessage: null,
        startedAt: done.startedAt.toISOString(),
        finishedAt: done.finishedAt?.toISOString() ?? null,
      };
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      const [failed] = await db
        .update(syncRuns)
        .set({
          status: "failed",
          errorMessage: message,
          finishedAt: new Date(),
        })
        .where(eq(syncRuns.id, run.id))
        .returning();

      return {
        id: failed.id,
        kind: failed.kind,
        status: "failed",
        cardsUpdated: failed.cardsUpdated,
        errorMessage: failed.errorMessage,
        startedAt: failed.startedAt.toISOString(),
        finishedAt: failed.finishedAt?.toISOString() ?? null,
      };
    } finally {
      activePriceSyncPromise = null;
    }
  })();

  return activePriceSyncPromise;
}

export async function listSyncRuns(limit = 10): Promise<SyncRunInfo[]> {
  const rows = await db.select().from(syncRuns).orderBy(desc(syncRuns.startedAt)).limit(limit);
  return rows.map((r) => ({
    id: r.id,
    kind: r.kind,
    status: r.status as SyncRunInfo["status"],
    cardsUpdated: r.cardsUpdated,
    errorMessage: r.errorMessage,
    startedAt: r.startedAt.toISOString(),
    finishedAt: r.finishedAt ? r.finishedAt.toISOString() : null,
  }));
}

export async function bulkImportCollection(
  input: string,
  defaults: {
    location: string;
    condition: Condition;
    language: string;
  }
): Promise<{
  importedRows: number;
  totalQuantityAdded: number;
  failedRows: Array<{ lineNumber: number; raw: string; reason: string }>;
}> {
  const parsed = parseImportInput(input);
  if (parsed.length === 0) {
    return { importedRows: 0, totalQuantityAdded: 0, failedRows: [] };
  }

  let importedRows = 0;
  let totalQuantityAdded = 0;
  const failedRows: Array<{ lineNumber: number; raw: string; reason: string }> = [];

  for (const row of parsed) {
    let resolved: Card | null = null;
    try {
      resolved = await resolveCard(
        {
          name: row.name,
          setCode: row.setCode,
          localId: row.localId,
        },
        false
      );
    } catch (err) {
      // Fallback: if setCode + localId failed, try resolving by name alone
      if (row.setCode || row.localId) {
        try {
          resolved = await resolveCard({ name: row.name }, false);
        } catch {
          // keep original error
        }
      }
      if (!resolved) {
        failedRows.push({
          lineNumber: row.lineNumber,
          raw: row.raw,
          reason: err instanceof Error ? err.message : "Card not found",
        });
        continue;
      }
    }

    await addCollectionItem({
      cardId: resolved.id,
      quantity: row.quantity,
      finish: row.finish ?? getDefaultFinishForCard(resolved),
      condition: row.condition ?? defaults.condition,
      language: row.language ?? defaults.language,
      location: row.location ?? defaults.location,
      purchasePriceEur: row.purchasePriceEur ?? null,
    });

    importedRows++;
    totalQuantityAdded += row.quantity;
  }

  return { importedRows, totalQuantityAdded, failedRows };
}

export async function exportCollectionCsv(): Promise<string> {
  const allRows = await db
    .select({ item: collectionItems, card: cards })
    .from(collectionItems)
    .innerJoin(cards, eq(collectionItems.cardId, cards.id))
    .orderBy(cards.name);

  const escape = (v: unknown) => {
    const s = v === null || v === undefined ? "" : String(v);
    return s.includes(",") || s.includes('"') || s.includes("\n")
      ? `"${s.replace(/"/g, '""')}"`
      : s;
  };

  const header = [
    "Name",
    "Category",
    "Set Code",
    "Set ID",
    "Set Name",
    "Collector Number",
    "Rarity",
    "Finish",
    "Quantity",
    "Condition",
    "Language",
    "Location",
    "Unit Price EUR",
    "Purchase Price EUR",
    "TCGdex ID",
    "Notes",
  ].join(",");

  const lines = allRows.map(({ item, card }) => {
    const c = dbRowToCard(card);
    const price = getEffectivePrice(c.prices, item.finish as Finish);
    return [
      c.name,
      c.category,
      c.setCode.toUpperCase(),
      c.setId,
      c.setName,
      c.localId,
      c.rarity,
      item.finish,
      item.quantity,
      item.condition,
      item.language,
      item.location,
      price.eur !== null ? price.eur.toFixed(2) : "",
      item.purchasePriceEur !== null ? item.purchasePriceEur.toFixed(2) : "",
      c.id,
      item.notes ?? "",
    ]
      .map(escape)
      .join(",");
  });

  return [header, ...lines].join("\n");
}
