import { describe, expect, it } from "vitest";
import {
  calculateOpeningHandBasicOdds,
  getEffectivePrice,
  normalizeCardKey,
  parseImportInput,
  validateDeck,
  type ValidationCardInput,
} from "./index.js";

function makeCard(
  overrides: Partial<ValidationCardInput["card"]> & { id: string; name: string }
): ValidationCardInput["card"] {
  return {
    cardKey: normalizeCardKey(overrides.name),
    category: "Pokemon",
    types: ["Fire"],
    stage: "Basic",
    suffix: null,
    trainerType: null,
    energyType: null,
    rarity: "Common",
    rulesText: null,
    effect: null,
    legalities: { standard: "legal", expanded: "legal" },
    ...overrides,
  };
}

describe("Pokémon TCG Deck Validator", () => {
  it("validates a legal 60-card Standard deck with unlimited Basic Energy", () => {
    const entries: ValidationCardInput[] = [
      { card: makeCard({ id: "sv03.5-004", name: "Charmander", stage: "Basic" }), quantity: 4, board: "mainboard" },
      { card: makeCard({ id: "sv03-125", name: "Charizard ex", stage: "Stage2", suffix: "ex", rarity: "Double rare" }), quantity: 3, board: "mainboard" },
      {
        card: makeCard({
          id: "sv05-157",
          name: "Prime Catcher",
          category: "Trainer",
          types: [],
          stage: null,
          trainerType: "Item",
          rarity: "ACE SPEC Rare",
        }),
        quantity: 1,
        board: "mainboard",
      },
      {
        card: makeCard({
          id: "sv01-196",
          name: "Ultra Ball",
          category: "Trainer",
          types: [],
          stage: null,
          trainerType: "Item",
        }),
        quantity: 4,
        board: "mainboard",
      },
      {
        card: makeCard({
          id: "sv02-185",
          name: "Iono",
          category: "Trainer",
          types: [],
          stage: null,
          trainerType: "Supporter",
        }),
        quantity: 4,
        board: "mainboard",
      },
      {
        card: makeCard({
          id: "sve-002",
          name: "Basic Fire Energy",
          category: "Energy",
          types: ["Fire"],
          stage: null,
          energyType: "Normal",
        }),
        quantity: 44,
        board: "mainboard",
      },
    ];

    const res = validateDeck("standard", entries);
    expect(res.valid).toBe(true);
    expect(res.issues.filter((i) => i.severity === "error")).toHaveLength(0);
    expect(res.pokemonTypes).toEqual(["Fire"]);
  });

  it("enforces 4-copy limit across printings and 1 ACE SPEC limit", () => {
    const entries: ValidationCardInput[] = [
      { card: makeCard({ id: "sv03.5-004", name: "Charmander" }), quantity: 4, board: "mainboard" },
      {
        card: makeCard({ id: "sv01-196", name: "Ultra Ball", category: "Trainer", types: [], stage: null }),
        quantity: 3,
        board: "mainboard",
      },
      {
        card: makeCard({ id: "sv04.5-091", name: "Ultra Ball", category: "Trainer", types: [], stage: null }),
        quantity: 2,
        board: "mainboard",
      },
      {
        card: makeCard({ id: "sv05-157", name: "Prime Catcher", category: "Trainer", types: [], stage: null, rarity: "ACE SPEC Rare" }),
        quantity: 1,
        board: "mainboard",
      },
      {
        card: makeCard({ id: "sv06-163", name: "Unfair Stamp", category: "Trainer", types: [], stage: null, rarity: "ACE SPEC Rare" }),
        quantity: 1,
        board: "mainboard",
      },
      {
        card: makeCard({ id: "sve-002", name: "Basic Fire Energy", category: "Energy", types: ["Fire"], stage: null, energyType: "Normal" }),
        quantity: 49,
        board: "mainboard",
      },
    ];

    const res = validateDeck("standard", entries);
    expect(res.valid).toBe(false);
    expect(res.issues.some((i) => i.code === "COPY_LIMIT")).toBe(true);
    expect(res.issues.some((i) => i.code === "ACE_SPEC_LIMIT")).toBe(true);
  });

  it("enforces GLC mono-type, singleton, and no Rule Box rules", () => {
    const entries: ValidationCardInput[] = [
      { card: makeCard({ id: "sv03.5-004", name: "Charmander", types: ["Fire"] }), quantity: 2, board: "mainboard" },
      { card: makeCard({ id: "sv03.5-007", name: "Squirtle", types: ["Water"] }), quantity: 1, board: "mainboard" },
      { card: makeCard({ id: "sv03-125", name: "Charizard ex", types: ["Fire"], stage: "Stage2", suffix: "ex" }), quantity: 1, board: "mainboard" },
      { card: makeCard({ id: "sve-002", name: "Basic Fire Energy", category: "Energy", types: ["Fire"], stage: null, energyType: "Normal" }), quantity: 56, board: "mainboard" },
    ];

    const res = validateDeck("glc", entries);
    expect(res.valid).toBe(false);
    expect(res.issues.some((i) => i.code === "COPY_LIMIT")).toBe(true);
    expect(res.issues.some((i) => i.code === "GLC_MONO_TYPE")).toBe(true);
    expect(res.issues.some((i) => i.code === "GLC_RULE_BOX")).toBe(true);
  });
});

