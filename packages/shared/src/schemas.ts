import { z } from "zod";

export const pokemonTypeSchema = z.enum([
  "Grass",
  "Fire",
  "Water",
  "Lightning",
  "Psychic",
  "Fighting",
  "Darkness",
  "Metal",
  "Dragon",
  "Fairy",
  "Colorless",
]);

export const cardCategorySchema = z.enum(["Pokemon", "Trainer", "Energy"]);
export const typeFilterModeSchema = z.enum(["includes", "exact", "subset"]);
export const finishSchema = z.enum(["normal", "reverse_holo", "holo", "first_edition", "promo"]);
export const conditionSchema = z.enum(["NM", "LP", "MP", "HP", "DMG"]);
export const deckFormatSchema = z.enum(["standard", "expanded", "glc", "casual"]);
export const deckStatusSchema = z.enum(["active", "draft", "archived"]);
export const deckBoardSchema = z.enum(["mainboard", "sideboard", "maybeboard"]);

export const tcgdexCardIdSchema = z
  .string()
  .min(2)
  .max(64)
  .regex(/^[A-Za-z0-9._-]+$/, "Invalid TCGdex card ID");

export const collectionSearchSchema = z.object({
  q: z.string().optional(),
  rulesText: z.string().optional(),
  category: cardCategorySchema.optional(),
  types: z.array(pokemonTypeSchema).optional(),
  typeMode: typeFilterModeSchema.optional().default("includes"),
  stage: z.string().optional(),
  trainerType: z.string().optional(),
  energyType: z.string().optional(),
  hpMin: z.number().int().min(0).optional(),
  hpMax: z.number().int().min(0).optional(),
  rarity: z.string().optional(),
  regulationMark: z.string().max(6).optional(),
  setCode: z.string().optional(),
  finish: finishSchema.optional(),
  condition: conditionSchema.optional(),
  location: z.string().optional(),
  format: z.enum(["standard", "expanded", "glc"]).optional(),
  minPriceEur: z.number().min(0).optional(),
  maxPriceEur: z.number().min(0).optional(),
  unallocatedOnly: z.boolean().optional(),
  sortBy: z
    .enum(["name", "price_eur", "hp", "quantity", "created_at", "set_code"])
    .optional()
    .default("created_at"),
  sortDir: z.enum(["asc", "desc"]).optional().default("desc"),
  page: z.number().int().min(1).optional().default(1),
  pageSize: z.number().int().min(1).max(200).optional().default(48),
});

export const addCollectionItemSchema = z.object({
  cardId: tcgdexCardIdSchema.optional(),
  name: z.string().min(1).optional(),
  setCode: z.string().min(1).max(20).optional(),
  localId: z.string().min(1).max(20).optional(),
  quantity: z.number().int().min(1).max(999).default(1),
  finish: finishSchema.default("normal"),
  condition: conditionSchema.default("NM"),
  language: z.string().min(2).max(10).default("en"),
  location: z.string().max(120).default("Unsorted"),
  purchasePriceEur: z.number().min(0).nullable().optional(),
  notes: z.string().max(1000).nullable().optional(),
});

export const updateCollectionItemSchema = z.object({
  quantity: z.number().int().min(0).max(999).optional(),
  finish: finishSchema.optional(),
  condition: conditionSchema.optional(),
  language: z.string().min(2).max(10).optional(),
  location: z.string().max(120).optional(),
  purchasePriceEur: z.number().min(0).nullable().optional(),
  notes: z.string().max(1000).nullable().optional(),
});

export const createDeckSchema = z.object({
  name: z.string().min(1).max(160),
  format: deckFormatSchema.default("standard"),
  description: z.string().max(10000).optional().default(""),
  tags: z.array(z.string().max(40)).max(20).optional().default([]),
  status: deckStatusSchema.optional().default("active"),
  cards: z
    .array(
      z.object({
        cardId: tcgdexCardIdSchema.optional(),
        name: z.string().min(1).optional(),
        setCode: z.string().optional(),
        localId: z.string().optional(),
        quantity: z.number().int().min(1).max(60).default(1),
        board: deckBoardSchema.default("mainboard"),
        category: z.string().max(60).nullable().optional(),
        notes: z.string().max(500).nullable().optional(),
      })
    )
    .optional()
    .default([]),
});

export const updateDeckMetadataSchema = z.object({
  name: z.string().min(1).max(160).optional(),
  format: deckFormatSchema.optional(),
  description: z.string().max(10000).optional(),
  tags: z.array(z.string().max(40)).max(20).optional(),
  status: deckStatusSchema.optional(),
  coverCardId: tcgdexCardIdSchema.nullable().optional(),
});

export const upsertDeckCardSchema = z.object({
  cardId: tcgdexCardIdSchema.optional(),
  name: z.string().min(1).optional(),
  setCode: z.string().optional(),
  localId: z.string().optional(),
  quantity: z.number().int().min(0).max(60),
  board: deckBoardSchema.default("mainboard"),
  category: z.string().max(60).nullable().optional(),
  notes: z.string().max(500).nullable().optional(),
});

export const bulkImportSchema = z.object({
  input: z.string().min(1),
  defaultLocation: z.string().max(120).optional().default("Unsorted"),
  defaultCondition: conditionSchema.optional().default("NM"),
  defaultLanguage: z.string().min(2).max(10).optional().default("en"),
});
