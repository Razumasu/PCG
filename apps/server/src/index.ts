import cron from "node-cron";
import { config } from "./config.js";
import { pool, runMigrations } from "./db/index.js";
import { createApp } from "./app.js";
import { refreshAllPrices } from "./services/cardService.js";

async function start() {
  console.log("[pcg-vault] Running PostgreSQL migrations...");
  await runMigrations();
  console.log("[pcg-vault] Database ready.");

  const app = createApp();

  let scheduledTask: cron.ScheduledTask | null = null;
  if (config.priceSyncCron && cron.validate(config.priceSyncCron)) {
    scheduledTask = cron.schedule(config.priceSyncCron, () => {
      console.log("[pcg-vault] Running scheduled daily TCGdex price refresh...");
      refreshAllPrices()
        .then((run) => {
          console.log(`[pcg-vault] Scheduled price refresh ${run.status}: ${run.cardsUpdated} cards updated.`);
        })
        .catch((err) => {
          console.error("[pcg-vault] Scheduled price refresh failed:", err);
        });
    });
    console.log(`[pcg-vault] Daily price sync scheduled: ${config.priceSyncCron}`);
  }

  const server = app.listen(config.port, config.host, () => {
    console.log(`[pcg-vault] Web & API listening on http://${config.host}:${config.port}`);
    console.log(`[pcg-vault] MCP Streamable HTTP endpoint ready at http://${config.host}:${config.port}/mcp`);
  });

  const shutdown = async (signal: string) => {
    console.log(`[pcg-vault] Received ${signal}, shutting down...`);
    scheduledTask?.stop();
    server.close(async () => {
      await pool.end();
      process.exit(0);
    });
  };

  process.on("SIGINT", () => void shutdown("SIGINT"));
  process.on("SIGTERM", () => void shutdown("SIGTERM"));
}

start().catch((err) => {
  console.error("[pcg-vault] Startup failed:", err);
  process.exit(1);
});
