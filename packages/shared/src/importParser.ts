import type { Condition, DeckBoard, Finish, ParsedImportRow } from "./types.js";

const BASIC_ENERGY_SHORTCUTS: Record<string, string> = {
  "{g}": "Basic Grass Energy",
  "{r}": "Basic Fire Energy",
  "{w}": "Basic Water Energy",
  "{l}": "Basic Lightning Energy",
  "{p}": "Basic Psychic Energy",
  "{f}": "Basic Fighting Energy",
  "{d}": "Basic Darkness Energy",
  "{m}": "Basic Metal Energy",
  "{y}": "Basic Fairy Energy",
};

function normalizeEnergyName(name: string): string {
  const match = name.match(/^Basic\s+(\{[GRWLPFDMY]\})\s+Energy$/i);
  if (match) {
    const replacement = BASIC_ENERGY_SHORTCUTS[match[1].toLowerCase()];
    if (replacement) return replacement;
  }
  return name;
}

function normalizeFinish(value?: string): Finish | undefined {
  if (!value) return undefined;
  const v = value.trim().toLowerCase().replace(/[\s-]+/g, "_");
  if (v === "reverse_holo" || v === "reverse" || v === "reverseholo" || v === "rh" || v === "*rh*") {
    return "reverse_holo";
  }
  if (v === "holo" || v === "holofoil" || v === "foil" || v === "h" || v === "*h*" || v === "*f*" || v === "true") {
    return "holo";
  }
  if (v === "first_edition" || v === "1st_edition" || v === "1stedition" || v === "1e" || v === "*1e*") {
    return "first_edition";
  }
  if (v === "promo" || v === "p" || v === "*p*") {
    return "promo";
  }
  if (v === "normal" || v === "nonfoil" || v === "non_holo" || v === "standard" || v === "false" || v === "") {
    return "normal";
  }
  return undefined;
}

function normalizeCondition(value?: string): Condition | undefined {
  if (!value) return undefined;
  const v = value.trim().toUpperCase().replace(/[^A-Z]/g, "");
  if (v === "NM" || v === "NEARMINT" || v === "M" || v === "MINT") return "NM";
  if (v === "LP" || v === "LIGHTLYPLAYED" || v === "EX" || v === "EXCELLENT" || v === "GD") return "LP";
  if (v === "MP" || v === "MODERATELYPLAYED" || v === "PL" || v === "PLAYED") return "MP";
  if (v === "HP" || v === "HEAVILYPLAYED" || v === "POOR") return "HP";
  if (v === "DMG" || v === "DAMAGED") return "DMG";
  return undefined;
}

function parseCsvLine(line: string): string[] {
  const result: string[] = [];
  let current = "";
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === "," && !inQuotes) {
      result.push(current.trim());
      current = "";
    } else {
      current += ch;
    }
  }
  result.push(current.trim());
  return result;
}

function looksLikeCsv(text: string): boolean {
  const firstNonEmpty = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .find((l) => l.length > 0);
  if (!firstNonEmpty) return false;
  const cols = parseCsvLine(firstNonEmpty).map((c) => c.toLowerCase());
  return (
    cols.length >= 2 &&
    cols.some((c) => c === "name" || c === "card name" || c === "product name" || c === "card")
  );
}

function parseCsv(text: string): ParsedImportRow[] {
  const lines = text.split(/\r?\n/);
  const rows: ParsedImportRow[] = [];
  let headers: string[] | null = null;

  for (let idx = 0; idx < lines.length; idx++) {
    const raw = lines[idx].trim();
    if (!raw) continue;

    const cols = parseCsvLine(raw);
    if (!headers) {
      headers = cols.map((h) => h.toLowerCase().trim());
      continue;
    }

    const get = (...candidates: string[]): string | undefined => {
      for (const candidate of candidates) {
        const i = headers!.indexOf(candidate);
        if (i !== -1 && cols[i] !== undefined && cols[i] !== "") {
          return cols[i];
        }
      }
      return undefined;
    };

    const rawName = get("name", "card name", "product name", "card");
    if (!rawName) continue;
    const name = normalizeEnergyName(rawName);

    const qtyRaw = get("quantity", "count", "qty", "total quantity");
    const quantity = Math.max(1, Number.parseInt(qtyRaw ?? "1", 10) || 1);
    const setCode = get("set code", "set id", "set", "expansion code", "expansion")?.toLowerCase();
    const localId = get("collector number", "card number", "local id", "number", "cn");
    const finish = normalizeFinish(get("finish", "variant", "printing", "foil", "card condition/variant"));
    const condition = normalizeCondition(get("condition"));
    const language = get("language", "lang")?.toLowerCase();
    const location = get("location", "binder", "binder name", "folder", "storage", "portfolio name");
    const priceRaw = get("purchase price", "purchase price eur", "price paid", "average cost paid");
    const purchasePriceEur = priceRaw ? Number.parseFloat(priceRaw.replace(/[€$,]/g, "")) : undefined;

    rows.push({
      lineNumber: idx + 1,
      raw,
      name,
      quantity,
      setCode,
      localId,
      finish,
      condition,
      language,
      location,
      purchasePriceEur:
        purchasePriceEur !== undefined && !Number.isNaN(purchasePriceEur) ? purchasePriceEur : undefined,
    });
  }

  return rows;
}

