import "dotenv/config";
import path from "node:path";

export const config = {
  port: Number.parseInt(process.env.PORT ?? "3000", 10),
  host: process.env.HOST ?? "0.0.0.0",
  databaseUrl:
    process.env.DATABASE_URL ??
    `postgresql://${process.env.POSTGRES_USER ?? "pcg"}:${process.env.POSTGRES_PASSWORD ?? "pcg"}@${process.env.POSTGRES_HOST ?? "localhost"}:${process.env.POSTGRES_PORT ?? "5432"}/${process.env.POSTGRES_DB ?? "pcg_vault"}`,
  imageCacheDir: path.resolve(process.env.IMAGE_CACHE_DIR ?? "./data/images"),
  defaultCurrency: (process.env.DEFAULT_CURRENCY ?? "EUR").toUpperCase(),
  tcgdexLang: (process.env.TCGDEX_LANG ?? "en").trim().toLowerCase(),
  priceSyncCron: (process.env.PRICE_SYNC_CRON ?? "0 4 * * *").trim(),
  mcpApiKey: (process.env.MCP_API_KEY ?? "").trim(),
  mcpAllowCollectionWrite: (process.env.MCP_ALLOW_COLLECTION_WRITE ?? "false").toLowerCase() === "true",
  tcgdexUserAgent: process.env.TCGDEX_USER_AGENT ?? "PCGVault/1.0 (SelfHosted)",
  webDistDir: process.env.WEB_DIST_DIR
    ? path.resolve(process.env.WEB_DIST_DIR)
    : path.resolve(import.meta.dirname, "../../web/dist"),
};
