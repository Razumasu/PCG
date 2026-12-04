import { describe, expect, it } from "vitest";
import { normalizeTcgdexCard } from "./services/tcgdex.js";
import { buildMcpServer } from "./mcp/server.js";

describe("server unit checks", () => {
  it("normalizes TCGdex Pokémon card with Cardmarket EUR and TCGplayer USD pricing", () => {
    const card = normalizeTcgdexCard({
      id: "sv03.5-006",
      localId: "006",
      name: "Charizard ex",
      category: "Pokemon",
      image: "https://assets.tcgdex.net/en/sv/sv03.5/006",
      illustrator: "PLANETA Mochizuki",
      rarity: "Double rare",
      set: {
        id: "sv03.5",
        name: "151",
        abbreviation: { official: "MEW" },
      },
      variants: {
        normal: false,
        reverse: false,
        holo: true,
        firstEdition: false,
        wPromo: false,
      },
      dexId: [6],
      hp: 330,
      types: ["Fire"],
      evolveFrom: "Charmeleon",
      stage: "Stage2",
      suffix: "ex",
      attacks: [
        {
          cost: ["Fire"],
          name: "Brave Wing",
          effect: "If this Pokémon has any damage counters on it, this attack does 100 more damage.",
          damage: "60+",
        },
        {
          cost: ["Fire", "Fire", "Fire", "Fire"],
          name: "Explosive Vortex",
          effect: "Discard 3 Energy from this Pokémon.",
          damage: 330,
        },
      ],
      weaknesses: [{ type: "Water", value: "×2" }],
      retreat: 2,
      regulationMark: "G",
      legal: { standard: false, expanded: true },
      pricing: {
        cardmarket: {
          unit: "EUR",
          idProduct: 733601,
          avg: 8.13,
          low: 3,
          trend: 7.53,
          "trend-holo": 0,
          "avg-holo": null,
        },
        tcgplayer: {
          unit: "USD",
          holofoil: {
            productId: 516672,
            marketPrice: 6.45,
          },
        },
      },
    });

    expect(card.id).toBe("sv03.5-006");
    expect(card.cardKey).toBe("charizard ex");
    expect(card.setCode).toBe("mew");
    expect(card.types).toEqual(["Fire"]);
    expect(card.hp).toBe(330);
    expect(card.imageUris?.high).toBe("https://assets.tcgdex.net/en/sv/sv03.5/006/high.webp");
    expect(card.prices.eur).toBe(7.53);
    expect(card.prices.eurHolo).toBeNull(); // 0 is ignored cleanly
    expect(card.prices.usdHolo).toBe(6.45);
    expect(card.legalities.expanded).toBe("legal");
    expect(card.legalities.glc).toBe("not_legal"); // Rule box Pokémon banned in GLC
    expect(card.rulesText).toContain("Brave Wing");
    expect(card.rulesText).toContain("Explosive Vortex");
  });

  it("instantiates the PCG Vault MCP server cleanly", () => {
    const server = buildMcpServer();
    expect(server).toBeDefined();
  });
});
