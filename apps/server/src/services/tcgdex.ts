import {
  hasRuleBox,
  isAceSpec,
  normalizeCardKey,
  normalizePokemonType,
  type Card,
  type CardAbility,
  type CardAttack,
  type CardCategory,
  type CardImageUris,
  type CardLegalities,
  type CardTypeValue,
  type CardVariants,
  type PokemonType,
} from "@pcg/shared";
import { config } from "../config.js";

const TCGDEX_BASE = "https://api.tcgdex.net/v2";

// Official PTCGL / PTCGO 3-letter set abbreviations -> TCGdex set IDs
const PTCGL_SET_ALIASES: Record<string, string> = {
  // Scarlet & Violet era
  svi: "sv01",
  pal: "sv02",
  obf: "sv03",
  mew: "sv03.5",
  par: "sv04",
  paf: "sv04.5",
  tef: "sv05",
  twm: "sv06",
  sfa: "sv06.5",
  scr: "sv07",
  ssp: "sv08",
  pre: "sv08.5",
  jtg: "sv09",
  dri: "sv10",
  blk: "sv10.5b",
  wht: "sv10.5w",
  svp: "svp",
  sve: "sve",
  // Sword & Shield era
  ssh: "swsh1",
  rcl: "swsh2",
  daa: "swsh3",
  cpa: "swsh3.5",
  viv: "swsh4",
  shf: "swsh4.5",
  bst: "swsh5",
  cre: "swsh6",
  evs: "swsh7",
  cel: "cel25",
  fst: "swsh8",
  brs: "swsh9",
  asr: "swsh10",
  pgo: "swsh10.5",
  lor: "swsh11",
  sit: "swsh12",
  crz: "swsh12.5",
  swshp: "swshp",
  "pr-sw": "swshp",
  // Sun & Moon era
  sum: "sm1",
  gri: "sm2",
  bus: "sm3",
  slg: "sm3.5",
  cin: "sm4",
  upr: "sm5",
  fli: "sm6",
  ces: "sm7",
  drm: "sm7.5",
  lot: "sm8",
  teu: "sm9",
  det: "det1",
  unb: "sm10",
  unm: "sm11",
  hif: "sm115",
  cec: "sm12",
  smp: "smp",
  "pr-sm": "smp",
  // XY era
  xy: "xy1",
  flf: "xy2",
  ffi: "xy3",
  phf: "xy4",
  prc: "xy5",
  dcr: "dc1",
  ros: "xy6",
  aor: "xy7",
  bkt: "xy8",
  bkp: "xy9",
  gen: "g1",
  fco: "xy10",
  sts: "xy11",
  evo: "xy12",
  xyp: "xyp",
  // Classic WotC
  bs: "base1",
  ju: "base2",
  fo: "base3",
  b2: "base4",
  tr: "base5",
};

const REVERSE_PTCGL_CODES: Record<string, string> = Object.fromEntries(
  Object.entries(PTCGL_SET_ALIASES)
    .filter(([alias]) => !alias.startsWith("pr-"))
    .map(([alias, setId]) => [setId.toLowerCase(), alias.toLowerCase()])
);

interface TcgdexSetMeta {
  id: string;
  name: string;
  releaseDate: string | null;
  tcgOnline: string | null;
  serieId: string | null;
  serieName: string | null;
}

interface TcgdexCardBrief {
  id: string;
  localId: string;
  name: string;
  image?: string;
}

interface TcgdexCardmarketPricing {
  updated?: string;
  unit?: string;
  idProduct?: number;
  avg?: number | null;
  low?: number | null;
  trend?: number | null;
  avg1?: number | null;
  avg7?: number | null;
  avg30?: number | null;
  "avg-holo"?: number | null;
  "low-holo"?: number | null;
  "trend-holo"?: number | null;
  "avg1-holo"?: number | null;
  "avg7-holo"?: number | null;
  "avg30-holo"?: number | null;
}

