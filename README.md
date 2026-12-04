# PCG Vault

A self-hosted **Pokémon TCG** collection tracker, multi-format deck builder (**Standard, Expanded, Gym Leader Challenge (GLC), Casual**), **Cardmarket EUR** & **TCGplayer USD** market value tracker (powered by the free, keyless **[TCGdex](https://tcgdex.dev) API**), and **MCP Server** for AI-assisted deckbuilding — designed for LAN deployment in **Arcane** with **Node/TypeScript + React + PostgreSQL**.

## Features

- **Zero manual photo/text entry (via TCGdex):** Pulls high-res WebP/PNG card scans, HP, types, stages, abilities, attacks, weaknesses, resistances, retreat costs, regulation marks, format legalities, and daily **Cardmarket EUR** + **TCGplayer USD** prices directly from TCGdex (no API key required), caching card scans locally on disk.
- **Fast cataloging & PTCGL / CSV bulk import:** Search by name, TCGdex card ID (`sv03.5-006`), or official Set + Collector Number (`MEW 006`, `OBF 125`), pick exact printings visually across sets, or bulk import official **PTCGL / Limitless** decklists and CSV exports (Collectr, TCGplayer, Dragon Shield Pokémon, PCG Vault).
- **Multi-dimensional collection search:** Filter by card name, ability/attack/trainer rules text, Category (*Pokémon*, *Trainer*, *Energy*), Pokémon Types (*Any*, *Within*, or *Exact*), Evolution Stage, Trainer Subtype (*Item*, *Supporter*, *Stadium*, *Tool*), HP range, Rarity, Regulation Mark (`G`/`H`/`I`), Set, Format Legality (*Standard*, *Expanded*, *GLC*), Finish (*Normal*, *Reverse Holo*, *Holo*, *1st Edition*, *Promo*), Condition, Storage Location, EUR Price, or *"Only cards not in active decks"*.
- **Multi-format Pokémon Deck Lab:** Live rules validator for **Standard** (60 cards, 4-of, 1 ACE SPEC, 1 Radiant, ≥1 Basic Pokémon), **Expanded**, **Gym Leader Challenge (GLC)** (60-card mono-type singleton with no Rule Box or ACE SPEC cards), and **Casual**. Includes Pokémon/Trainer/Energy ratios, hypergeometric **Opening-Hand Basic Pokémon Odds**, attack energy curve, energy demand vs. supply, Owned vs. Missing shopping list (with EUR cost to complete), shared-staple detection, PTCGL import/export, strategy notes, and an **Opening Hand + 6 Prize Cards Simulator** with automatic Mulligan detection.
- **Built-in MCP Server (`/mcp`):** Exposes a Streamable HTTP MCP endpoint on the same port so your AI agents on the LAN can inspect your collection, search TCGdex, find synergies, validate decks, and collaboratively create or refine decks.

---

## Deploying in Arcane (Docker Compose)

PCG Vault runs in **2 containers**: `app` (Node/TS API + React UI + MCP server) and `db` (`postgres:17-alpine`). Database migrations run automatically on startup.

### Option A: GitOps / Build from Repo (Recommended)
1. In **Arcane**, create a new Project/Stack connected to `https://github.com/Razumasu/PCG` using [`compose.yaml`](./compose.yaml).
2. Set your environment variables (see [`.env.example`](./.env.example)), especially `POSTGRES_PASSWORD` and `PORT` (defaults to `3000`; set e.g. `3001` if running alongside MTG Vault).
3. Deploy! Open `http://<your-server-ip>:<PORT>`.

### Option B: Prebuilt GHCR Image
Use [`compose.ghcr.yaml`](./compose.ghcr.yaml) to pull `ghcr.io/razumasu/pcg:latest` built automatically by GitHub Actions on every push to `main`.

---

## Connecting AI Agents via MCP

The MCP server runs on **Streamable HTTP** at:

```text
http://<your-server-ip>:3000/mcp
```

Add this to your MCP client (Claude Code, Cursor, Codex, T3 Code, etc.):

```json
{
  "mcpServers": {
    "pcg-vault": {
      "type": "streamable-http",
      "url": "http://<your-server-ip>:3000/mcp"
    }
  }
}
```

### MCP Tools Exposed
- **Read & Research:** `get_collection_summary`, `search_collection`, `find_synergies_in_collection`, `get_card_details`, `search_tcgdex`, `list_decks`, `get_deck`, `validate_deck`
- **Collaborative Deckbuilding:** `create_deck`, `update_deck_cards`, `update_deck_metadata`
- **Collection Writes (opt-in):** `manage_collection` is disabled by default (`MCP_ALLOW_COLLECTION_WRITE=false`) so agents can build decks freely without accidentally altering your physical inventory unless you opt in.
- **Optional Auth:** Set `MCP_API_KEY` in your stack environment if you want to require `Authorization: Bearer <key>` on `/mcp`.

---

## Local Development

```bash
pnpm install
# Start Postgres (or point DATABASE_URL at an existing instance)
docker compose up -d db
# Run API + Vite dev server with hot reload
pnpm dev
```

Run checks:
```bash
pnpm build && pnpm typecheck && pnpm test
```
