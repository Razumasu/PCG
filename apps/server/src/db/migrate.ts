import { pool, runMigrations } from "./index.js";

async function main() {
  console.log("Running database migrations...");
  await runMigrations();
  console.log("Database migrations complete.");
  await pool.end();
}

main().catch((err) => {
  console.error("Migration failed:", err);
  process.exit(1);
});