interface TcgdexTcgplayerSubPricing {
  productId?: number;
  lowPrice?: number | null;
  midPrice?: number | null;
  highPrice?: number | null;
  marketPrice?: number | null;
  directLowPrice?: number | null;
}

interface TcgdexTcgplayerPricing {
  updated?: string;
  unit?: string;
  normal?: TcgdexTcgplayerSubPricing;
  holofoil?: TcgdexTcgplayerSubPricing;
  "reverse-holofoil"?: TcgdexTcgplayerSubPricing;
  "1st-edition"?: TcgdexTcgplayerSubPricing;
  "1st-edition-holofoil"?: TcgdexTcgplayerSubPricing;
  unlimited?: TcgdexTcgplayerSubPricing;
  "unlimited-holofoil"?: TcgdexTcgplayerSubPricing;
}

export interface TcgdexRawCard {
  id: string;
  localId: string;
  name: string;
  category?: string;
  image?: string;
  illustrator?: string;
  rarity?: string;
  set?: {
    id: string;
    name: string;
    logo?: string;
    symbol?: string;
    cardCount?: { official?: number; total?: number };
    releaseDate?: string;
    abbreviation?: { official?: string };
    serie?: { id?: string; name?: string };
  };
  variants?: {
    normal?: boolean;
    reverse?: boolean;
    holo?: boolean;
    firstEdition?: boolean;
    wPromo?: boolean;
  };
  dexId?: number[];
  hp?: number;
  types?: string[];
  evolveFrom?: string;
  description?: string;
  stage?: string;
  suffix?: string;
  trainerType?: string;
  energyType?: string;
  effect?: string;
  abilities?: Array<{ type?: string; name?: string; effect?: string }>;
  attacks?: Array<{ cost?: string[]; name?: string; effect?: string; damage?: string | number }>;
  weaknesses?: Array<{ type?: string; value?: string }>;
  resistances?: Array<{ type?: string; value?: string }>;
  retreat?: number;
  regulationMark?: string;
  legal?: {
    standard?: boolean;
    expanded?: boolean;
  };
  thirdParty?: {
    cardmarket?: number;
    tcgplayer?: number;
  };
  pricing?: {
    cardmarket?: TcgdexCardmarketPricing;
    tcgplayer?: TcgdexTcgplayerPricing;
  };
}

let setCatalogCache: {
  fetchedAt: number;
  byId: Map<string, TcgdexSetMeta>;
  byCode: Map<string, string>; // lowercase alias/tcgOnline -> setId
  tcgpSetIds: Set<string>;
} | null = null;

const SET_CATALOG_TTL_MS = 6 * 60 * 60 * 1000;

function positiveNum(val: number | null | undefined): number | null {
  if (typeof val !== "number" || Number.isNaN(val) || val <= 0) return null;
  return Number(val.toFixed(2));
}

function pickFirstPrice(...candidates: Array<number | null | undefined>): number | null {
  for (const c of candidates) {
    const valid = positiveNum(c);
    if (valid !== null) return valid;
  }
  return null;
}

function normalizeCategory(cat?: string): CardCategory {
  if (!cat) return "Pokemon";
  const lower = cat.toLowerCase();
  if (lower.includes("trainer")) return "Trainer";
  if (lower.includes("energy")) return "Energy";
  return "Pokemon";
}

function buildRulesText(
  abilities: CardAbility[],
  attacks: CardAttack[],
  effect: string | null
): string | null {
  const parts: string[] = [];
  for (const ab of abilities) {
    parts.push(`[${ab.type}] ${ab.name}: ${ab.effect}`);
  }
  for (const atk of attacks) {
    const costStr = atk.cost.length > 0 ? `[${atk.cost.join(", ")}] ` : "";
    const dmgStr = atk.damage ? ` (${atk.damage})` : "";
    const effStr = atk.effect ? ` — ${atk.effect}` : "";
    parts.push(`${costStr}${atk.name}${dmgStr}${effStr}`);
  }
  if (effect) {
    parts.push(effect);
  }
  return parts.length > 0 ? parts.join("\n") : null;
}

