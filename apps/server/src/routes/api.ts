import { Router, type NextFunction, type Request, type Response } from "express";
import { z } from "zod";
import {
  addCollectionItemSchema,
  bulkImportSchema,
  cardCategorySchema,
  collectionSearchSchema,
  createDeckSchema,
  deckBoardSchema,
  deckFormatSchema,
  normalizePokemonType,
  updateCollectionItemSchema,
  updateDeckMetadataSchema,
  upsertDeckCardSchema,
  type CardCategory,
  type DeckFormat,
  type PokemonType,
} from "@pcg/shared";
import { config } from "../config.js";
import { pool } from "../db/index.js";
import {
  addCollectionItem,
  bulkImportCollection,
  deleteCollectionItem,
  exportCollectionCsv,
  getCardDetailWithOwnership,
  getCollectionFacets,
  getDashboardStats,
  getLocalCardById,
  listSyncRuns,
  refreshAllPrices,
  resolveCard,
  searchCollection,
  updateCollectionItem,
} from "../services/cardService.js";
import {
  createDeck,
  deleteDeck,
  exportDeckText,
  getDeckDetail,
  importDecklistIntoDeck,
  listDecks,
  removeDeckCardById,
  updateDeckCardById,
  updateDeckMetadata,
  upsertDeckCards,
} from "../services/deckService.js";
import { getImageCacheStats, getOrFetchCachedImage } from "../services/imageCache.js";
import { getTcgdexPrintingsByName, searchTcgdexCards } from "../services/tcgdex.js";

function asyncHandler(fn: (req: Request, res: Response, next: NextFunction) => Promise<void>) {
  return (req: Request, res: Response, next: NextFunction) => {
    fn(req, res, next).catch(next);
  };
}

function parseArrayParam(val: unknown): string[] | undefined {
  if (val === undefined || val === null || val === "") return undefined;
  if (Array.isArray(val)) {
    return val
      .flatMap((v) => String(v).split(","))
      .map((s) => s.trim())
      .filter(Boolean);
  }
  return String(val)
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
}

function parseNumberParam(val: unknown): number | undefined {
  if (val === undefined || val === null || val === "") return undefined;
  const n = Number(val);
  return Number.isNaN(n) ? undefined : n;
}

function parseBoolParam(val: unknown): boolean | undefined {
  if (val === undefined || val === null || val === "") return undefined;
  const s = String(val).toLowerCase();
  if (s === "true" || s === "1") return true;
  if (s === "false" || s === "0") return false;
  return undefined;
}

