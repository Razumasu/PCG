import type { Card, CardPrices, EffectivePrice, Finish, PokemonType } from "./types.js";

export const POKEMON_TYPES: PokemonType[] = [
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
];

export const POKEMON_TYPE_ABBR: Record<PokemonType, string> = {
  Grass: "G",
  Fire: "R",
  Water: "W",
  Lightning: "L",
  Psychic: "P",
  Fighting: "F",
  Darkness: "D",
  Metal: "M",
  Dragon: "N",
  Fairy: "Y",
  Colorless: "C",
};

export const FINISH_LABELS: Record<Finish, string> = {
  normal: "Normal",
  reverse_holo: "Reverse Holo",
  holo: "Holo",
  first_edition: "1st Edition",
  promo: "Promo",
};

export function normalizeCardKey(name: string): string {
  return name.trim().toLowerCase().replace(/\s+/g, " ");
}

export function isPokemonType(val: string): val is PokemonType {
  return (POKEMON_TYPES as string[]).includes(val);
}

export function normalizePokemonType(val?: string | null): PokemonType | null {
  if (!val) return null;
  const v = val.trim().toLowerCase();
  const map: Record<string, PokemonType> = {
    grass: "Grass",
    g: "Grass",
    fire: "Fire",
    r: "Fire",
    water: "Water",
    w: "Water",
    lightning: "Lightning",
    electric: "Lightning",
    l: "Lightning",
    psychic: "Psychic",
    p: "Psychic",
    fighting: "Fighting",
    f: "Fighting",
    darkness: "Darkness",
    dark: "Darkness",
    d: "Darkness",
    metal: "Metal",
    steel: "Metal",
    m: "Metal",
    dragon: "Dragon",
    n: "Dragon",
    fairy: "Fairy",
    y: "Fairy",
    colorless: "Colorless",
    c: "Colorless",
  };
  return map[v] ?? null;
}

export function isBasicEnergy(
  card: Pick<Card, "category" | "energyType" | "name">
): boolean {
  if (card.category !== "Energy") return false;
  if (card.energyType?.toLowerCase() === "normal") return true;
  const lower = card.name.toLowerCase();
  if (lower.startsWith("basic ") && lower.endsWith(" energy")) return true;
  return /^(grass|fire|water|lightning|psychic|fighting|darkness|metal|fairy)\s+energy$/i.test(
    card.name.trim()
  );
}

export function isBasicPokemon(
  card: Pick<Card, "category" | "stage">
): boolean {
  return card.category === "Pokemon" && (card.stage?.toLowerCase() === "basic" || !card.stage);
}

export function isAceSpec(
  card: Pick<Card, "rarity" | "trainerType" | "rulesText" | "effect">
): boolean {
  const rarity = (card.rarity ?? "").toLowerCase();
  const trainerType = (card.trainerType ?? "").toLowerCase();
  const text = `${card.effect ?? ""} ${card.rulesText ?? ""}`.toLowerCase();
  return (
    rarity.includes("ace spec") ||
    trainerType.includes("ace spec") ||
    text.includes("ace spec") ||
    text.includes("you can't have more than 1 ace spec card in your deck")
  );
}

export function isRadiantPokemon(
  card: Pick<Card, "category" | "name" | "rarity">
): boolean {
  if (card.category !== "Pokemon") return false;
  return (
    card.name.toLowerCase().startsWith("radiant ") ||
    (card.rarity ?? "").toLowerCase().includes("radiant")
  );
}

export function isPrismStar(card: Pick<Card, "name">): boolean {
  return card.name.includes("◇") || card.name.toLowerCase().includes("prism star");
}

export function hasRuleBox(
  card: Pick<Card, "category" | "name" | "stage" | "suffix" | "rarity" | "rulesText">
): boolean {
  if (card.category !== "Pokemon") return false;
  if (isRadiantPokemon(card) || isPrismStar(card)) return true;

  const suffix = (card.suffix ?? "").toLowerCase();
  if (["ex", "gx", "v", "legend", "sp"].includes(suffix)) return true;

  const stage = (card.stage ?? "").toLowerCase();
  if (["vmax", "vstar", "mega", "break", "v-union"].includes(stage)) return true;

  if (/\b(ex|gx|v|vmax|vstar|v-union|tag team|break|radiant)\b/i.test(card.name)) {
    // Avoid false positives on normal names like "Exegecute" (already avoided by \b) or "Unown V"
    if (/\b(ex|gx|vmax|vstar|v-union|break)\s*$/i.test(card.name)) return true;
    if (/\s+v$/i.test(card.name)) return true;
    if (/&/.test(card.name) && /\bgx\b/i.test(card.name)) return true;
  }

  return false;
}