export function normalizeTcgdexCard(
  raw: TcgdexRawCard,
  setMeta?: TcgdexSetMeta | null
): Card {
  const category = normalizeCategory(raw.category);
  const setId = raw.set?.id ?? raw.id.split("-")[0] ?? "unknown";
  const setName = raw.set?.name ?? setMeta?.name ?? setId.toUpperCase();
  const seriesName = raw.set?.serie?.name ?? setMeta?.serieName ?? null;

  const officialCode =
    raw.set?.abbreviation?.official?.toLowerCase() ??
    setMeta?.tcgOnline?.toLowerCase() ??
    REVERSE_PTCGL_CODES[setId.toLowerCase()] ??
    setId.toLowerCase();

  const types: PokemonType[] = (raw.types ?? [])
    .map((t) => normalizePokemonType(t))
    .filter((t): t is PokemonType => t !== null);

  const abilities: CardAbility[] = (raw.abilities ?? [])
    .filter((a) => a.name || a.effect)
    .map((a) => ({
      type: a.type ?? "Ability",
      name: a.name ?? "",
      effect: a.effect ?? "",
    }));

  const attacks: CardAttack[] = (raw.attacks ?? [])
    .filter((a) => a.name)
    .map((a) => ({
      cost: a.cost ?? [],
      name: a.name ?? "",
      effect: a.effect ?? null,
      damage: a.damage !== undefined && a.damage !== null ? String(a.damage) : null,
    }));

  const weaknesses: CardTypeValue[] = (raw.weaknesses ?? [])
    .filter((w) => w.type)
    .map((w) => ({ type: w.type!, value: w.value ?? null }));

  const resistances: CardTypeValue[] = (raw.resistances ?? [])
    .filter((r) => r.type)
    .map((r) => ({ type: r.type!, value: r.value ?? null }));

  const effect = raw.effect ?? null;
  const rulesText = buildRulesText(abilities, attacks, effect);

  const variants: CardVariants = {
    normal: Boolean(raw.variants?.normal),
    reverse: Boolean(raw.variants?.reverse),
    holo: Boolean(raw.variants?.holo),
    firstEdition: Boolean(raw.variants?.firstEdition),
    wPromo: Boolean(raw.variants?.wPromo),
  };

  const cm = raw.pricing?.cardmarket;
  const tp = raw.pricing?.tcgplayer;

  const eur = pickFirstPrice(cm?.trend, cm?.avg, cm?.avg7, cm?.avg30, cm?.low);
  const eurHolo = pickFirstPrice(
    cm?.["trend-holo"],
    cm?.["avg-holo"],
    cm?.["avg7-holo"],
    cm?.["avg30-holo"],
    cm?.["low-holo"]
  );
  const eurLow = pickFirstPrice(cm?.low);
  const eurTrend = pickFirstPrice(cm?.trend);

  const usd = pickFirstPrice(
    tp?.normal?.marketPrice,
    tp?.normal?.midPrice,
    tp?.unlimited?.marketPrice,
    tp?.unlimited?.midPrice
  );
  const usdHolo = pickFirstPrice(
    tp?.holofoil?.marketPrice,
    tp?.holofoil?.midPrice,
    tp?.["unlimited-holofoil"]?.marketPrice,
    tp?.["unlimited-holofoil"]?.midPrice
  );
  const usdReverse = pickFirstPrice(
    tp?.["reverse-holofoil"]?.marketPrice,
    tp?.["reverse-holofoil"]?.midPrice
  );
  const usdFirstEd = pickFirstPrice(
    tp?.["1st-edition-holofoil"]?.marketPrice,
    tp?.["1st-edition"]?.marketPrice,
    tp?.["1st-edition-holofoil"]?.midPrice,
    tp?.["1st-edition"]?.midPrice
  );

  const cardmarketId = raw.thirdParty?.cardmarket ?? cm?.idProduct ?? null;
  const tcgplayerId =
    raw.thirdParty?.tcgplayer ??
    tp?.normal?.productId ??
    tp?.holofoil?.productId ??
    tp?.["reverse-holofoil"]?.productId ??
    null;

  const baseImg = raw.image ? raw.image.replace(/\/(low|high)\.(webp|png|jpg)$/i, "") : null;
  const imageUris: CardImageUris | null = baseImg
    ? {
        low: `${baseImg}/low.webp`,
        high: `${baseImg}/high.webp`,
        base: baseImg,
      }
    : null;

  const isExpanded = Boolean(raw.legal?.expanded);
  const isStandard = Boolean(raw.legal?.standard);
  const cardForCheck = {
    category,
    name: raw.name,
    stage: raw.stage ?? null,
    suffix: raw.suffix ?? null,
    trainerType: raw.trainerType ?? null,
    rarity: raw.rarity ?? "Common",
    rulesText,
    effect,
  };
  const isGlc = isExpanded && !hasRuleBox(cardForCheck) && !isAceSpec(cardForCheck);

  const legalities: CardLegalities = {
    standard: isStandard ? "legal" : "not_legal",
    expanded: isExpanded ? "legal" : "not_legal",
    glc: isGlc ? "legal" : "not_legal",
  };

  return {
    id: raw.id,
    cardKey: normalizeCardKey(raw.name),
    name: raw.name,
    setId,
    setCode: officialCode,
    setName,
    seriesName,
    localId: raw.localId,
    lang: config.tcgdexLang,
    category,
    types,
    hp: typeof raw.hp === "number" ? raw.hp : null,
    stage: raw.stage ?? null,
    suffix: raw.suffix ?? null,
    evolveFrom: raw.evolveFrom ?? null,
    trainerType: raw.trainerType ?? null,
    energyType: raw.energyType ?? null,
    rarity: raw.rarity ?? "Common",
    regulationMark: raw.regulationMark ?? null,
    illustrator: raw.illustrator ?? null,
    dexIds: Array.isArray(raw.dexId) ? raw.dexId.filter((n) => typeof n === "number") : [],
    abilities,
    attacks,
    weaknesses,
    resistances,
    retreat: typeof raw.retreat === "number" ? raw.retreat : null,
    effect,
    description: raw.description ?? null,
    rulesText,
    variants,
    legalities,
    releasedAt: raw.set?.releaseDate ?? setMeta?.releaseDate ?? null,
    imageUris,
    prices: {
      eur,
      eurHolo,
      eurLow,
      eurTrend,
      usd,
      usdHolo,
      usdReverse,
      usdFirstEd,
    },
    cardmarketId,
    tcgplayerId,
    tcgdexUri: `https://tcgdex.dev/database/${config.tcgdexLang}/${encodeURIComponent(setId)}/${encodeURIComponent(raw.localId)}`,
    priceUpdatedAt: new Date().toISOString(),
  };
}

