import type {
  Card,
  CardCategory,
  CollectionEntry,
  Condition,
  DashboardStats,
  DeckBoard,
  DeckDetail,
  DeckFormat,
  DeckStatus,
  DeckSummary,
  Finish,
  PokemonType,
  SyncRunInfo,
  TypeFilterMode,
} from "@pcg/shared";

export interface TcgdexSearchCard extends Card {
  ownedQuantity: number;
}

export interface CollectionSearchResponse {
  items: CollectionEntry[];
  total: number;
  totalQuantity: number;
  totalValueEur: number;
  page: number;
  pageSize: number;
}

export interface CollectionFacets {
  locations: Array<{ name: string; count: number }>;
  sets: Array<{ setId: string; setCode: string; setName: string; count: number }>;
  rarities: Array<{ name: string; count: number }>;
}

export interface SettingsInfo {
  currency: string;
  tcgdexLang: string;
  priceSyncCron: string;
  mcp: {
    endpointPath: string;
    transport: string;
    authRequired: boolean;
    allowCollectionWrite: boolean;
    tools: string[];
  };
  imageCache: {
    directory: string;
    fileCount: number;
    totalBytes: number;
  };
  recentSyncs: SyncRunInfo[];
}

async function request<T>(url: string, options: RequestInit = {}): Promise<T> {
  const res = await fetch(url, {
    ...options,
    headers: {
      ...(options.body ? { "Content-Type": "application/json" } : {}),
      ...(options.headers ?? {}),
    },
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({ error: res.statusText }));
    throw new Error(body.error ?? `Request failed (${res.status})`);
  }
  return (await res.json()) as T;
}

export function getCardImageUrl(cardId: string, size: "low" | "high" = "high"): string {
  return `/api/images/${encodeURIComponent(cardId)}/${size}`;
}

export const api = {
  getDashboard(): Promise<DashboardStats> {
    return request("/api/dashboard");
  },

  searchCollection(params: {
    q?: string;
    rulesText?: string;
    category?: CardCategory;
    types?: PokemonType[];
    typeMode?: TypeFilterMode;
    stage?: string;
    trainerType?: string;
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
    sortBy?: string;
    sortDir?: "asc" | "desc";
    page?: number;
    pageSize?: number;
  }): Promise<CollectionSearchResponse> {
    const qs = new URLSearchParams();
    for (const [key, val] of Object.entries(params)) {
      if (val === undefined || val === "" || val === null) continue;
      if (Array.isArray(val)) {
        if (val.length > 0) qs.set(key, val.join(","));
      } else {
        qs.set(key, String(val));
      }
    }
    return request(`/api/collection?${qs.toString()}`);
  },

  getCollectionFacets(): Promise<CollectionFacets> {
    return request("/api/collection/facets");
  },

  addToCollection(payload: {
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
    return request("/api/collection", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },

  updateCollectionItem(
    id: string,
    payload: {
      quantity?: number;
      finish?: Finish;
      condition?: Condition;
      language?: string;
      location?: string;
      purchasePriceEur?: number | null;
      notes?: string | null;
    }
  ): Promise<CollectionEntry | { deleted: true }> {
    return request(`/api/collection/${encodeURIComponent(id)}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    });
  },

  deleteCollectionItem(id: string): Promise<{ deleted: true }> {
    return request(`/api/collection/${encodeURIComponent(id)}`, { method: "DELETE" });
  },

  bulkImportCollection(payload: {
    input: string;
    defaultLocation: string;
    defaultCondition: Condition;
    defaultLanguage: string;
  }): Promise<{
    importedRows: number;
    totalQuantityAdded: number;
    failedRows: Array<{ lineNumber: number; raw: string; reason: string }>;
  }> {
    return request("/api/collection/import", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },

  searchTcgdex(params: {
    q?: string;
    category?: CardCategory;
    types?: PokemonType;
    stage?: string;
    trainerType?: string;
    setCode?: string;
    format?: "standard" | "expanded" | "glc";
    page?: number;
    pageSize?: number;
  }): Promise<{ cards: TcgdexSearchCard[]; totalCards: number; hasMore: boolean }> {
    const qs = new URLSearchParams();
    for (const [k, v] of Object.entries(params)) {
      if (v !== undefined && v !== "") qs.set(k, String(v));
    }
    return request(`/api/cards/search?${qs.toString()}`);
  },

  getCardPrintings(name: string): Promise<{ printings: Card[] }> {
    return request(`/api/cards/printings?name=${encodeURIComponent(name)}`);
  },

  getCardDetail(idOrName: string): Promise<{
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
    return request(`/api/cards/${encodeURIComponent(idOrName)}`);
  },

  listDecks(format?: DeckFormat): Promise<{ decks: DeckSummary[] }> {
    const qs = format ? `?format=${encodeURIComponent(format)}` : "";
    return request(`/api/decks${qs}`);
  },

  createDeck(payload: {
    name: string;
    format: DeckFormat;
    description?: string;
    tags?: string[];
    status?: DeckStatus;
    cards?: Array<{
      cardId?: string;
      name?: string;
      quantity: number;
      board: DeckBoard;
      category?: string;
    }>;
  }): Promise<DeckDetail> {
    return request("/api/decks", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },

  getDeck(id: string): Promise<DeckDetail> {
    return request(`/api/decks/${encodeURIComponent(id)}`);
  },

  updateDeckMetadata(
    id: string,
    payload: {
      name?: string;
      format?: DeckFormat;
      description?: string;
      tags?: string[];
      status?: DeckStatus;
      coverCardId?: string | null;
    }
  ): Promise<DeckDetail> {
    return request(`/api/decks/${encodeURIComponent(id)}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    });
  },

  deleteDeck(id: string): Promise<{ deleted: true }> {
    return request(`/api/decks/${encodeURIComponent(id)}`, { method: "DELETE" });
  },

  upsertDeckCards(
    deckId: string,
    cards: Array<{
      cardId?: string;
      name?: string;
      quantity: number;
      board: DeckBoard;
      category?: string | null;
      notes?: string | null;
    }>
  ): Promise<{ deck: DeckDetail; failed: Array<{ card: string; reason: string }> }> {
    return request(`/api/decks/${encodeURIComponent(deckId)}/cards`, {
      method: "POST",
      body: JSON.stringify({ cards }),
    });
  },

  updateDeckCard(
    deckId: string,
    deckCardId: string,
    payload: {
      quantity?: number;
      board?: DeckBoard;
      category?: string | null;
      notes?: string | null;
    }
  ): Promise<DeckDetail> {
    return request(`/api/decks/${encodeURIComponent(deckId)}/cards/${encodeURIComponent(deckCardId)}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    });
  },

  removeDeckCard(deckId: string, deckCardId: string): Promise<DeckDetail> {
    return request(`/api/decks/${encodeURIComponent(deckId)}/cards/${encodeURIComponent(deckCardId)}`, {
      method: "DELETE",
    });
  },

  importDecklist(
    deckId: string,
    input: string
  ): Promise<{
    deck: DeckDetail;
    importedCount: number;
    failedRows: Array<{ lineNumber: number; raw: string; reason: string }>;
  }> {
    return request(`/api/decks/${encodeURIComponent(deckId)}/import`, {
      method: "POST",
      body: JSON.stringify({ input }),
    });
  },

  refreshPrices(): Promise<SyncRunInfo> {
    return request("/api/prices/refresh", { method: "POST" });
  },

  getSettings(): Promise<SettingsInfo> {
    return request("/api/settings");
  },
};