export function getEnergyProvidedTypes(
  card: Pick<Card, "category" | "name" | "types" | "effect" | "rulesText">
): PokemonType[] {
  if (card.category !== "Energy") return [];
  const provided = new Set<PokemonType>();

  for (const t of card.types) {
    if (isPokemonType(t)) provided.add(t);
  }

  const lowerName = card.name.toLowerCase();
  for (const t of POKEMON_TYPES) {
    if (lowerName.includes(t.toLowerCase())) {
      provided.add(t);
    }
  }

  const text = `${card.effect ?? ""} ${card.rulesText ?? ""}`.toLowerCase();
  if (text.includes("every type of energy") || text.includes("any type of energy")) {
    for (const t of POKEMON_TYPES) {
      if (t !== "Colorless") provided.add(t);
    }
  } else {
    for (const t of POKEMON_TYPES) {
      if (text.includes(`${t.toLowerCase()} energy`)) {
        provided.add(t);
      }
    }
  }

  if (provided.size === 0) {
    provided.add("Colorless");
  }
  return Array.from(provided);
}

export function getDefaultFinishForCard(card: Pick<Card, "variants">): Finish {
  if (card.variants.normal) return "normal";
  if (card.variants.holo) return "holo";
  if (card.variants.reverse) return "reverse_holo";
  if (card.variants.firstEdition) return "first_edition";
  if (card.variants.wPromo) return "promo";
  return "normal";
}

function validPrice(value: number | null | undefined): number | null {
  if (value === null || value === undefined || Number.isNaN(value) || value <= 0) {
    return null;
  }
  return value;
}

export function getEffectivePrice(prices: CardPrices, finish: Finish = "normal"): EffectivePrice {
  let eur: number | null = null;
  let usdFallback: number | null = null;

  const eurBase = validPrice(prices.eur) ?? validPrice(prices.eurTrend) ?? validPrice(prices.eurLow);
  const eurHolo = validPrice(prices.eurHolo);
  const usdNormal = validPrice(prices.usd);
  const usdHolo = validPrice(prices.usdHolo);
  const usdReverse = validPrice(prices.usdReverse);
  const usdFirstEd = validPrice(prices.usdFirstEd);

  if (finish === "reverse_holo") {
    eur = eurHolo ?? eurBase;
    usdFallback = usdReverse ?? usdHolo ?? usdNormal;
  } else if (finish === "holo") {
    eur = eurHolo ?? eurBase;
    usdFallback = usdHolo ?? usdNormal ?? usdReverse;
  } else if (finish === "first_edition") {
    eur = eurHolo ?? eurBase;
    usdFallback = usdFirstEd ?? usdHolo ?? usdNormal;
  } else {
    // normal or promo
    eur = eurBase ?? eurHolo;
    usdFallback = usdNormal ?? usdHolo ?? usdReverse;
  }

  if (eur !== null) {
    return {
      eur,
      usdFallback,
      displayCurrency: "EUR",
      displayAmount: eur,
    };
  }
  if (usdFallback !== null) {
    return {
      eur: null,
      usdFallback,
      displayCurrency: "USD",
      displayAmount: usdFallback,
    };
  }
  return {
    eur: null,
    usdFallback: null,
    displayCurrency: null,
    displayAmount: null,
  };
}

export function formatPrice(price: EffectivePrice): string {
  if (price.displayAmount === null || price.displayCurrency === null) {
    return "N/A";
  }
  if (price.displayCurrency === "EUR") {
    return `€${price.displayAmount.toFixed(2)}`;
  }
  return `$${price.displayAmount.toFixed(2)} (USD)`;
}

export function formatEur(amount: number | null | undefined): string {
  if (amount === null || amount === undefined || Number.isNaN(amount)) {
    return "€0.00";
  }
  return `€${amount.toFixed(2)}`;
}

/**
 * Hypergeometric probability (%) of drawing at least 1 Basic Pokémon in a 7-card opening hand.
 */
export function calculateOpeningHandBasicOdds(deckSize: number, basicCount: number, handSize = 7): number {
  if (deckSize <= 0 || basicCount <= 0) return 0;
  const nonBasics = deckSize - basicCount;
  if (nonBasics < handSize) return 100;

  let probNoBasic = 1;
  for (let i = 0; i < handSize; i++) {
    probNoBasic *= (nonBasics - i) / (deckSize - i);
  }
  return Number(((1 - probNoBasic) * 100).toFixed(1));
}