export function createApiRouter(): Router {
  const router = Router();

  // Health
  router.get(
    "/health",
    asyncHandler(async (_req, res) => {
      await pool.query("SELECT 1");
      res.json({
        status: "ok",
        timestamp: new Date().toISOString(),
        currency: config.defaultCurrency,
        apiProvider: "TCGdex",
        lang: config.tcgdexLang,
      });
    })
  );

  // Dashboard
  router.get(
    "/dashboard",
    asyncHandler(async (_req, res) => {
      const stats = await getDashboardStats();
      res.json(stats);
    })
  );

  // Collection search & filters
  router.get(
    "/collection",
    asyncHandler(async (req, res) => {
      const rawTypes = parseArrayParam(req.query.types)
        ?.map((t) => normalizePokemonType(t))
        .filter((t): t is PokemonType => t !== null);

      const parsed = collectionSearchSchema.parse({
        q: typeof req.query.q === "string" ? req.query.q : undefined,
        rulesText: typeof req.query.rulesText === "string" ? req.query.rulesText : undefined,
        category: typeof req.query.category === "string" && req.query.category ? req.query.category : undefined,
        types: rawTypes && rawTypes.length > 0 ? rawTypes : undefined,
        typeMode: typeof req.query.typeMode === "string" ? req.query.typeMode : undefined,
        stage: typeof req.query.stage === "string" && req.query.stage ? req.query.stage : undefined,
        trainerType:
          typeof req.query.trainerType === "string" && req.query.trainerType ? req.query.trainerType : undefined,
        energyType:
          typeof req.query.energyType === "string" && req.query.energyType ? req.query.energyType : undefined,
        hpMin: parseNumberParam(req.query.hpMin),
        hpMax: parseNumberParam(req.query.hpMax),
        rarity: typeof req.query.rarity === "string" && req.query.rarity ? req.query.rarity : undefined,
        regulationMark:
          typeof req.query.regulationMark === "string" && req.query.regulationMark
            ? req.query.regulationMark
            : undefined,
        setCode: typeof req.query.setCode === "string" && req.query.setCode ? req.query.setCode : undefined,
        finish: typeof req.query.finish === "string" && req.query.finish ? req.query.finish : undefined,
        condition: typeof req.query.condition === "string" && req.query.condition ? req.query.condition : undefined,
        location: typeof req.query.location === "string" && req.query.location ? req.query.location : undefined,
        format: typeof req.query.format === "string" && req.query.format ? req.query.format : undefined,
        minPriceEur: parseNumberParam(req.query.minPriceEur),
        maxPriceEur: parseNumberParam(req.query.maxPriceEur),
        unallocatedOnly: parseBoolParam(req.query.unallocatedOnly),
        sortBy: typeof req.query.sortBy === "string" && req.query.sortBy ? req.query.sortBy : undefined,
        sortDir: typeof req.query.sortDir === "string" && req.query.sortDir ? req.query.sortDir : undefined,
        page: parseNumberParam(req.query.page),
        pageSize: parseNumberParam(req.query.pageSize),
      });

      const result = await searchCollection(parsed);
      res.json(result);
    })
  );

  router.get(
    "/collection/facets",
    asyncHandler(async (_req, res) => {
      const facets = await getCollectionFacets();
      res.json(facets);
    })
  );

  router.get(
    "/collection/export",
    asyncHandler(async (req, res) => {
      const format = String(req.query.format ?? "csv").toLowerCase();
      if (format === "json") {
        const result = await searchCollection({ page: 1, pageSize: 200, sortBy: "name", sortDir: "asc" });
        res.setHeader("Content-Disposition", 'attachment; filename="pcg-collection.json"');
        res.json(result);
        return;
      }
      const csv = await exportCollectionCsv();
      res.setHeader("Content-Type", "text/csv; charset=utf-8");
      res.setHeader("Content-Disposition", 'attachment; filename="pcg-collection.csv"');
      res.send(csv);
    })
  );

  router.post(
    "/collection",
    asyncHandler(async (req, res) => {
      const body = addCollectionItemSchema.parse(req.body);
      const entry = await addCollectionItem(body);
      res.status(201).json(entry);
    })
  );

  router.post(
    "/collection/import",
    asyncHandler(async (req, res) => {
      const body = bulkImportSchema.parse(req.body);
      const result = await bulkImportCollection(body.input, {
        location: body.defaultLocation,
        condition: body.defaultCondition,
        language: body.defaultLanguage,
      });
      res.json(result);
    })
  );

  router.patch(
    "/collection/:id",
    asyncHandler(async (req, res) => {
      const body = updateCollectionItemSchema.parse(req.body);
      const updated = await updateCollectionItem(String(req.params.id), body);
      if (updated === null && body.quantity === 0) {
        res.json({ deleted: true });
        return;
      }
      if (!updated) {
        res.status(404).json({ error: "Collection item not found" });
        return;
      }
      res.json(updated);
    })
  );

  router.delete(
    "/collection/:id",
    asyncHandler(async (req, res) => {
      const ok = await deleteCollectionItem(String(req.params.id));
      if (!ok) {
        res.status(404).json({ error: "Collection item not found" });
        return;
      }
      res.json({ deleted: true });
    })
  );

  // TCGdex Card Search & Details
  router.get(
    "/cards/search",
    asyncHandler(async (req, res) => {
      const q = String(req.query.q ?? "").trim();
      const page = Math.max(1, Number.parseInt(String(req.query.page ?? "1"), 10) || 1);
      const pageSize = Math.min(30, Math.max(1, Number.parseInt(String(req.query.pageSize ?? "20"), 10) || 20));
      const categoryRaw = typeof req.query.category === "string" && req.query.category ? req.query.category : undefined;
      const category = categoryRaw ? (cardCategorySchema.parse(categoryRaw) as CardCategory) : undefined;
      const types = typeof req.query.types === "string" && req.query.types ? req.query.types : undefined;
      const stage = typeof req.query.stage === "string" && req.query.stage ? req.query.stage : undefined;
      const trainerType =
        typeof req.query.trainerType === "string" && req.query.trainerType ? req.query.trainerType : undefined;
      const setCode = typeof req.query.setCode === "string" && req.query.setCode ? req.query.setCode : undefined;
      const formatRaw = typeof req.query.format === "string" && req.query.format ? req.query.format : undefined;
      const format =
        formatRaw === "standard" || formatRaw === "expanded" || formatRaw === "glc" ? formatRaw : undefined;
      const includePocket = parseBoolParam(req.query.includePocket) ?? false;

      const result = await searchTcgdexCards({
        query: q,
        category,
        types,
        stage,
        trainerType,
        setCode,
        format,
        includePocket,
        page,
        pageSize,
      });

      // Enrich results with how many copies the user already owns (by cardKey)
      const cardKeys = Array.from(new Set(result.cards.map((c) => c.cardKey)));
      const ownedMap = new Map<string, number>();
      if (cardKeys.length > 0) {
        const ownedRes = await pool.query<{ card_key: string; qty: string }>(
          `SELECT c.card_key, SUM(ci.quantity)::text AS qty
           FROM collection_items ci
           INNER JOIN cards c ON c.id = ci.card_id
           WHERE c.card_key = ANY($1::text[])
           GROUP BY c.card_key`,
          [cardKeys]
        );
        for (const r of ownedRes.rows) {
          ownedMap.set(r.card_key, Number.parseInt(r.qty, 10));
        }
      }

      res.json({
        ...result,
        cards: result.cards.map((c) => ({
          ...c,
          ownedQuantity: ownedMap.get(c.cardKey) ?? 0,
        })),
      });
    })
  );

  router.get(
    "/cards/printings",
    asyncHandler(async (req, res) => {
      const name = String(req.query.name ?? "").trim();
      if (!name) {
        res.json({ printings: [] });
        return;
      }
      const printings = await getTcgdexPrintingsByName(name);
      res.json({ printings });
    })
  );

  router.get(
    "/cards/:idOrName",
    asyncHandler(async (req, res) => {
      const detail = await getCardDetailWithOwnership(decodeURIComponent(String(req.params.idOrName)));
      res.json(detail);
    })
  );

  // Local Cached Card Image Proxy
  router.get(
    "/images/:cardId/:size",
    asyncHandler(async (req, res) => {
      const cardId = decodeURIComponent(String(req.params.cardId));
      const size = String(req.params.size);

      let card = await getLocalCardById(cardId);
      if (!card) {
        try {
          card = await resolveCard({ cardId });
        } catch {
          res.status(404).send("Card not found");
          return;
        }
      }

      const cached = await getOrFetchCachedImage(card, size);
      if (!cached) {
        res.status(404).send("Image not available");
        return;
      }

      res.setHeader("Content-Type", cached.contentType);
      res.setHeader("Cache-Control", "public, max-age=31536000, immutable");
      res.send(cached.buffer);
    })
  );

  // Decks
  router.get(
    "/decks",
    asyncHandler(async (req, res) => {
      const fmtRaw = typeof req.query.format === "string" && req.query.format ? req.query.format : undefined;
      const format = fmtRaw ? (deckFormatSchema.parse(fmtRaw) as DeckFormat) : undefined;
      const items = await listDecks(format);
      res.json({ decks: items });
    })
  );

  router.post(
    "/decks",
    asyncHandler(async (req, res) => {
      const body = createDeckSchema.parse(req.body);
      const deck = await createDeck(body);
      res.status(201).json(deck);
    })
  );

  router.get(
    "/decks/:id",
    asyncHandler(async (req, res) => {
      const deck = await getDeckDetail(String(req.params.id));
      if (!deck) {
        res.status(404).json({ error: "Deck not found" });
        return;
      }
      res.json(deck);
    })
  );

  router.patch(
    "/decks/:id",
    asyncHandler(async (req, res) => {
      const body = updateDeckMetadataSchema.parse(req.body);
      const updated = await updateDeckMetadata(String(req.params.id), body);
      if (!updated) {
        res.status(404).json({ error: "Deck not found" });
        return;
      }
      res.json(updated);
    })
  );

  router.delete(
    "/decks/:id",
    asyncHandler(async (req, res) => {
      const ok = await deleteDeck(String(req.params.id));
      if (!ok) {
        res.status(404).json({ error: "Deck not found" });
        return;
      }
      res.json({ deleted: true });
    })
  );

  router.post(
    "/decks/:id/cards",
    asyncHandler(async (req, res) => {
      const bodySchema = z.union([
        upsertDeckCardSchema,
        z.object({ cards: z.array(upsertDeckCardSchema).min(1) }),
      ]);
      const parsed = bodySchema.parse(req.body);
      const ops = "cards" in parsed ? parsed.cards : [parsed];
      const result = await upsertDeckCards(String(req.params.id), ops);
      res.json(result);
    })
  );

  router.patch(
    "/decks/:id/cards/:deckCardId",
    asyncHandler(async (req, res) => {
      const body = z
        .object({
          quantity: z.number().int().min(0).max(60).optional(),
          board: deckBoardSchema.optional(),
          category: z.string().max(60).nullable().optional(),
          notes: z.string().max(500).nullable().optional(),
        })
        .parse(req.body);
      const updated = await updateDeckCardById(String(req.params.id), String(req.params.deckCardId), body);
      if (!updated) {
        res.status(404).json({ error: "Deck card not found" });
        return;
      }
      res.json(updated);
    })
  );

  router.delete(
    "/decks/:id/cards/:deckCardId",
    asyncHandler(async (req, res) => {
      const updated = await removeDeckCardById(String(req.params.id), String(req.params.deckCardId));
      if (!updated) {
        res.status(404).json({ error: "Deck not found" });
        return;
      }
      res.json(updated);
    })
  );

  router.post(
    "/decks/:id/import",
    asyncHandler(async (req, res) => {
      const body = z.object({ input: z.string().min(1) }).parse(req.body);
      const result = await importDecklistIntoDeck(String(req.params.id), body.input);
      res.json(result);
    })
  );

  router.get(
    "/decks/:id/export",
    asyncHandler(async (req, res) => {
      const text = await exportDeckText(String(req.params.id));
      if (text === null) {
        res.status(404).json({ error: "Deck not found" });
        return;
      }
      res.setHeader("Content-Type", "text/plain; charset=utf-8");
      res.setHeader("Content-Disposition", `attachment; filename="deck-${req.params.id}.txt"`);
      res.send(text);
    })
  );

  // Prices & Sync
  router.post(
    "/prices/refresh",
    asyncHandler(async (_req, res) => {
      const run = await refreshAllPrices();
      res.json(run);
    })
  );

  router.get(
    "/prices/syncs",
    asyncHandler(async (_req, res) => {
      const runs = await listSyncRuns(15);
      res.json({ runs });
    })
  );

  // Settings & MCP overview
  router.get(
    "/settings",
    asyncHandler(async (_req, res) => {
      const [imageCache, recentSyncs] = await Promise.all([getImageCacheStats(), listSyncRuns(5)]);
      res.json({
        currency: config.defaultCurrency,
        tcgdexLang: config.tcgdexLang,
        priceSyncCron: config.priceSyncCron,
        mcp: {
          endpointPath: "/mcp",
          transport: "streamable-http",
          authRequired: Boolean(config.mcpApiKey),
          allowCollectionWrite: config.mcpAllowCollectionWrite,
          tools: [
            "get_collection_summary",
            "search_collection",
            "find_synergies_in_collection",
            "get_card_details",
            "search_tcgdex",
            "list_decks",
            "get_deck",
            "validate_deck",
            "create_deck",
            "update_deck_cards",
            "update_deck_metadata",
            ...(config.mcpAllowCollectionWrite ? ["manage_collection"] : []),
          ],
        },
        imageCache,
        recentSyncs,
      });
    })
  );

  return router;
}
