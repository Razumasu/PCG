import type { Request, Response, NextFunction } from "express";
import { McpServer, ResourceTemplate } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import { z } from "zod";
import {
  cardCategorySchema,
  conditionSchema,
  deckBoardSchema,
  deckFormatSchema,
  deckStatusSchema,
  finishSchema,
  getDefaultFinishForCard,
  getEffectivePrice,
  pokemonTypeSchema,
  tcgdexCardIdSchema,
  type Card,
  type DeckFormat,
} from "@pcg/shared";
import { config } from "../config.js";
import { pool } from "../db/index.js";
import {
  addCollectionItem,
  deleteCollectionItem,
  getCardDetailWithOwnership,
  getCollectionFacets,
  getDashboardStats,
  searchCollection,
  updateCollectionItem,
} from "../services/cardService.js";
import {
  createDeck,
  getDeckDetail,
  listDecks,
  updateDeckMetadata,
  upsertDeckCards,
  validateProposedDeck,
} from "../services/deckService.js";
import { searchTcgdexCards } from "../services/tcgdex.js";

function compactCard(card: Card) {
  const effective = getEffectivePrice(card.prices, getDefaultFinishForCard(card));
  return {
    cardId: card.id,
    name: card.name,
    category: card.category,
    setId: card.setId,
    setCode: card.setCode.toUpperCase(),
    setName: card.setName,
    localId: card.localId,
    types: card.types,
    hp: card.hp,
    stage: card.stage,
    suffix: card.suffix,
    evolveFrom: card.evolveFrom,
    trainerType: card.trainerType,
    energyType: card.energyType,
    rarity: card.rarity,
    regulationMark: card.regulationMark,
    retreat: card.retreat,
    abilities: card.abilities,
    attacks: card.attacks,
    effect: card.effect,
    weaknesses: card.weaknesses,
    resistances: card.resistances,
    priceEur: effective.eur,
    priceFallbackUsd: effective.eur === null ? effective.usdFallback : null,
    legalities: {
      standard: card.legalities.standard ?? "unknown",
      expanded: card.legalities.expanded ?? "unknown",
      glc: card.legalities.glc ?? "unknown",
    },
  };
}

function jsonText(data: unknown) {
  return {
    content: [{ type: "text" as const, text: JSON.stringify(data, null, 2) }],
  };
}