async function tcgdexFetch<T>(url: string, options: RequestInit = {}): Promise<T> {
  let attempt = 0;
  const maxAttempts = 3;

  while (true) {
    attempt++;
    const response = await fetch(url, {
      ...options,
      headers: {
        "User-Agent": config.tcgdexUserAgent,
        Accept: "application/json",
        ...(options.body ? { "Content-Type": "application/json" } : {}),
        ...(options.headers ?? {}),
      },
    });

    if (response.status === 429 || response.status >= 500) {
      if (attempt < maxAttempts) {
        const delayMs = 400 * Math.pow(2, attempt) + Math.floor(Math.random() * 150);
        await new Promise((resolve) => setTimeout(resolve, delayMs));
        continue;
      }
    }

    if (response.status === 404) {
      const err = new Error("TCGdex card not found") as Error & { status?: number };
      err.status = 404;
      throw err;
    }

    if (!response.ok) {
      const body = await response.text().catch(() => "");
      const err = new Error(`TCGdex API error ${response.status}: ${body.slice(0, 200)}`) as Error & {
        status?: number;
      };
      err.status = response.status;
      throw err;
    }

    return (await response.json()) as T;
  }
}

async function getSetCatalog() {
  if (setCatalogCache && Date.now() - setCatalogCache.fetchedAt < SET_CATALOG_TTL_MS) {
    return setCatalogCache;
  }

  const byId = new Map<string, TcgdexSetMeta>();
  const byCode = new Map<string, string>();
  const tcgpSetIds = new Set<string>();

  for (const [alias, setId] of Object.entries(PTCGL_SET_ALIASES)) {
    byCode.set(alias.toLowerCase(), setId);
  }

  try {
    const res = await tcgdexFetch<{
      data?: {
        sets?: Array<{
          id: string;
          name: string;
          releaseDate?: string | null;
          tcgOnline?: string | null;
          serie?: { id?: string; name?: string } | null;
        }>;
      };
    }>(`${TCGDEX_BASE}/graphql`, {
      method: "POST",
      body: JSON.stringify({
        query: `query { sets { id name releaseDate tcgOnline serie { id name } } }`,
      }),
    });

    for (const s of res.data?.sets ?? []) {
      const meta: TcgdexSetMeta = {
        id: s.id,
        name: s.name,
        releaseDate: s.releaseDate ?? null,
        tcgOnline: s.tcgOnline ?? null,
        serieId: s.serie?.id ?? null,
        serieName: s.serie?.name ?? null,
      };
      byId.set(s.id.toLowerCase(), meta);
      byCode.set(s.id.toLowerCase(), s.id);
      if (s.tcgOnline) {
        byCode.set(s.tcgOnline.toLowerCase(), s.id);
      }
      if (s.serie?.id === "tcgp") {
        tcgpSetIds.add(s.id.toLowerCase());
      }
    }
  } catch (err) {
    console.warn("[tcgdex] Failed to load set catalog via GraphQL, using static aliases:", err);
  }

  setCatalogCache = {
    fetchedAt: Date.now(),
    byId,
    byCode,
    tcgpSetIds,
  };
  return setCatalogCache;
}

