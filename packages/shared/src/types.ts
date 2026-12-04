export type PokemonType =
  | "Grass"
  | "Fire"
  | "Water"
  | "Lightning"
  | "Psychic"
  | "Fighting"
  | "Darkness"
  | "Metal"
  | "Dragon"
  | "Fairy"
  | "Colorless";

export type CardCategory = "Pokemon" | "Trainer" | "Energy";
export type TypeFilterMode = "includes" | "exact" | "subset";
export type Finish = "normal" | "reverse_holo" | "holo" | "first_edition" | "promo";
export type Condition = "NM" | "LP" | "MP" | "HP" | "DMG";
export type DeckFormat = "standard" | "expanded" | "glc" | "casual";
export type DeckStatus = "active" | "draft" | "archived";
export type DeckBoard = "mainboard" | "sideboard" | "maybeboard";

export interface CardImageUris {
  low?: string;
  high?: string;
  base?: string;
}

export interface CardAbility {
  type: string;
  name: string;
  effect: string;
}

export interface CardAttack {
  cost: string[];
  name: string;
  effect?: string | null;
  damage?: string | null;
}

export interface CardTypeValue {
  type: string;
  value?: string | null;
}

export interface CardVariants {
  normal: boolean;
  reverse: boolean;
  holo: boolean;
  firstEdition: boolean;
  wPromo: boolean;
}

export interface CardPrices {
  eur: number | null;
  eurHolo: number | null;
  eurLow: number | null;
  eurTrend: number | null;
  usd: number | null;
  usdHolo: number | null;
  usdReverse: number | null;
  usdFirstEd: number | null;
}

export type CardLegalities = Record<string, string>;

export interface Card {
  id: string; // TCGdex card ID (e.g. "sv03.5-006")
  cardKey: string; // Normalized card name key for ownership & 4-copy rules
  name: string;
  setId: string; // TCGdex set ID (e.g. "sv03.5")
  setCode: string; // Official set code or lowercase setId (e.g. "mew" / "sv03.5")
  setName: string;
  seriesName: string | null;
  localId: string; // Collector number (e.g. "006")
  lang: string;
  category: CardCategory;
  types: PokemonType[];
  hp: number | null;
  stage: string | null;
  suffix: string | null;
  evolveFrom: string | null;
  trainerType: string | null;
  energyType: string | null;
  rarity: string;
  regulationMark: string | null;
  illustrator: string | null;
  dexIds: number[];
  abilities: CardAbility[];
  attacks: CardAttack[];
  weaknesses: CardTypeValue[];
  resistances: CardTypeValue[];
  retreat: number | null;
  effect: string | null;
  description: string | null;
  rulesText: string | null;
  variants: CardVariants;
  legalities: CardLegalities;
  releasedAt: string | null;
  imageUris: CardImageUris | null;
  prices: CardPrices;
  cardmarketId: number | null;
  tcgplayerId: number | null;
  tcgdexUri: string | null;
  priceUpdatedAt: string | null;
}

export interface EffectivePrice {
  eur: number | null;
  usdFallback: number | null;
  displayCurrency: "EUR" | "USD" | null;
  displayAmount: number | null;
}

