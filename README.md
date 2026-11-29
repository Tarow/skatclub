# Skatclub

Online Skat for a table of 3+ players: three play each hand, the rest watch until the rotation brings them in.

## Development

All tooling comes from the Nix devshell:

```sh
nix develop            # or: direnv allow
pnpm install
pnpm --filter @skat/server dev   # API + WebSocket on :3210 (SQLite file skat.db, override with SKAT_DB)
pnpm --filter @skat/web dev      # Vite on :5173, proxies /api and /ws to :3210
pnpm test                        # engine unit tests + server integration test
pnpm typecheck
```

Production: `pnpm --filter @skat/web build`, then `pnpm --filter @skat/server start` serves `apps/web/dist`.

Start Claude Code from inside the devshell, so the Playwright MCP picks up the Nix Chromium (`PLAYWRIGHT_MCP_EXECUTABLE_PATH`).

## Layout

- `packages/engine`: pure rules (bidding, Skat, declaration, Kontra/Re, play, game value, Ramsch, Bock, rotation, scoring modes), shared protocol types
- `apps/server`: Fastify + WebSocket, authoritative table state, accounts, SQLite persistence
- `apps/web`: Svelte 5 client ("Vereinsfarben" design: tokens in `src/styles/tokens.css`, Archivo type)
  - `src/styles/tokens.css`: every colour, type size, spacing, radius, shadow, card size, duration and z-layer
  - `src/components/PlayingCard.svelte`, `SuitIcon.svelte`/`SuitGlyph.svelte`: card art for the French tournament deck and the German deck (Eichel, Grün, Herz, Schellen); court figures are drawn by `CourtArt.svelte` from the per-card table in `src/lib/courts.ts`; the deck is a per-device setting (`src/lib/settings.svelte.ts`, `src/lib/deck.ts`)
  - `src/components/table/`: the game table, split into seats, hand, trick, phase track, action dock, result overlay and side rail
  - `src/lib/cardMotion.ts`: shared card transitions (hand to trick, trick to winner); all motion respects reduced-motion

## End-to-end checks

With Claude Code started inside the devshell, the Playwright MCP can drive four players:

- `e2e/mcp-setup.js` logs in anna, ben, cora and dirk (password `secret123`) at a fresh table
- `e2e/mcp-driver.js` plays one hand through the UI; configure it via `window.__drive` (see the file header)

## Data for analysis

Every finished hand is stored in `hands` (indexed columns + `record_json` with the seed, the full deal, the bid log, Skat and discards, every trick and per-action timestamps), plus per-player rows in `hand_players` (role, card points, tricks, score delta). `GET /api/tables/:id/hands/:no` returns the full record.