describe("PTCGL & CSV Import Parser", () => {
  it("parses official PTCGL / Limitless decklist syntax", () => {
    const input = `
Pokémon: 9
4 Charmander MEW 4
2 Charmeleon PAF 8
3 Charizard ex OBF 125

Trainer: 5
4 Ultra Ball SVI 196
1 Prime Catcher TEF 157

Energy: 6
6 Basic {R} Energy Energy 10

Total Cards: 20
`;
    const rows = parseImportInput(input);
    expect(rows).toHaveLength(6);
    expect(rows[0]).toMatchObject({ name: "Charmander", quantity: 4, setCode: "mew", localId: "4" });
    expect(rows[2]).toMatchObject({ name: "Charizard ex", quantity: 3, setCode: "obf", localId: "125" });
    expect(rows[5]).toMatchObject({ name: "Basic Fire Energy", quantity: 6 });
  });

  it("parses finish tags and CSV imports", () => {
    const csv = `Name,Set Code,Collector Number,Finish,Quantity,Condition,Location
Charizard ex,sv03.5,006,Holo,1,NM,Trade Binder
Ultra Ball,sv01,196,Reverse Holo,4,LP,Playables Box`;
    const rows = parseImportInput(csv);
    expect(rows).toHaveLength(2);
    expect(rows[0]).toMatchObject({
      name: "Charizard ex",
      setCode: "sv03.5",
      localId: "006",
      finish: "holo",
      quantity: 1,
      location: "Trade Binder",
    });
    expect(rows[1]).toMatchObject({
      name: "Ultra Ball",
      finish: "reverse_holo",
      quantity: 4,
      condition: "LP",
    });
  });
});

describe("Pricing & Opening Hand Odds", () => {
  it("falls back cleanly from zero holo price to base EUR price", () => {
    const price = getEffectivePrice(
      {
        eur: 7.53,
        eurHolo: null,
        eurLow: 3,
        eurTrend: 7.53,
        usd: null,
        usdHolo: 8.2,
        usdReverse: null,
        usdFirstEd: null,
      },
      "holo"
    );
    expect(price.eur).toBe(7.53);
    expect(price.displayCurrency).toBe("EUR");
  });

  it("computes accurate hypergeometric Basic Pokemon opening hand odds", () => {
    // 60-card deck with 12 Basics: P(>=1 in 7) = 1 - C(48,7)/C(60,7) = 80.9%
    const odds = calculateOpeningHandBasicOdds(60, 12);
    expect(odds).toBeCloseTo(80.9, 1);
  });
});