export interface CollectionItem {
  id: string;
  cardId: string;
  quantity: number;
  finish: Finish;
  condition: Condition;
  language: string;
  location: string;
  purchasePriceEur: number | null;
  notes: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface CollectionEntry extends CollectionItem {
  card: Card;
  unitPrice: EffectivePrice;
  totalEur: number | null;
  inDecks: Array<{
    deckId: string;
    deckName: string;
    format: DeckFormat;
    status: DeckStatus;
    quantity: number;
    board: DeckBoard;
  }>;
}

export interface DeckSummary {
  id: string;
  name: string;
  format: DeckFormat;
  description: string;
  tags: string[];
  status: DeckStatus;
  coverCardId: string | null;
  coverImageUrl: string | null;
  pokemonTypes: PokemonType[];
  cardCount: number;
  pokemonCount: number;
  trainerCount: number;
  energyCount: number;
  sideboardCount: number;
  maybeboardCount: number;
  ownedCardCount: number;
  missingCardCount: number;
  totalValueEur: number;
  missingValueEur: number;
  isValid: boolean;
  errorCount: number;
  warningCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface DeckCardEntry {
  id: string;
  deckId: string;
  cardId: string;
  quantity: number;
  board: DeckBoard;
  category: string | null;
  notes: string | null;
  card: Card;
  ownedQuantity: number;
  exactPrintingOwnedQuantity: number;
  missingQuantity: number;
  activeDeckAllocationTotal: number;
  isSharedAcrossActiveDecks: boolean;
  unitPrice: EffectivePrice;
  lineValueEur: number | null;
}

export interface DeckValidationIssue {
  severity: "error" | "warning";
  code: string;
  message: string;
  cardId?: string;
  cardName?: string;
}

export interface DeckValidationResult {
  valid: boolean;
  format: DeckFormat;
  pokemonTypes: PokemonType[];
  issues: DeckValidationIssue[];
}

export interface DeckAnalytics {
  totalPlayableCards: number;
  mainboardCount: number;
  sideboardCount: number;
  maybeboardCount: number;
  pokemonCount: number;
  trainerCount: number;
  energyCount: number;
  basicPokemonCount: number;
  openingHandBasicOdds: number; // 0-100 percentage
  averageHp: number;
  averageRetreatCost: number;
  attackCostCurve: Array<{ bucket: string; count: number }>;
  energyDemand: Record<PokemonType, number>;
  energySupply: Record<PokemonType, number>;
  stageBreakdown: Array<{ stage: string; count: number }>;
  trainerTypeBreakdown: Array<{ trainerType: string; count: number }>;
  typeBreakdown: Array<{ type: string; count: number }>;
  categoryBreakdown: Array<{ category: string; count: number }>;
  totalValueEur: number;
  ownedValueEur: number;
  missingValueEur: number;
  ownedCardCount: number;
  missingCardCount: number;
  sharedCardCount: number;
}

export interface DeckDetail {
  id: string;
  name: string;
  format: DeckFormat;
  description: string;
  tags: string[];
  status: DeckStatus;
  coverCardId: string | null;
  createdAt: string;
  updatedAt: string;
  cards: DeckCardEntry[];
  validation: DeckValidationResult;
  analytics: DeckAnalytics;
}

export interface PriceHistoryPoint {
  date: string;
  totalValueEur: number;
  pricedCards: number;
}

export interface SyncRunInfo {
  id: string;
  kind: string;
  status: "running" | "completed" | "failed";
  cardsUpdated: number;
  errorMessage: string | null;
  startedAt: string;
  finishedAt: string | null;
}

export interface DashboardStats {
  totalCards: number;
  uniqueCards: number;
  uniquePrintings: number;
  totalValueEur: number;
  unpricedEurCards: number;
  deckCount: number;
  activeDeckCount: number;
  categoryBreakdown: Array<{ category: CardCategory; count: number }>;
  typeBreakdown: Array<{ type: PokemonType; count: number }>;
  rarityBreakdown: Array<{ rarity: string; count: number }>;
  formatLegalityBreakdown: Array<{ format: string; count: number }>;
  topValuableCards: Array<{
    collectionItemId: string;
    cardId: string;
    name: string;
    setCode: string;
    localId: string;
    finish: Finish;
    quantity: number;
    unitPriceEur: number;
    totalValueEur: number;
  }>;
  recentAdditions: CollectionEntry[];
  valueHistory: PriceHistoryPoint[];
  lastPriceSync: SyncRunInfo | null;
}

export interface ParsedImportRow {
  lineNumber: number;
  raw: string;
  name: string;
  quantity: number;
  setCode?: string;
  localId?: string;
  finish?: Finish;
  condition?: Condition;
  language?: string;
  location?: string;
  board?: DeckBoard;
  purchasePriceEur?: number;
}