function parsePlainText(text: string): ParsedImportRow[] {
  const lines = text.split(/\r?\n/);
  const rows: ParsedImportRow[] = [];
  let currentBoard: DeckBoard = "mainboard";

  for (let idx = 0; idx < lines.length; idx++) {
    const raw = lines[idx].trim();
    if (!raw || raw.startsWith("#") || raw.startsWith("//")) continue;

    // Ignore PTCGL section headers and total footers:
    // "Pokémon: 16", "Trainer: 34", "Energy: 10", "Total Cards: 60"
    if (/^(pok[eé]mon|trainer|trainers|energy|total cards?)\s*:\s*\d*\s*$/i.test(raw)) {
      currentBoard = "mainboard";
      continue;
    }

    const lowerHeader = raw.replace(/:$/, "").toLowerCase();
    if (lowerHeader === "sideboard" || lowerHeader === "sb" || lowerHeader === "tech" || lowerHeader === "tech cards") {
      currentBoard = "sideboard";
      continue;
    }
    if (lowerHeader === "maybeboard" || lowerHeader === "considering") {
      currentBoard = "maybeboard";
      continue;
    }
    if (lowerHeader === "deck" || lowerHeader === "mainboard" || lowerHeader === "main") {
      currentBoard = "mainboard";
      continue;
    }

    let line = raw;
    let board: DeckBoard = currentBoard;
    if (/^SB:\s*/i.test(line)) {
      board = "sideboard";
      line = line.replace(/^SB:\s*/i, "");
    }

    // Detect finish markers at end: *RH*, *H*, *F*, *1E*, *P*, (reverse holo), (holo)
    let finish: Finish | undefined;
    if (/(\*RH\*|\(reverse\s*holo\)|\[reverse\s*holo\])\s*$/i.test(line)) {
      finish = "reverse_holo";
      line = line.replace(/(\*RH\*|\(reverse\s*holo\)|\[reverse\s*holo\])\s*$/i, "").trim();
    } else if (/(\*1E\*|\(1st\s*edition\)|\[1st\s*edition\])\s*$/i.test(line)) {
      finish = "first_edition";
      line = line.replace(/(\*1E\*|\(1st\s*edition\)|\[1st\s*edition\])\s*$/i, "").trim();
    } else if (/(\*H\*|\*F\*|\(holo\)|\[holo\]|\(foil\)|\[foil\])\s*$/i.test(line)) {
      finish = "holo";
      line = line.replace(/(\*H\*|\*F\*|\(holo\)|\[holo\]|\(foil\)|\[foil\])\s*$/i, "").trim();
    } else if (/(\*P\*|\(promo\)|\[promo\])\s*$/i.test(line)) {
      finish = "promo";
      line = line.replace(/(\*P\*|\(promo\)|\[promo\])\s*$/i, "").trim();
    }

    // Quantity prefix: "4 ", "4x ", "4X "
    let quantity = 1;
    const qtyMatch = line.match(/^(\d+)\s*[xX]?\s+(.+)$/);
    if (qtyMatch) {
      quantity = Math.max(1, Number.parseInt(qtyMatch[1], 10));
      line = qtyMatch[2].trim();
    }

    // Strip optional trailing PTCGL PH (parallel holo) flag
    line = line.replace(/\s+PH$/i, "").trim();

    let setCode: string | undefined;
    let localId: string | undefined;

    // 1. Bracketed set + collector number: "Charizard ex (sv03.5) 006" or "Charizard ex [MEW] 006"
    const bracketSetNum = line.match(/^(.+?)\s+[\(\[]([A-Za-z0-9._-]{2,12})[\)\]]\s+([A-Za-z0-9-]+)\s*$/);
    if (bracketSetNum) {
      line = bracketSetNum[1].trim();
      setCode = bracketSetNum[2].toLowerCase();
      localId = bracketSetNum[3];
    } else {
      // 2. Bracketed set only: "Ultra Ball (SVI)"
      const bracketSetOnly = line.match(/^(.+?)\s+[\(\[]([A-Za-z0-9._-]{2,12})[\)\]]\s*$/);
      if (bracketSetOnly) {
        line = bracketSetOnly[1].trim();
        setCode = bracketSetOnly[2].toLowerCase();
      } else {
        // 3. Official PTCGL / Limitless format: "3 Charizard ex OBF 125", "1 Prime Catcher TEF 157", "4 Charmander MEW 4"
        // Also handles "6 Basic {R} Energy Energy 10" or "6 Basic {R} Energy SVE 2"
        const ptcglMatch = line.match(/^(.+?)\s+([A-Z]{2,5}|[A-Za-z]{2,4}\d+(?:\.\d+)?|PR-[A-Z]{2}|Energy)\s+([A-Za-z0-9]{1,6})\s*$/);
        if (ptcglMatch) {
          const candidateName = ptcglMatch[1].trim();
          const candidateSet = ptcglMatch[2];
          const candidateNum = ptcglMatch[3];
          // Ensure candidateNum contains at least one digit so normal card names don't falsely match
          if (/\d/.test(candidateNum)) {
            line = candidateName;
            if (candidateSet.toLowerCase() !== "energy") {
              setCode = candidateSet.toLowerCase();
              localId = candidateNum;
            }
          }
        }
      }
    }

    line = normalizeEnergyName(line);
    if (!line) continue;

    rows.push({
      lineNumber: idx + 1,
      raw,
      name: line,
      quantity,
      setCode,
      localId,
      finish,
      board,
    });
  }

  return rows;
}

export function parseImportInput(text: string): ParsedImportRow[] {
  const trimmed = text.trim();
  if (!trimmed) return [];
  if (looksLikeCsv(trimmed)) {
    return parseCsv(trimmed);
  }
  return parsePlainText(trimmed);
}