export async function resolveSetId(setCodeOrId: string): Promise<string> {
  const clean = setCodeOrId.trim().toLowerCase();
  const catalog = await getSetCatalog();
  return catalog.byCode.get(clean) ?? PTCGL_SET_ALIASES[clean] ?? setCodeOrId.trim();
}

async function mapConcurrent<T, R>(
  items: T[],
  concurrency: number,
  fn: (item: T) => Promise<R | null>
): Promise<R[]> {
  const results: Array<R | null> = new Array(items.length).fill(null);
  let cursor = 0;

  async function worker() {
    while (true) {
      const idx = cursor++;
      if (idx >= items.length) return;
      try {
        results[idx] = await fn(items[idx]);
      } catch {
        results[idx] = null;
      }
    }
  }

  const workers = Array.from({ length: Math.min(concurrency, items.length) }, () => worker());
  await Promise.all(workers);
  return results.filter((r): r is R => r !== null);
}

export async function getTcgdexCardById(id: string): Promise<Card> {
  const catalog = await getSetCatalog();
  const raw = await tcgdexFetch<TcgdexRawCard>(
    `${TCGDEX_BASE}/${config.tcgdexLang}/cards/${encodeURIComponent(id.trim())}`
  );
  const setMeta = raw.set?.id ? catalog.byId.get(raw.set.id.toLowerCase()) : undefined;
  return normalizeTcgdexCard(raw, setMeta);
}