export function buildMcpServer(): McpServer {
  const server = new McpServer({
    name: "pcg-vault",
    version: "1.0.0",
  });

  // ---------------------------------------------------------------------------
  // READ TOOLS
  // ---------------------------------------------------------------------------

  server.tool(
    "get_collection_summary",
    "Get an overview of the user's Pokémon TCG collection: total cards, unique cards, EUR Cardmarket value, Pokémon/Trainer/Energy split, type/rarity/format breakdowns, storage locations, and top valuable cards.",
    {},
    async () => {
      const [stats, facets] = await Promise.all([getDashboardStats(), getCollectionFacets()]);
      return jsonText({
        currency: "EUR",
        totalCards: stats.totalCards,
        uniqueCards: stats.uniqueCards,
        uniquePrintings: stats.uniquePrintings,
        totalValueEur: stats.totalValueEur,
        unpricedEurCards: stats.unpricedEurCards,
        deckCount: stats.deckCount,
        activeDeckCount: stats.activeDeckCount,
        categoryBreakdown: stats.categoryBreakdown,
        typeBreakdown: stats.typeBreakdown,
        rarityBreakdown: stats.rarityBreakdown,
        formatLegalityBreakdown: stats.formatLegalityBreakdown,
        locations: facets.locations,
        topValuableCards: stats.topValuableCards,
        lastPriceSync: stats.lastPriceSync,
      });
    }
  );

  server.tool(
    "search_collection",
    "Search and filter the Pokémon cards the user OWNS. Supports full-text search, ability/attack/trainer rules text, category (Pokemon/Trainer/Energy), Pokémon types, stage, trainer type, HP range, regulation mark, format legality (standard/expanded/glc), price range in EUR, storage location, and unallocated-only filter.",
    {
      q: z.string().optional().describe("Free text matching name, rules text, set name/code, illustrator, or notes"),
      rulesText: z
        .string()
        .optional()
        .describe("Substring match inside ability, attack, or Trainer/Energy effect text (e.g. 'search your deck', 'attach', 'draw')"),
      category: cardCategorySchema.optional().describe("Pokemon, Trainer, or Energy"),
      types: z.array(pokemonTypeSchema).optional().describe("Pokémon types (Fire, Water, Grass, Lightning, Psychic, Fighting, Darkness, Metal, Dragon, Fairy, Colorless)"),
      typeMode: z.enum(["includes", "exact", "subset"]).optional().default("includes"),
      stage: z.string().optional().describe("Evolution stage (Basic, Stage1, Stage2, VMAX, VSTAR, MEGA)"),
      trainerType: z.string().optional().describe("Trainer subtype (Item, Supporter, Stadium, Tool)"),
      hpMin: z.number().int().min(0).optional(),
      hpMax: z.number().int().min(0).optional(),
      rarity: z.string().optional(),
      regulationMark: z.string().optional().describe("Regulation mark letter (e.g. 'G', 'H', 'I')"),
      setCode: z.string().optional().describe("Set code or TCGdex set ID (e.g. 'MEW', 'sv03.5', 'OBF')"),
      format: z.enum(["standard", "expanded", "glc"]).optional().describe("Filter to cards legal in this format"),
      location: z.string().optional().describe("Filter by binder/box storage location"),
      minPriceEur: z.number().min(0).optional(),
      maxPriceEur: z.number().min(0).optional(),
      unallocatedOnly: z.boolean().optional().describe("Only cards not currently used in any active deck"),
      sortBy: z.enum(["name", "price_eur", "hp", "quantity", "created_at"]).optional().default("name"),
      sortDir: z.enum(["asc", "desc"]).optional().default("asc"),
      page: z.number().int().min(1).optional().default(1),
      pageSize: z.number().int().min(1).max(100).optional().default(50),
    },
    async (args) => {
      const result = await searchCollection(args);
      return jsonText({
        totalMatchingEntries: result.total,
        totalQuantity: result.totalQuantity,
        totalValueEur: result.totalValueEur,
        page: result.page,
        pageSize: result.pageSize,
        cards: result.items.map((entry) => ({
          collectionItemId: entry.id,
          quantity: entry.quantity,
          finish: entry.finish,
          condition: entry.condition,
          location: entry.location,
          unitPriceEur: entry.unitPrice.eur,
          unitPriceFallbackUsd: entry.unitPrice.eur === null ? entry.unitPrice.usdFallback : null,
          inDecks: entry.inDecks.map((d) => `${d.deckName} (${d.board} x${d.quantity})`),
          ...compactCard(entry.card),
        })),
      });
    }
  );

  server.tool(
    "find_synergies_in_collection",
    "Find cards in the user's owned collection that fit a target Pokémon type, format (Standard, Expanded, GLC, Casual), category, and deckbuilding theme/effect terms (e.g. ['attach', 'draw', 'search', 'discard', 'switch', 'gust']). Ideal for brewing Pokémon TCG decks from owned cards.",
    {
      pokemonTypes: z
        .array(pokemonTypeSchema)
        .optional()
        .describe("Target Pokémon types (for Pokémon results; Trainers and matching Energy are also included if includeTrainersAndEnergy is true)"),
      format: deckFormatSchema.optional().default("standard"),
      includeTrainersAndEnergy: z
        .boolean()
        .optional()
        .default(true)
        .describe("Include owned Trainers and Energy that match format and themeTerms alongside matching-type Pokémon"),
      themeTerms: z
        .array(z.string())
        .optional()
        .describe("Ability/attack/effect keywords to rank by (e.g. ['attach', 'draw', 'search your deck', 'bench', 'damage counter'])"),
      stage: z.string().optional().describe("Optional Pokémon stage filter (Basic, Stage1, Stage2)"),
      limit: z.number().int().min(1).max(100).optional().default(60),
    },
    async (args) => {
      const formatFilter = args.format === "casual" ? undefined : args.format;
      const baseRes = await searchCollection({
        format: formatFilter,
        sortBy: "name",
        sortDir: "asc",
        page: 1,
        pageSize: 200,
      });

      const targetTypes = new Set(args.pokemonTypes ?? []);
      const terms = (args.themeTerms ?? []).map((t) => t.trim().toLowerCase()).filter(Boolean);

      const candidates = baseRes.items.filter((entry) => {
        const c = entry.card;
        if (c.category === "Pokemon") {
          if (args.stage && (c.stage ?? "").toLowerCase() !== args.stage.toLowerCase()) {
            return false;
          }
          if (targetTypes.size > 0 && !c.types.some((t) => targetTypes.has(t))) {
            return false;
          }
          return true;
        }
        return args.includeTrainersAndEnergy;
      });

      const scored = candidates
        .map((entry) => {
          const c = entry.card;
          const haystack = `${c.name} ${c.category} ${c.trainerType ?? ""} ${c.stage ?? ""} ${c.rulesText ?? ""}`.toLowerCase();
          const matchedTerms = terms.filter((term) => haystack.includes(term));
          return { entry, matchedTerms };
        })
        .filter((row) => (terms.length > 0 ? row.matchedTerms.length > 0 : true))
        .sort((a, b) => b.matchedTerms.length - a.matchedTerms.length || a.entry.card.name.localeCompare(b.entry.card.name))
        .slice(0, args.limit);

      return jsonText({
        pokemonTypes: args.pokemonTypes ?? "any",
        format: args.format,
        themeTerms: terms,
        matchCount: scored.length,
        cards: scored.map(({ entry, matchedTerms }) => ({
          quantityOwned: entry.quantity,
          matchedTerms,
          inDecks: entry.inDecks.map((d) => d.deckName),
          ...compactCard(entry.card),
        })),
      });
    }
  );

  server.tool(
    "get_card_details",
    "Get complete details for a Pokémon card by TCGdex ID (e.g. 'sv03.5-006') or card name: HP, types, stage, abilities, attacks, weaknesses, retreat, regulation mark, legalities, EUR Cardmarket & USD TCGplayer prices, all copies owned, and which decks use it.",
    {
      card: z.string().min(1).describe("Card name (e.g. 'Charizard ex', 'Ultra Ball') or TCGdex card ID (e.g. 'sv03.5-006')"),
    },
    async ({ card }) => {
      const detail = await getCardDetailWithOwnership(card);
      return jsonText({
        card: compactCard(detail.card),
        prices: detail.card.prices,
        variants: detail.card.variants,
        totalOwnedByName: detail.totalOwnedByName,
        ownedCopies: detail.ownedCopies.map((c) => ({
          collectionItemId: c.id,
          setId: c.card.setId,
          setCode: c.card.setCode.toUpperCase(),
          localId: c.card.localId,
          quantity: c.quantity,
          finish: c.finish,
          condition: c.condition,
          location: c.location,
          unitPriceEur: c.unitPrice.eur,
          notes: c.notes,
        })),
        inDecks: detail.inDecks,
      });
    }
  );

  server.tool(
    "search_tcgdex",
    "Search all Pokémon TCG cards on TCGdex (including cards the user does NOT own yet — great for suggesting staples, ACE SPECs, or deck upgrades). Returns Cardmarket EUR prices, format legalities, and how many copies the user already owns.",
    {
      query: z
        .string()
        .optional()
        .describe("Card name (e.g. 'Charizard ex', 'Iono'), TCGdex ID ('sv03.5-006'), or Set + Number ('OBF 125')"),
      category: cardCategorySchema.optional().describe("Optional filter: Pokemon, Trainer, or Energy"),
      types: pokemonTypeSchema.optional().describe("Optional Pokémon type filter (e.g. Fire, Water, Psychic)"),
      stage: z.string().optional().describe("Optional evolution stage (Basic, Stage1, Stage2, VMAX, VSTAR)"),
      trainerType: z.string().optional().describe("Optional trainer subtype (Item, Supporter, Stadium, Tool)"),
      setCode: z.string().optional().describe("Optional set code or TCGdex set ID (e.g. 'MEW', 'OBF', 'sv03.5')"),
      format: z.enum(["standard", "expanded", "glc"]).optional().describe("Filter results to cards legal in this format"),
      limit: z.number().int().min(1).max(30).optional().default(15),
    },
    async ({ query, category, types, stage, trainerType, setCode, format, limit }) => {
      const res = await searchTcgdexCards({
        query,
        category,
        types,
        stage,
        trainerType,
        setCode,
        format,
        page: 1,
        pageSize: limit,
      });

      const cardKeys = Array.from(new Set(res.cards.map((c) => c.cardKey)));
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

      return jsonText({
        totalCardsOnTcgdex: res.totalCards,
        returned: res.cards.length,
        cards: res.cards.map((c) => ({
          ownedQuantity: ownedMap.get(c.cardKey) ?? 0,
          ...compactCard(c),
        })),
      });
    }
  );

  server.tool(
    "list_decks",
    "List all decks in the user's PCG Vault, with format (Standard/Expanded/GLC/Casual), Pokémon types, Pokémon/Trainer/Energy counts, validation status, owned/missing counts, and EUR value.",
    {
      format: deckFormatSchema.optional().describe("Optional filter: standard, expanded, glc, or casual"),
    },
    async ({ format }) => {
      const items = await listDecks(format);
      return jsonText({ decks: items });
    }
  );

  server.tool(
    "get_deck",
    "Read a full Pokémon TCG deck by deckId: metadata, strategy notes, all cards with abilities/attacks/effects, ownership/missing status, Pokémon/Trainer/Energy counts, opening-hand Basic odds, attack cost curve, energy demand vs supply, EUR value, and format validation issues.",
    {
      deckId: z.string().uuid().describe("Deck UUID from list_decks"),
    },
    async ({ deckId }) => {
      const detail = await getDeckDetail(deckId);
      if (!detail) {
        return jsonText({ error: "Deck not found" });
      }
      return jsonText({
        id: detail.id,
        name: detail.name,
        format: detail.format,
        status: detail.status,
        description: detail.description,
        tags: detail.tags,
        validation: detail.validation,
        analytics: detail.analytics,
        cards: detail.cards.map((entry) => ({
          deckCardId: entry.id,
          board: entry.board,
          quantity: entry.quantity,
          deckRole: entry.category,
          notes: entry.notes,
          ownedQuantity: entry.ownedQuantity,
          missingQuantity: entry.missingQuantity,
          isSharedAcrossActiveDecks: entry.isSharedAcrossActiveDecks,
          unitPriceEur: entry.unitPrice.eur,
          ...compactCard(entry.card),
        })),
      });
    }
  );

  server.tool(
    "validate_deck",
    "Validate either an existing saved deck (by deckId) OR a proposed ad-hoc decklist against Standard (60 cards, 4-of, 1 ACE SPEC, 1 Radiant, >=1 Basic), Expanded, GLC (60-card mono-type singleton, no Rule Box/ACE SPEC), or Casual rules, plus check missing cards and estimated EUR cost.",
    {
      deckId: z.string().uuid().optional().describe("Existing deck ID to validate"),
      format: deckFormatSchema.optional().describe("Format for ad-hoc proposed card list"),
      cards: z
        .array(
          z.object({
            name: z.string().min(1).optional(),
            cardId: tcgdexCardIdSchema.optional(),
            setCode: z.string().optional(),
            localId: z.string().optional(),
            quantity: z.number().int().min(1).default(1),
            board: deckBoardSchema.default("mainboard"),
          })
        )
        .optional()
        .describe("Ad-hoc card list to validate if deckId is omitted"),
    },
    async ({ deckId, format, cards: proposedCards }) => {
      if (deckId) {
        const detail = await getDeckDetail(deckId);
        if (!detail) return jsonText({ error: "Deck not found" });
        const missing = detail.cards
          .filter((c) => c.board !== "maybeboard" && c.missingQuantity > 0)
          .map((c) => ({
            name: c.card.name,
            needed: c.quantity,
            owned: c.ownedQuantity,
            missing: c.missingQuantity,
            estimatedEur:
              c.unitPrice.eur !== null ? Number((c.unitPrice.eur * c.missingQuantity).toFixed(2)) : null,
          }));
        return jsonText({
          deckName: detail.name,
          validation: detail.validation,
          analytics: detail.analytics,
          missingFromCollection: missing,
        });
      }

      if (!format || !proposedCards || proposedCards.length === 0) {
        return jsonText({ error: "Provide either deckId or both format and cards[]" });
      }

      const result = await validateProposedDeck(format as DeckFormat, proposedCards);
      return jsonText(result);
    }
  );

  // ---------------------------------------------------------------------------
  // WRITE TOOLS (DECKS)
  // ---------------------------------------------------------------------------

  server.tool(
    "create_deck",
    "Create a new Pokémon TCG deck (Standard, Expanded, GLC, or Casual) with optional initial cards. Automatically prefers printings the user already owns when resolving card names.",
    {
      name: z.string().min(1).max(160),
      format: deckFormatSchema.default("standard"),
      description: z.string().max(10000).optional().default(""),
      tags: z.array(z.string().max(40)).optional().default([]),
      status: deckStatusSchema.optional().default("draft"),
      cards: z
        .array(
          z.object({
            name: z.string().min(1).optional(),
            cardId: tcgdexCardIdSchema.optional(),
            setCode: z.string().optional(),
            localId: z.string().optional(),
            quantity: z.number().int().min(1).max(60).default(1),
            board: deckBoardSchema.default("mainboard"),
            category: z.string().max(60).optional(),
            notes: z.string().max(500).optional(),
          })
        )
        .optional()
        .default([]),
    },
    async (args) => {
      const deck = await createDeck(args);
      return jsonText({
        created: true,
        deckId: deck.id,
        name: deck.name,
        format: deck.format,
        status: deck.status,
        cardCount: deck.analytics.totalPlayableCards,
        pokemonCount: deck.analytics.pokemonCount,
        trainerCount: deck.analytics.trainerCount,
        energyCount: deck.analytics.energyCount,
        ownedCardCount: deck.analytics.ownedCardCount,
        missingCardCount: deck.analytics.missingCardCount,
        totalValueEur: deck.analytics.totalValueEur,
        missingValueEur: deck.analytics.missingValueEur,
        validation: deck.validation,
      });
    }
  );

  server.tool(
    "update_deck_cards",
    "Add, update, or remove cards in an existing Pokémon deck. Set quantity=0 to remove a card from a specific board. Use role categories like 'Main Attacker', 'Support Pokémon', 'Draw / Consistency', 'Ball Search', 'Gust / Disruption', 'Energy Acceleration', 'ACE SPEC', 'Basic Energy'.",
    {
      deckId: z.string().uuid(),
      operations: z
        .array(
          z.object({
            name: z.string().min(1).optional(),
            cardId: tcgdexCardIdSchema.optional(),
            setCode: z.string().optional(),
            localId: z.string().optional(),
            quantity: z.number().int().min(0).max(60).describe("New total quantity on this board (0 removes the card)"),
            board: deckBoardSchema.default("mainboard"),
            category: z.string().max(60).nullable().optional(),
            notes: z.string().max(500).nullable().optional(),
          })
        )
        .min(1),
    },
    async ({ deckId, operations }) => {
      const { deck, failed } = await upsertDeckCards(deckId, operations);
      return jsonText({
        deckId: deck.id,
        name: deck.name,
        failed,
        cardCount: deck.analytics.totalPlayableCards,
        pokemonCount: deck.analytics.pokemonCount,
        trainerCount: deck.analytics.trainerCount,
        energyCount: deck.analytics.energyCount,
        ownedCardCount: deck.analytics.ownedCardCount,
        missingCardCount: deck.analytics.missingCardCount,
        totalValueEur: deck.analytics.totalValueEur,
        missingValueEur: deck.analytics.missingValueEur,
        validation: deck.validation,
      });
    }
  );

  server.tool(
    "update_deck_metadata",
    "Update a deck's name, format, strategy description/notes, tags, or status ('active', 'draft', 'archived').",
    {
      deckId: z.string().uuid(),
      name: z.string().min(1).max(160).optional(),
      format: deckFormatSchema.optional(),
      description: z.string().max(10000).optional(),
      tags: z.array(z.string().max(40)).optional(),
      status: deckStatusSchema.optional(),
    },
    async ({ deckId, ...updates }) => {
      const updated = await updateDeckMetadata(deckId, updates);
      if (!updated) return jsonText({ error: "Deck not found" });
      return jsonText({
        updated: true,
        deckId: updated.id,
        name: updated.name,
        format: updated.format,
        status: updated.status,
        tags: updated.tags,
        description: updated.description,
      });
    }
  );

  // ---------------------------------------------------------------------------
  // OPT-IN COLLECTION WRITE TOOL (Disabled by default)
  // ---------------------------------------------------------------------------
  if (config.mcpAllowCollectionWrite) {
    server.tool(
      "manage_collection",
      "Add, update, or remove physical Pokémon cards in the user's collection (enabled because MCP_ALLOW_COLLECTION_WRITE=true). Only use when the user explicitly asks to modify their owned inventory.",
      {
        action: z.enum(["add", "update", "remove"]),
        collectionItemId: z.string().uuid().optional().describe("Required for update/remove"),
        name: z.string().optional().describe("Card name (for add)"),
        cardId: tcgdexCardIdSchema.optional().describe("Exact TCGdex card ID (e.g. 'sv03.5-006')"),
        setCode: z.string().optional(),
        localId: z.string().optional(),
        quantity: z.number().int().min(0).max(999).optional().default(1),
        finish: finishSchema.optional().default("normal"),
        condition: conditionSchema.optional().default("NM"),
        language: z.string().optional().default("en"),
        location: z.string().optional().default("Unsorted"),
        notes: z.string().nullable().optional(),
      },
      async (args) => {
        if (args.action === "add") {
          const entry = await addCollectionItem({
            cardId: args.cardId,
            name: args.name,
            setCode: args.setCode,
            localId: args.localId,
            quantity: Math.max(1, args.quantity ?? 1),
            finish: args.finish,
            condition: args.condition,
            language: args.language,
            location: args.location,
            notes: args.notes,
          });
          return jsonText({ added: true, collectionItemId: entry.id, name: entry.card.name, quantity: entry.quantity });
        }
        if (args.action === "update") {
          if (!args.collectionItemId) return jsonText({ error: "collectionItemId required for update" });
          const updated = await updateCollectionItem(args.collectionItemId, {
            quantity: args.quantity,
            finish: args.finish,
            condition: args.condition,
            language: args.language,
            location: args.location,
            notes: args.notes,
          });
          return jsonText({ updated: Boolean(updated), item: updated });
        }
        if (!args.collectionItemId) return jsonText({ error: "collectionItemId required for remove" });
        const deleted = await deleteCollectionItem(args.collectionItemId);
        return jsonText({ deleted });
      }
    );
  }

  // ---------------------------------------------------------------------------
  // MCP RESOURCES
  // ---------------------------------------------------------------------------

  server.resource(
    "collection-summary",
    "pcg://collection/summary",
    {
      description: "Live overview of the user's Pokémon TCG card collection in EUR",
      mimeType: "application/json",
    },
    async (uri) => {
      const stats = await getDashboardStats();
      return {
        contents: [
          {
            uri: uri.href,
            mimeType: "application/json",
            text: JSON.stringify(stats, null, 2),
          },
        ],
      };
    }
  );

  server.resource(
    "decks-index",
    "pcg://decks",
    {
      description: "List of all decks in the PCG Vault",
      mimeType: "application/json",
    },
    async (uri) => {
      const items = await listDecks();
      return {
        contents: [
          {
            uri: uri.href,
            mimeType: "application/json",
            text: JSON.stringify(items, null, 2),
          },
        ],
      };
    }
  );

  server.resource(
    "deck-detail",
    new ResourceTemplate("pcg://decks/{deckId}", {
      list: async () => {
        const items = await listDecks();
        return {
          resources: items.map((d) => ({
            uri: `pcg://decks/${d.id}`,
            name: `${d.name} (${d.format})`,
            mimeType: "application/json",
          })),
        };
      },
    }),
    {
      description: "Detailed Pokémon decklist, validation status, analytics, and ownership info for a deck",
      mimeType: "application/json",
    },
    async (uri, variables) => {
      const deckId = String(variables.deckId);
      const detail = await getDeckDetail(deckId);
      return {
        contents: [
          {
            uri: uri.href,
            mimeType: "application/json",
            text: JSON.stringify(detail ?? { error: "Deck not found" }, null, 2),
          },
        ],
      };
    }
  );

  return server;
}

