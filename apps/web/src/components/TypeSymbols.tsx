import { normalizePokemonType, POKEMON_TYPE_ABBR, type Card, type PokemonType } from "@pcg/shared";

export const TYPE_STYLES: Record<PokemonType, { bg: string; bar: string; text: string }> = {
  Grass: { bg: "bg-emerald-600 text-white border-emerald-400", bar: "bg-emerald-500", text: "text-emerald-300" },
  Fire: { bg: "bg-orange-600 text-white border-orange-400", bar: "bg-orange-500", text: "text-orange-300" },
  Water: { bg: "bg-sky-600 text-white border-sky-400", bar: "bg-sky-500", text: "text-sky-300" },
  Lightning: { bg: "bg-yellow-400 text-slate-950 border-yellow-200", bar: "bg-yellow-400", text: "text-yellow-300" },
  Psychic: { bg: "bg-purple-600 text-white border-purple-400", bar: "bg-purple-500", text: "text-purple-300" },
  Fighting: { bg: "bg-amber-700 text-amber-50 border-amber-500", bar: "bg-amber-600", text: "text-amber-300" },
  Darkness: { bg: "bg-slate-800 text-slate-100 border-slate-500", bar: "bg-slate-600", text: "text-slate-300" },
  Metal: { bg: "bg-zinc-400 text-slate-950 border-zinc-200", bar: "bg-zinc-400", text: "text-zinc-300" },
  Dragon: { bg: "bg-amber-500 text-slate-950 border-amber-300", bar: "bg-amber-400", text: "text-amber-300" },
  Fairy: { bg: "bg-pink-500 text-white border-pink-300", bar: "bg-pink-500", text: "text-pink-300" },
  Colorless: { bg: "bg-slate-200 text-slate-900 border-slate-400", bar: "bg-slate-300", text: "text-slate-200" },
};

export function TypePip({
  type,
  size = "sm",
  showLabel = false,
}: {
  type: string;
  size?: "xs" | "sm" | "md";
  showLabel?: boolean;
}) {
  const norm = normalizePokemonType(type) ?? "Colorless";
  const style = TYPE_STYLES[norm];
  const abbr = POKEMON_TYPE_ABBR[norm];

  if (showLabel) {
    return (
      <span
        className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-semibold shadow-sm ${style.bg}`}
      >
        <span className="font-mono text-[10px] opacity-85">{abbr}</span>
        {norm}
      </span>
    );
  }

  const dims =
    size === "xs"
      ? "h-4 min-w-4 px-0.5 text-[10px]"
      : size === "md"
        ? "h-6 min-w-6 px-1 text-xs"
        : "h-[18px] min-w-[18px] px-0.5 text-[10px]";

  return (
    <span
      title={norm}
      className={`inline-flex items-center justify-center rounded-full border font-bold leading-none shadow-sm ${dims} ${style.bg}`}
    >
      {abbr}
    </span>
  );
}

export function PokemonTypePips({
  types,
  size = "sm",
}: {
  types: PokemonType[];
  size?: "xs" | "sm" | "md";
}) {
  if (!types || types.length === 0) return null;
  return (
    <span className="inline-flex items-center gap-1">
      {types.map((t) => (
        <TypePip key={t} type={t} size={size} />
      ))}
    </span>
  );
}

export function EnergyCost({ cost, size = "xs" }: { cost?: string[]; size?: "xs" | "sm" }) {
  if (!cost || cost.length === 0) {
    return (
      <span className="rounded bg-slate-800 px-1.5 py-0.5 font-mono text-[10px] text-slate-400">
        Free
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-0.5">
      {cost.map((c, idx) => (
        <TypePip key={`${c}-${idx}`} type={c} size={size} />
      ))}
    </span>
  );
}

export function CardRulesPanel({ card }: { card: Card }) {
  const hasContent =
    card.abilities.length > 0 ||
    card.attacks.length > 0 ||
    Boolean(card.effect) ||
    card.weaknesses.length > 0 ||
    card.resistances.length > 0 ||
    card.retreat !== null;

  if (!hasContent) {
    return <p className="text-sm italic text-slate-500">No rules text on this card.</p>;
  }

  return (
    <div className="space-y-3 text-sm text-slate-200">
      {card.abilities.map((ab, idx) => (
        <div key={idx} className="rounded-lg border border-rose-500/25 bg-rose-500/5 p-2.5">
          <div className="flex items-center gap-2">
            <span className="rounded bg-rose-500/20 px-1.5 py-0.5 text-[10px] font-bold uppercase text-rose-300">
              {ab.type}
            </span>
            <span className="font-semibold text-white">{ab.name}</span>
          </div>
          <p className="mt-1 text-xs leading-relaxed text-slate-300">{ab.effect}</p>
        </div>
      ))}

      {card.attacks.map((atk, idx) => (
        <div key={idx} className="rounded-lg border border-slate-800 bg-slate-900/50 p-2.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <EnergyCost cost={atk.cost} size="sm" />
              <span className="font-semibold text-white">{atk.name}</span>
            </div>
            {atk.damage && (
              <span className="font-mono text-sm font-bold text-amber-300">{atk.damage}</span>
            )}
          </div>
          {atk.effect && <p className="mt-1.5 text-xs leading-relaxed text-slate-300">{atk.effect}</p>}
        </div>
      ))}

      {card.effect && (
        <div className="whitespace-pre-line text-xs leading-relaxed text-slate-200">
          {card.effect}
        </div>
      )}

      {(card.weaknesses.length > 0 || card.resistances.length > 0 || card.retreat !== null) && (
        <div className="flex flex-wrap items-center gap-4 border-t border-slate-800 pt-2.5 text-xs text-slate-400">
          {card.weaknesses.length > 0 && (
            <span className="inline-flex items-center gap-1.5">
              <span>Weakness:</span>
              {card.weaknesses.map((w, i) => (
                <span key={i} className="inline-flex items-center gap-1 text-slate-200">
                  <TypePip type={w.type} size="xs" /> {w.value ?? "×2"}
                </span>
              ))}
            </span>
          )}
          {card.resistances.length > 0 && (
            <span className="inline-flex items-center gap-1.5">
              <span>Resistance:</span>
              {card.resistances.map((r, i) => (
                <span key={i} className="inline-flex items-center gap-1 text-slate-200">
                  <TypePip type={r.type} size="xs" /> {r.value ?? "-30"}
                </span>
              ))}
            </span>
          )}
          {card.retreat !== null && (
            <span className="inline-flex items-center gap-1">
              <span>Retreat:</span>
              {card.retreat === 0 ? (
                <span className="font-mono text-emerald-300">Free</span>
              ) : (
                Array.from({ length: card.retreat }).map((_, i) => (
                  <TypePip key={i} type="Colorless" size="xs" />
                ))
              )}
            </span>
          )}
        </div>
      )}

      {card.description && (
        <p className="border-t border-slate-800/80 pt-2 text-[11px] italic text-slate-500">
          {card.description}
        </p>
      )}
    </div>
  );
}
