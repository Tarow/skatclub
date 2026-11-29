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

## Accounts and login

All variables are optional. A value set in the environment wins over the admin UI (Einstellungen › Verwaltung › Anmeldung), which then shows it locked; anything left unset can be changed there and is stored in the database.

| Variable | Meaning | Default |
|---|---|---|
| `PUBLIC_URL` | External base URL, e.g. `https://skat.example.org`. Builds the OIDC redirect URI and enables `Secure` cookies for `https`. | taken from the request |
| `REGISTRATION_ENABLED` | Open self-registration | `true` |
| `PASSWORD_LOGIN_ENABLED` | Login with username and password; off means OIDC only (also closes registration) | `true` |
| `ADMIN_USERNAME`, `ADMIN_PASSWORD` | Admin account, created at startup if missing; its role and password are reset to these values on every start | – |
| `ADMIN_EMAIL` | Email of that admin, synced on every start; lets the admin's first OIDC login link by email | `<username>@localhost` |
| `OIDC_ISSUER_URL`, `OIDC_CLIENT_ID`, `OIDC_CLIENT_SECRET` | OIDC client (confidential, `client_secret_basic`, PKCE). Setting the issuer switches OIDC on. | – |
| `OIDC_ENABLED` | Force OIDC on or off | on when the issuer is set |
| `OIDC_PROVIDER_NAME` | Name on the login button: "Mit Authelia anmelden" | `SSO` |
| `OIDC_AUTO_CREATE` | Create accounts for unknown OIDC users, independent of `REGISTRATION_ENABLED` | `false` |
| `OIDC_USERNAME_CLAIM` | Claim used to suggest the username of auto-created accounts | `preferred_username` |
| `OIDC_ADMIN_CLAIM`, `OIDC_ADMIN_VALUE` | e.g. `groups` / `skatclub_admin`: OIDC users whose claim contains the value become admin, everyone else member. Synced on every OIDC login. | role not synced |
| `OIDC_SCOPES` | Requested scopes | `openid profile email groups` |

Register `${PUBLIC_URL}/api/auth/oidc/callback` as the redirect URI at the provider. Every account has a unique email address. An OIDC login first looks for the account linked to the same issuer and subject (`iss`/`sub`). Only if there is none, and the provider sends `email` with `email_verified: true`, it looks for an account with that email and links it; from then on only `iss`/`sub` count, so later email changes on either side keep the link, and another provider account that later shows the same email can't take it over. Without a match, the account is auto-created from the verified email if allowed. Keycloak and Authelia send both claims with the `email` scope. Users can link or unlink the provider themselves in "Mein Konto"; every account keeps at least one login method. Accounts created by an admin get a one-time password that must be replaced at first login; if that first login goes through the provider instead, the one-time password is dropped. Deleted accounts keep their games, shown as "Name (gelöscht)".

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