export async function getTcgdexCardBySetAndNumber(
  setCodeOrId: string,
  localId: string
): Promise<Card> {
  const catalog = await getSetCatalog();
  const resolvedSetId = await resolveSetId(setCodeOrId);
  const cleanNum = localId.trim();

  // Try /sets/{setId}/{localId} first (TCGdex handles zero-padding differences automatically)
  try {
    const raw = await tcgdexFetch<TcgdexRawCard>(
      `${TCGDEX_BASE}/${config.tcgdexLang}/sets/${encodeURIComponent(resolvedSetId)}/${encodeURIComponent(cleanNum)}`
    );
    const setMeta = catalog.byId.get((raw.set?.id ?? resolvedSetId).toLowerCase());
    return normalizeTcgdexCard(raw, setMeta);
  } catch {
    // Fallback: try stripping or padding leading zeros on direct card ID
    const stripped = cleanNum.replace(/^0+/, "") || cleanNum;
    const padded3 = /^\d+$/.test(stripped) ? stripped.padStart(3, "0") : stripped;
    for (const candidate of Array.from(new Set([`${resolvedSetId}-${cleanNum}`, `${resolvedSetId}-${padded3}`, `${resolvedSetId}-${stripped}`]))) {
      try {
        return await getTcgdexCardById(candidate);
      } catch {
        // continue
      }
    }
    const err = new Error(`Card ${setCodeOrId.toUpperCase()} #${localId} not found on TCGdex`) as Error & {
      status?: number;
    };
    err.status = 404;
    throw err;
  }
}

export async function getTcgdexCardByName(name: string, setCode?: string): Promise<Card> {
  const catalog = await getSetCatalog();
  const trimmed = name.trim();
  const resolvedSetId = setCode ? await resolveSetId(setCode) : undefined;

  const params = new URLSearchParams();
  params.set("name", `eq:${trimmed}`);
  if (resolvedSetId) {
    params.set("set", `eq:${resolvedSetId}`);
  }

  let briefs = await tcgdexFetch<TcgdexCardBrief[]>(
    `${TCGDEX_BASE}/${config.tcgdexLang}/cards?${params.toString()}`
  ).catch(() => [] as TcgdexCardBrief[]);

  // Fallback to substring search if exact match found nothing
  if (briefs.length === 0) {
    const fuzzyParams = new URLSearchParams();
    fuzzyParams.set("name", trimmed);
    if (resolvedSetId) {
      fuzzyParams.set("set", `eq:${resolvedSetId}`);
    }
    briefs = await tcgdexFetch<TcgdexCardBrief[]>(
      `${TCGDEX_BASE}/${config.tcgdexLang}/cards?${fuzzyParams.toString()}`
    ).catch(() => [] as TcgdexCardBrief[]);
  }

  // Filter out digital-only TCG Pocket cards unless no physical cards exist
  const physical = briefs.filter((b) => {
    const sid = b.id.split("-")[0]?.toLowerCase() ?? "";
    return !catalog.tcgpSetIds.has(sid);
  });
  const poolBriefs = physical.length > 0 ? physical : briefs;

  if (poolBriefs.length === 0) {
    const err = new Error(`Card "${name}" not found on TCGdex`) as Error & { status?: number };
    err.status = 404;
    throw err;
  }

  // Prefer exact name match + newest physical release with image
  const lowerTarget = trimmed.toLowerCase();
  poolBriefs.sort((a, b) => {
    const exactA = a.name.toLowerCase() === lowerTarget ? 1 : 0;
    const exactB = b.name.toLowerCase() === lowerTarget ? 1 : 0;
    if (exactA !== exactB) return exactB - exactA;
    const imgA = a.image ? 1 : 0;
    const imgB = b.image ? 1 : 0;
    if (imgA !== imgB) return imgB - imgA;
    const dateA = catalog.byId.get(a.id.split("-")[0]?.toLowerCase() ?? "")?.releaseDate ?? "";
    const dateB = catalog.byId.get(b.id.split("-")[0]?.toLowerCase() ?? "")?.releaseDate ?? "";
    return dateB.localeCompare(dateA);
  });

  return getTcgdexCardById(poolBriefs[0].id);
}

