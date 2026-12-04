import {
  pgTable,
  uuid,
  text,
  integer,
  doublePrecision,
  jsonb,
  timestamp,
  date,
  uniqueIndex,
  index,
} from "drizzle-orm/pg-core";
import type {
  CardAbility,
  CardAttack,
  CardImageUris,
  CardLegalities,
  CardTypeValue,
  CardVariants,
  PokemonType,
} from "@pcg/shared";

export const cards = pgTable(
  "cards",
  {
    id: text("id").primaryKey(), // TCGdex card ID (e.g. "sv03.5-006")
    cardKey: text("card_key").notNull(), // Normalized card name for ownership & 4-copy rules
    name: text("name").notNull(),
    setId: text("set_id").notNull(),
    setCode: text("set_code").notNull(),
    setName: text("set_name").notNull(),
    seriesName: text("series_name"),
    localId: text("local_id").notNull(),
    lang: text("lang").notNull().default("en"),
    category: text("category").notNull().default("Pokemon"), // Pokemon | Trainer | Energy
    types: text("types").array().notNull().default([]).$type<PokemonType[]>(),
    hp: integer("hp"),
    stage: text("stage"),
    suffix: text("suffix"),
    evolveFrom: text("evolve_from"),
    trainerType: text("trainer_type"),
    energyType: text("energy_type"),
    rarity: text("rarity").notNull().default("Common"),
    regulationMark: text("regulation_mark"),
    illustrator: text("illustrator"),
    dexIds: integer("dex_ids").array().notNull().default([]),
    abilities: jsonb("abilities").notNull().default([]).$type<CardAbility[]>(),
    attacks: jsonb("attacks").notNull().default([]).$type<CardAttack[]>(),
    weaknesses: jsonb("weaknesses").notNull().default([]).$type<CardTypeValue[]>(),
    resistances: jsonb("resistances").notNull().default([]).$type<CardTypeValue[]>(),
    retreat: integer("retreat"),
    effect: text("effect"),
    description: text("description"),
    rulesText: text("rules_text"),
    variants: jsonb("variants")
      .notNull()
      .default({ normal: true, reverse: false, holo: false, firstEdition: false, wPromo: false })
      .$type<CardVariants>(),
    legalities: jsonb("legalities").notNull().default({}).$type<CardLegalities>(),
    releasedAt: text("released_at"),
    imageUris: jsonb("image_uris").$type<CardImageUris | null>(),
    priceEur: doublePrecision("price_eur"),
    priceEurHolo: doublePrecision("price_eur_holo"),
    priceEurLow: doublePrecision("price_eur_low"),
    priceEurTrend: doublePrecision("price_eur_trend"),
    priceUsd: doublePrecision("price_usd"),
    priceUsdHolo: doublePrecision("price_usd_holo"),
    priceUsdReverse: doublePrecision("price_usd_reverse"),
    priceUsdFirstEd: doublePrecision("price_usd_first_ed"),
    cardmarketId: integer("cardmarket_id"),
    tcgplayerId: integer("tcgplayer_id"),
    tcgdexUri: text("tcgdex_uri"),
    priceUpdatedAt: timestamp("price_updated_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("cards_card_key_idx").on(table.cardKey),
    index("cards_set_local_idx").on(table.setId, table.localId),
    index("cards_set_code_local_idx").on(table.setCode, table.localId),
    index("cards_category_idx").on(table.category),
    index("cards_hp_idx").on(table.hp),
    index("cards_rarity_idx").on(table.rarity),
  ]
);

export const collectionItems = pgTable(
  "collection_items",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    cardId: text("card_id")
      .notNull()
      .references(() => cards.id, { onDelete: "cascade" }),
    quantity: integer("quantity").notNull().default(1),
    finish: text("finish").notNull().default("normal"), // normal | reverse_holo | holo | first_edition | promo
    condition: text("condition").notNull().default("NM"), // NM | LP | MP | HP | DMG
    language: text("language").notNull().default("en"),
    location: text("location").notNull().default("Unsorted"),
    purchasePriceEur: doublePrecision("purchase_price_eur"),
    notes: text("notes"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("collection_items_unique_slot_idx").on(
      table.cardId,
      table.finish,
      table.condition,
      table.language,
      table.location
    ),
    index("collection_items_card_id_idx").on(table.cardId),
    index("collection_items_location_idx").on(table.location),
  ]
);

export const cardPriceSnapshots = pgTable(
  "card_price_snapshots",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    cardId: text("card_id")
      .notNull()
      .references(() => cards.id, { onDelete: "cascade" }),
    recordedDate: date("recorded_date").notNull(),
    priceEur: doublePrecision("price_eur"),
    priceEurHolo: doublePrecision("price_eur_holo"),
    priceUsd: doublePrecision("price_usd"),
    priceUsdHolo: doublePrecision("price_usd_holo"),
  },
  (table) => [
    uniqueIndex("card_price_snapshots_card_date_idx").on(table.cardId, table.recordedDate),
    index("card_price_snapshots_date_idx").on(table.recordedDate),
  ]
);

export const decks = pgTable("decks", {
  id: uuid("id").defaultRandom().primaryKey(),
  name: text("name").notNull(),
  format: text("format").notNull().default("standard"), // standard | expanded | glc | casual
  description: text("description").notNull().default(""),
  tags: text("tags").array().notNull().default([]),
  status: text("status").notNull().default("active"), // active | draft | archived
  coverCardId: text("cover_card_id").references(() => cards.id, { onDelete: "set null" }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const deckCards = pgTable(
  "deck_cards",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    deckId: uuid("deck_id")
      .notNull()
      .references(() => decks.id, { onDelete: "cascade" }),
    cardId: text("card_id")
      .notNull()
      .references(() => cards.id, { onDelete: "cascade" }),
    quantity: integer("quantity").notNull().default(1),
    board: text("board").notNull().default("mainboard"), // mainboard | sideboard | maybeboard
    category: text("category"),
    notes: text("notes"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("deck_cards_deck_card_board_idx").on(table.deckId, table.cardId, table.board),
    index("deck_cards_deck_id_idx").on(table.deckId),
    index("deck_cards_card_id_idx").on(table.cardId),
  ]
);

export const syncRuns = pgTable("sync_runs", {
  id: uuid("id").defaultRandom().primaryKey(),
  kind: text("kind").notNull(), // price_refresh
  status: text("status").notNull().default("running"), // running | completed | failed
  cardsUpdated: integer("cards_updated").notNull().default(0),
  errorMessage: text("error_message"),
  startedAt: timestamp("started_at", { withTimezone: true }).notNull().defaultNow(),
  finishedAt: timestamp("finished_at", { withTimezone: true }),
});
