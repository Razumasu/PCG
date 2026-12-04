import {
  hasRuleBox,
  isAceSpec,
  isBasicEnergy,
  isBasicPokemon,
  isPrismStar,
  isRadiantPokemon,
} from "./pokemon.js";
import type {
  Card,
  DeckBoard,
  DeckFormat,
  DeckValidationIssue,
  DeckValidationResult,
  PokemonType,
} from "./types.js";

export interface ValidationCardInput {
  card: Pick<
    Card,
    | "id"
    | "cardKey"
    | "name"
    | "category"
    | "types"
    | "stage"
    | "suffix"
    | "trainerType"
    | "energyType"
    | "rarity"
    | "rulesText"
    | "effect"
    | "legalities"
  >;
  quantity: number;
  board: DeckBoard;
}

export function validateDeck(
  format: DeckFormat,
  entries: ValidationCardInput[]
): DeckValidationResult {
  const issues: DeckValidationIssue[] = [];
  const mainboard = entries.filter((e) => e.board === "mainboard");
  const mainboardCount = mainboard.reduce((sum, e) => sum + e.quantity, 0);

  // Derive Pokémon types present in mainboard
  const typeSet = new Set<PokemonType>();
  for (const entry of mainboard) {
    if (entry.card.category === "Pokemon") {
      for (const t of entry.card.types) {
        typeSet.add(t);
      }
    }
  }
  const pokemonTypes = Array.from(typeSet);

  const basicPokemonCount = mainboard
    .filter((e) => isBasicPokemon(e.card))
    .reduce((sum, e) => sum + e.quantity, 0);

  if (format === "casual") {
    if (mainboardCount === 0) {
      issues.push({
        severity: "warning",
        code: "EMPTY_DECK",
        message: "Deck currently has no cards in the main deck.",
      });
    } else if (basicPokemonCount === 0) {
      issues.push({
        severity: "warning",
        code: "NO_BASIC_POKEMON",
        message: "Deck has no Basic Pokémon (required to start a game).",
      });
    }
    return {
      valid: true,
      format,
      pokemonTypes,
      issues,
    };
  }

  const formatLabel =
    format === "standard"
      ? "Standard"
      : format === "expanded"
        ? "Expanded"
        : "Gym Leader Challenge (GLC)";

  // 1. Exact 60-card deck size
  if (mainboardCount !== 60) {
    issues.push({
      severity: "error",
      code: "DECK_SIZE",
      message: `${formatLabel} decks must contain exactly 60 cards; currently ${mainboardCount}.`,
    });
  }

  // 2. Must contain at least 1 Basic Pokémon
  if (basicPokemonCount === 0) {
    issues.push({
      severity: "error",
      code: "NO_BASIC_POKEMON",
      message: "Pokémon TCG decks must include at least 1 Basic Pokémon.",
    });
  }

  // 3. Copy limits, special card limits (ACE SPEC / Radiant / Prism Star), and format legality
  const countsByKey = new Map<string, { total: number; sample: ValidationCardInput["card"] }>();
  let aceSpecCount = 0;
  let radiantCount = 0;

  for (const entry of mainboard) {
    const existing = countsByKey.get(entry.card.cardKey);
    if (existing) {
      existing.total += entry.quantity;
    } else {
      countsByKey.set(entry.card.cardKey, { total: entry.quantity, sample: entry.card });
    }

    if (isAceSpec(entry.card)) {
      aceSpecCount += entry.quantity;
    }
    if (isRadiantPokemon(entry.card)) {
      radiantCount += entry.quantity;
    }

    // Legality check
    const legalityKey = format === "glc" ? "expanded" : format;
    const legality = entry.card.legalities?.[legalityKey];
    if (legality && legality !== "legal") {
      issues.push({
        severity: "error",
        code: "FORMAT_ILLEGAL",
        message: `"${entry.card.name}" is not legal in ${formatLabel}.`,
        cardId: entry.card.id,
        cardName: entry.card.name,
      });
    }

    // GLC-specific card bans
    if (format === "glc") {
      if (hasRuleBox(entry.card)) {
        issues.push({
          severity: "error",
          code: "GLC_RULE_BOX",
          message: `"${entry.card.name}" has a Rule Box (ex/EX/GX/V/Radiant/etc.), which is banned in GLC.`,
          cardId: entry.card.id,
          cardName: entry.card.name,
        });
      }
      if (isAceSpec(entry.card)) {
        issues.push({
          severity: "error",
          code: "GLC_ACE_SPEC",
          message: `"${entry.card.name}" is an ACE SPEC card, which is banned in GLC.`,
          cardId: entry.card.id,
          cardName: entry.card.name,
        });
      }
    }
  }

  // Copy limits per card name
  for (const { total, sample } of countsByKey.values()) {
    if (isBasicEnergy(sample)) continue;

    if (isPrismStar(sample) && total > 1) {
      issues.push({
        severity: "error",
        code: "PRISM_STAR_LIMIT",
        message: `"${sample.name}" is a Prism Star card (max 1 copy per name; found ${total}).`,
        cardId: sample.id,
        cardName: sample.name,
      });
      continue;
    }

    const maxCopies = format === "glc" ? 1 : 4;
    if (total > maxCopies) {
      issues.push({
        severity: "error",
        code: "COPY_LIMIT",
        message: `"${sample.name}" has ${total} copies (${formatLabel} allows max ${maxCopies}).`,
        cardId: sample.id,
        cardName: sample.name,
      });
    }
  }

  // ACE SPEC global 1-per-deck limit (Standard & Expanded)
  if (format !== "glc" && aceSpecCount > 1) {
    issues.push({
      severity: "error",
      code: "ACE_SPEC_LIMIT",
      message: `A deck may include at most 1 ACE SPEC card total; currently ${aceSpecCount}.`,
    });
  }

  // Radiant Pokémon global 1-per-deck limit (Standard & Expanded)
  if (format !== "glc" && radiantCount > 1) {
    issues.push({
      severity: "error",
      code: "RADIANT_LIMIT",
      message: `A deck may include at most 1 Radiant Pokémon total; currently ${radiantCount}.`,
    });
  }

  // GLC Mono-Type Rule: every Pokémon in the deck must share at least one common type
  if (format === "glc") {
    const pokemonEntries = mainboard.filter((e) => e.card.category === "Pokemon" && e.card.types.length > 0);
    if (pokemonEntries.length > 0) {
      const candidateTypes = new Set<PokemonType>(pokemonEntries[0].card.types);
      for (const entry of pokemonEntries.slice(1)) {
        for (const t of Array.from(candidateTypes)) {
          if (!entry.card.types.includes(t)) {
            candidateTypes.delete(t);
          }
        }
      }
      if (candidateTypes.size === 0) {
        issues.push({
          severity: "error",
          code: "GLC_MONO_TYPE",
          message: `GLC decks must be mono-type; found incompatible Pokémon types [${pokemonTypes.join(", ")}].`,
        });
      }
    }
  }

  // Helpful consistency warning if very few Basic Pokémon
  if (mainboardCount === 60 && basicPokemonCount > 0 && basicPokemonCount < 4) {
    issues.push({
      severity: "warning",
      code: "LOW_BASIC_COUNT",
      message: `Only ${basicPokemonCount} Basic Pokémon in deck — high mulligan risk.`,
    });
  }

  const hasErrors = issues.some((i) => i.severity === "error");
  return {
    valid: !hasErrors,
    format,
    pokemonTypes,
    issues,
  };
}