export interface TcgdexSearchOptions {
  query?: string;
  category?: CardCategory;
  types?: string;
  stage?: string;
  trainerType?: string;
  setCode?: string;
  format?: "standard" | "expanded" | "glc";
  includePocket?: boolean;
  page?: number;
  pageSize?: number;
}

export async function searchTcgdexCards(
  options: TcgdexSearchOptions
): Promise<{ cards: Card[]; totalCards: number; hasMore: boolean }> {
  const catalog = await getSetCatalog();
  const trimmed = (options.query ?? "").trim();
  const page = Math.max(1, options.page ?? 1);
  const pageSize = Math.min(30, Math.max(1, options.pageSize ?? 20));

  // Shortcut 1: Direct TCGdex card ID (e.g., "sv03.5-006", "base1-4", "swsh10-046")
  if (trimmed && /^[A-Za-z0-9.]+-[A-Za-z0-9]+$/.test(trimmed) && !options.category && !options.types) {
    try {
      const single = await getTcgdexCardById(trimmed);
      return { cards: [single], totalCards: 1, hasMore: false };
    } catch {
      // Fall through to general search
    }
  }

  // Shortcut 2: Set code + Collector number (e.g. "MEW 006", "OBF 125", "sv03.5 6", "base1 4")
  const setNumMatch = trimmed.match(/^([A-Za-z0-9._-]{2,12})\s+#?([0-9]+[A-Za-z-]*)$/);
  if (setNumMatch && !options.category && !options.types) {
    const candidateSet = setNumMatch[1].toLowerCase();
    if (catalog.byCode.has(candidateSet) || candidateSet in PTCGL_SET_ALIASES) {
      try {
        const single = await getTcgdexCardBySetAndNumber(setNumMatch[1], setNumMatch[2]);
        return { cards: [single], totalCards: 1, hasMore: false };
      } catch {
        // Fall through
      }
    }
  }

  const params = new URLSearchParams();
  if (trimmed) {
    params.set("name", trimmed);
  }
  if (options.category) {
    params.set("category", `eq:${options.category}`);
  }
  if (options.types) {
    params.set("types", options.types);
  }
  if (options.stage) {
    params.set("stage", options.stage);
  }
  if (options.trainerType) {
    params.set("trainerType", options.trainerType);
  }
  if (options.setCode) {
    const sid = await resolveSetId(options.setCode);
    params.set("set", `eq:${sid}`);
  }

  if (params.toString() === "") {
    return { cards: [], totalCards: 0, hasMore: false };
  }

  let briefs = await tcgdexFetch<TcgdexCardBrief[]>(
    `${TCGDEX_BASE}/${config.tcgdexLang}/cards?${params.toString()}`
  ).catch(() => [] as TcgdexCardBrief[]);

  // Exclude TCG Pocket digital cards unless explicitly requested
  if (!options.includePocket) {
    briefs = briefs.filter((b) => {
      const sid = b.id.split("-")[0]?.toLowerCase() ?? "";
      return !catalog.tcgpSetIds.has(sid);
    });
  }

  // Sort: exact name match first, then cards with images, then newest sets first
  const lowerQuery = trimmed.toLowerCase();
  briefs.sort((a, b) => {
    if (lowerQuery) {
      const exactA = a.name.toLowerCase() === lowerQuery ? 1 : 0;
      const exactB = b.name.toLowerCase() === lowerQuery ? 1 : 0;
      if (exactA !== exactB) return exactB - exactA;
      const startsA = a.name.toLowerCase().startsWith(lowerQuery) ? 1 : 0;
      const startsB = b.name.toLowerCase().startsWith(lowerQuery) ? 1 : 0;
      if (startsA !== startsB) return startsB - startsA;
    }
    const imgA = a.image ? 1 : 0;
    const imgB = b.image ? 1 : 0;
    if (imgA !== imgB) return imgB - imgA;
    const dateA = catalog.byId.get(a.id.split("-")[0]?.toLowerCase() ?? "")?.releaseDate ?? "";
    const dateB = catalog.byId.get(b.id.split("-")[0]?.toLowerCase() ?? "")?.releaseDate ?? "";
    return dateB.localeCompare(dateA);
  });

  // When format filtering is active, fetch a slightly wider window and filter by actual legality
  const fetchMultiplier = options.format ? 2 : 1;
  const start = (page - 1) * pageSize;
  const slice = briefs.slice(start, start + pageSize * fetchMultiplier);

  const hydrated = await mapConcurrent(slice, 6, async (brief) => {
    const raw = await tcgdexFetch<TcgdexRawCard>(
      `${TCGDEX_BASE}/${config.tcgdexLang}/cards/${encodeURIComponent(brief.id)}`
    );
    const setMeta = raw.set?.id ? catalog.byId.get(raw.set.id.toLowerCase()) : undefined;
    return normalizeTcgdexCard(raw, setMeta);
  });

  const filtered = options.format
    ? hydrated.filter((c) => c.legalities?.[options.format!] === "legal")
    : hydrated;

  const pageCards = filtered.slice(0, pageSize);
  const hasMore = start + slice.length < briefs.length || filtered.length > pageSize;

  return {
    cards: pageCards,
    totalCards: briefs.length,
    hasMore,
  };
}

export async function getTcgdexPrintingsByName(name: string): Promise<Card[]> {
  const catalog = await getSetCatalog();
  const params = new URLSearchParams({ name: `eq:${name.trim()}` });

  let briefs = await tcgdexFetch<TcgdexCardBrief[]>(
    `${TCGDEX_BASE}/${config.tcgdexLang}/cards?${params.toString()}`
  ).catch(() => [] as TcgdexCardBrief[]);

  // Exclude TCG Pocket unless there are only Pocket cards
  const physical = briefs.filter((b) => {
    const sid = b.id.split("-")[0]?.toLowerCase() ?? "";
    return !catalog.tcgpSetIds.has(sid);
  });
  briefs = physical.length > 0 ? physical : briefs;

  // Sort newest releases first
  briefs.sort((a, b) => {
    const imgA = a.image ? 1 : 0;
    const imgB = b.image ? 1 : 0;
    if (imgA !== imgB) return imgB - imgA;
    const dateA = catalog.byId.get(a.id.split("-")[0]?.toLowerCase() ?? "")?.releaseDate ?? "";
    const dateB = catalog.byId.get(b.id.split("-")[0]?.toLowerCase() ?? "")?.releaseDate ?? "";
    return dateB.localeCompare(dateA);
  });

  return mapConcurrent(briefs.slice(0, 36), 6, async (brief) => {
    const raw = await tcgdexFetch<TcgdexRawCard>(
      `${TCGDEX_BASE}/${config.tcgdexLang}/cards/${encodeURIComponent(brief.id)}`
    );
    const setMeta = raw.set?.id ? catalog.byId.get(raw.set.id.toLowerCase()) : undefined;
    return normalizeTcgdexCard(raw, setMeta);
  });
}

export async function fetchTcgdexCardsByIds(
  ids: string[]
): Promise<{ found: Card[]; notFound: string[] }> {
  const catalog = await getSetCatalog();
  const uniqueIds = Array.from(new Set(ids));
  const found: Card[] = [];
  const notFound: string[] = [];

  await mapConcurrent(uniqueIds, 6, async (id) => {
    try {
      const raw = await tcgdexFetch<TcgdexRawCard>(
        `${TCGDEX_BASE}/${config.tcgdexLang}/cards/${encodeURIComponent(id)}`
      );
      const setMeta = raw.set?.id ? catalog.byId.get(raw.set.id.toLowerCase()) : undefined;
      found.push(normalizeTcgdexCard(raw, setMeta));
      return true;
    } catch {
      notFound.push(id);
      return null;
    }
  });

  return { found, notFound };
}