export function mcpAuthMiddleware(req: Request, res: Response, next: NextFunction): void {
  if (!config.mcpApiKey) {
    next();
    return;
  }
  const authHeader = req.headers.authorization ?? "";
  const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : "";
  if (token !== config.mcpApiKey) {
    res.status(401).json({
      jsonrpc: "2.0",
      error: { code: -32001, message: "Unauthorized: invalid or missing MCP Bearer token." },
      id: null,
    });
    return;
  }
  next();
}

export async function handleMcpPost(req: Request, res: Response): Promise<void> {
  const server = buildMcpServer();
  const transport = new StreamableHTTPServerTransport({
    sessionIdGenerator: undefined,
  });

  res.on("close", () => {
    void transport.close();
    void server.close();
  });

  try {
    await server.connect(transport);
    await transport.handleRequest(req, res, req.body);
  } catch (err) {
    console.error("MCP request error:", err);
    if (!res.headersSent) {
      res.status(500).json({
        jsonrpc: "2.0",
        error: { code: -32603, message: "Internal MCP server error" },
        id: null,
      });
    }
  }
}

export function handleMcpMethodNotAllowed(_req: Request, res: Response): void {
  res.status(405).json({
    jsonrpc: "2.0",
    error: {
      code: -32000,
      message: "Method not allowed. Use POST /mcp for stateless Streamable HTTP MCP requests.",
    },
    id: null,
  });
}
