import { useState } from "react";
import type { Card } from "@pcg/shared";
import { getCardImageUrl } from "../api";

interface CardImageProps {
  card: Pick<Card, "id" | "name" | "imageUris">;
  size?: "low" | "high";
  className?: string;
  useRemoteDirect?: boolean;
}

export function CardImage({
  card,
  size = "high",
  className = "",
  useRemoteDirect = false,
}: CardImageProps) {
  const [errored, setErrored] = useState(false);

  let src: string | null = null;
  if (useRemoteDirect) {
    if (card.imageUris) {
      src =
        size === "low"
          ? (card.imageUris.low ?? card.imageUris.high ?? null)
          : (card.imageUris.high ?? card.imageUris.low ?? null);
    }
  } else {
    src = getCardImageUrl(card.id, size);
  }

  return (
    <div className={`relative overflow-hidden rounded-[4.5%/3.2%] bg-slate-900 aspect-[245/342] ${className}`}>
      {src && !errored ? (
        <img
          src={src}
          alt={card.name}
          loading="lazy"
          onError={() => setErrored(true)}
          className="h-full w-full object-cover transition-transform duration-300"
        />
      ) : (
        <div className="flex h-full w-full flex-col items-center justify-center border border-slate-700/80 bg-slate-900 p-3 text-center">
          <span className="text-xs font-semibold text-slate-300">{card.name}</span>
          <span className="mt-1 text-[10px] text-slate-500">No card scan</span>
        </div>
      )}
    </div>
  );
}
