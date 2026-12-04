import pg from "pg";
import { drizzle } from "drizzle-orm/node-postgres";
import { config } from "../config.js";
import * as schema from "./schema.js";

export const pool = new pg.Pool({
  connectionString: config.databaseUrl,
  max: 15,
  idleTimeoutMillis: 30_000,
});

export const db = drizzle(pool, { schema });

export async function runMigrations(): Promise<void> {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");

    await client.query(`CREATE EXTENSION IF NOT EXISTS pgcrypto;`);
    await client.query(`CREATE EXTENSION IF NOT EXISTS pg_trgm;`);

    await client.query(`
      CREATE TABLE IF NOT EXISTS cards (
        id TEXT PRIMARY KEY,
        card_key TEXT NOT NULL,
        name TEXT NOT NULL,
        set_id TEXT NOT NULL,
        set_code TEXT NOT NULL,
        set_name TEXT NOT NULL,
        series_name TEXT,
        local_id TEXT NOT NULL,
        lang TEXT NOT NULL DEFAULT 'en',
        category TEXT NOT NULL DEFAULT 'Pokemon',
        types TEXT[] NOT NULL DEFAULT '{}',
        hp INTEGER,
        stage TEXT,
        suffix TEXT,
        evolve_from TEXT,
        trainer_type TEXT,
        energy_type TEXT,
        rarity TEXT NOT NULL DEFAULT 'Common',
        regulation_mark TEXT,
        illustrator TEXT,
        dex_ids INTEGER[] NOT NULL DEFAULT '{}',
        abilities JSONB NOT NULL DEFAULT '[]'::jsonb,
        attacks JSONB NOT NULL DEFAULT '[]'::jsonb,
        weaknesses JSONB NOT NULL DEFAULT '[]'::jsonb,
        resistances JSONB NOT NULL DEFAULT '[]'::jsonb,
        retreat INTEGER,
        effect TEXT,
        description TEXT,
        rules_text TEXT,
        variants JSONB NOT NULL DEFAULT '{"normal":true,"reverse":false,"holo":false,"firstEdition":false,"wPromo":false}'::jsonb,
        legalities JSONB NOT NULL DEFAULT '{}'::jsonb,
        released_at TEXT,
        image_uris JSONB,
        price_eur DOUBLE PRECISION,
        price_eur_holo DOUBLE PRECISION,
        price_eur_low DOUBLE PRECISION,
        price_eur_trend DOUBLE PRECISION,
        price_usd DOUBLE PRECISION,
        price_usd_holo DOUBLE PRECISION,
        price_usd_reverse DOUBLE PRECISION,
        price_usd_first_ed DOUBLE PRECISION,
        cardmarket_id INTEGER,
        tcgplayer_id INTEGER,
        tcgdex_uri TEXT,
        price_updated_at TIMESTAMPTZ,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
    `);

    await client.query(`CREATE INDEX IF NOT EXISTS cards_card_key_idx ON cards (card_key);`);
    await client.query(`CREATE INDEX IF NOT EXISTS cards_set_local_idx ON cards (set_id, local_id);`);
    await client.query(`CREATE INDEX IF NOT EXISTS cards_set_code_local_idx ON cards (set_code, local_id);`);
    await client.query(`CREATE INDEX IF NOT EXISTS cards_category_idx ON cards (category);`);
    await client.query(`CREATE INDEX IF NOT EXISTS cards_hp_idx ON cards (hp);`);
    await client.query(`CREATE INDEX IF NOT EXISTS cards_rarity_idx ON cards (rarity);`);
    await client.query(`CREATE INDEX IF NOT EXISTS cards_name_trgm_idx ON cards USING GIN (name gin_trgm_ops);`);
    await client.query(`CREATE INDEX IF NOT EXISTS cards_types_gin_idx ON cards USING GIN (types);`);
    await client.query(`CREATE INDEX IF NOT EXISTS cards_legalities_gin_idx ON cards USING GIN (legalities);`);

    await client.query(`
      CREATE TABLE IF NOT EXISTS collection_items (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        card_id TEXT NOT NULL REFERENCES cards(id) ON DELETE CASCADE,
        quantity INTEGER NOT NULL DEFAULT 1 CHECK (quantity > 0),
        finish TEXT NOT NULL DEFAULT 'normal',
        condition TEXT NOT NULL DEFAULT 'NM',
        language TEXT NOT NULL DEFAULT 'en',
        location TEXT NOT NULL DEFAULT 'Unsorted',
        purchase_price_eur DOUBLE PRECISION,
        notes TEXT,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
    `);

    await client.query(`
      CREATE UNIQUE INDEX IF NOT EXISTS collection_items_unique_slot_idx
      ON collection_items (card_id, finish, condition, language, location);
    `);
    await client.query(`CREATE INDEX IF NOT EXISTS collection_items_card_id_idx ON collection_items (card_id);`);
    await client.query(`CREATE INDEX IF NOT EXISTS collection_items_location_idx ON collection_items (location);`);

    await client.query(`
      CREATE TABLE IF NOT EXISTS card_price_snapshots (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        card_id TEXT NOT NULL REFERENCES cards(id) ON DELETE CASCADE,
        recorded_date DATE NOT NULL,
        price_eur DOUBLE PRECISION,
        price_eur_holo DOUBLE PRECISION,
        price_usd DOUBLE PRECISION,
        price_usd_holo DOUBLE PRECISION
      );
    `);

    await client.query(`
      CREATE UNIQUE INDEX IF NOT EXISTS card_price_snapshots_card_date_idx
      ON card_price_snapshots (card_id, recorded_date);
    `);
    await client.query(`CREATE INDEX IF NOT EXISTS card_price_snapshots_date_idx ON card_price_snapshots (recorded_date);`);

    await client.query(`
      CREATE TABLE IF NOT EXISTS decks (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        name TEXT NOT NULL,
        format TEXT NOT NULL DEFAULT 'standard',
        description TEXT NOT NULL DEFAULT '',
        tags TEXT[] NOT NULL DEFAULT '{}',
        status TEXT NOT NULL DEFAULT 'active',
        cover_card_id TEXT REFERENCES cards(id) ON DELETE SET NULL,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
    `);

    await client.query(`
      CREATE TABLE IF NOT EXISTS deck_cards (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        deck_id UUID NOT NULL REFERENCES decks(id) ON DELETE CASCADE,
        card_id TEXT NOT NULL REFERENCES cards(id) ON DELETE CASCADE,
        quantity INTEGER NOT NULL DEFAULT 1 CHECK (quantity > 0),
        board TEXT NOT NULL DEFAULT 'mainboard',
        category TEXT,
        notes TEXT,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
    `);

    await client.query(`
      CREATE UNIQUE INDEX IF NOT EXISTS deck_cards_deck_card_board_idx
      ON deck_cards (deck_id, card_id, board);
    `);
    await client.query(`CREATE INDEX IF NOT EXISTS deck_cards_deck_id_idx ON deck_cards (deck_id);`);
    await client.query(`CREATE INDEX IF NOT EXISTS deck_cards_card_id_idx ON deck_cards (card_id);`);

    await client.query(`
      CREATE TABLE IF NOT EXISTS sync_runs (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        kind TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'running',
        cards_updated INTEGER NOT NULL DEFAULT 0,
        error_message TEXT,
        started_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        finished_at TIMESTAMPTZ
      );
    `);

    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}
