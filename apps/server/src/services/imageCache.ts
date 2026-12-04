import fs from "node:fs/promises";
import path from "node:path";
import type { Card } from "@pcg/shared";
import { config } from "../config.js";

const VALID_SIZES = new Set(["low", "high"]);
const SAFE_CARD_ID_RE = /^[A-Za-z0-9._-]+$/;

export function getCardRemoteImageUrl(
  card: Pick<Card, "imageUris">,
  size: "low" | "high" = "high"
): string | null {
  if (!card.imageUris) return null;
  if (size === "low") {
    return card.imageUris.low ?? card.imageUris.high ?? (card.imageUris.base ? `${card.imageUris.base}/low.webp` : null);
  }
  return card.imageUris.high ?? card.imageUris.low ?? (card.imageUris.base ? `${card.imageUris.base}/high.webp` : null);
}

export async function getOrFetchCachedImage(
  card: Pick<Card, "id" | "imageUris">,
  size: string
): Promise<{ buffer: Buffer; contentType: string } | null> {
  const normalizedSize = size === "small" ? "low" : size === "normal" || size === "large" ? "high" : size;
  if (!SAFE_CARD_ID_RE.test(card.id) || !VALID_SIZES.has(normalizedSize)) {
    return null;
  }

  const safeFileBase = card.id.replace(/[^A-Za-z0-9._-]/g, "_");
  const prefix = safeFileBase.slice(0, 2).toLowerCase();
  const dir = path.join(config.imageCacheDir, prefix);
  const filePath = path.join(dir, `${safeFileBase}_${normalizedSize}.webp`);

  try {
    const buffer = await fs.readFile(filePath);
    return { buffer, contentType: "image/webp" };
  } catch {
    // Cache miss — fetch from TCGdex asset CDN
  }

  const remoteUrl = getCardRemoteImageUrl(card, normalizedSize as "low" | "high");
  if (!remoteUrl) return null;

  let response = await fetch(remoteUrl, {
    headers: {
      "User-Agent": config.tcgdexUserAgent,
    },
  });

  // Fallback to PNG if WebP is missing for an older set
  let contentType = "image/webp";
  if (!response.ok && remoteUrl.endsWith(".webp")) {
    const pngUrl = remoteUrl.replace(/\.webp$/, ".png");
    response = await fetch(pngUrl, {
      headers: {
        "User-Agent": config.tcgdexUserAgent,
      },
    });
    contentType = "image/png";
  }

  if (!response.ok) {
    return null;
  }

  const arrayBuffer = await response.arrayBuffer();
  const buffer = Buffer.from(arrayBuffer);

  try {
    await fs.mkdir(dir, { recursive: true });
    await fs.writeFile(filePath, buffer);
  } catch (err) {
    console.warn("Failed to cache image to disk:", err);
  }

  return { buffer, contentType };
}

export async function getImageCacheStats(): Promise<{
  directory: string;
  fileCount: number;
  totalBytes: number;
}> {
  let fileCount = 0;
  let totalBytes = 0;

  async function walk(dir: string) {
    let entries;
    try {
      entries = await fs.readdir(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const entry of entries) {
      const fullPath = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        await walk(fullPath);
      } else if (entry.isFile()) {
        fileCount++;
        const st = await fs.stat(fullPath).catch(() => null);
        if (st) totalBytes += st.size;
      }
    }
  }

  await walk(config.imageCacheDir);
  return {
    directory: config.imageCacheDir,
    fileCount,
    totalBytes,
  };
}
