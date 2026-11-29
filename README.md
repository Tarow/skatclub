# Skatclub

Online Skat for a table of 3+ players: three play each hand, the rest watch until the rotation brings them in.

## Development

All tooling comes from the Nix devshell:

```sh
nix develop            # or: direnv allow
pnpm install
pnpm --filter @skat/server dev   # API + WebSocket on :3210 (SQLite file skat.db, override with SKAT_DB)
pnpm --filter @skat/web dev      # Vite on :5173, proxies /api and /ws to :3210
pnpm test                        # engine unit tests + server integration tests
pnpm typecheck
pnpm lint                        # ESLint
pnpm format                      # Prettier (CI runs format:check)
pnpm build                       # web app + bundled server (apps/server/dist/index.js)
```

CI (`.github/workflows/ci.yml`) runs format check, lint, typecheck, tests and build on every pull request, then builds the Docker image for amd64 and arm64. Pushes to `main` publish `ghcr.io/<owner>/skat:edge`; a `v*` tag publishes the version tags and `latest`. Renovate (`renovate.json`) opens dependency PRs every Monday; patch and minor updates merge themselves once CI is green, majors wait for review. TypeScript stays at 6 for the root and the web app, because typescript-eslint and svelte-check need its JS API; engine and server typecheck with TypeScript 7.

The database schema is created by a single initial migration (`apps/server/src/db.ts`). Databases from before 0.1.0 are not supported: delete them.

`.mcp.json` starts the Playwright MCP through `nix develop`, so it always uses the Nix Chromium (`PLAYWRIGHT_MCP_EXECUTABLE_PATH`).

## Deployment

The Docker image runs the bundled server as the unprivileged `node` user, keeps the SQLite database in the `/data` volume and reports health at `/api/health`. `compose.yaml` is an example behind a reverse proxy.

```sh
docker run -d -p 3210:3210 -v skat-data:/data -e PUBLIC_URL=https://skat.example.org -e TRUST_PROXY=1 ghcr.io/<owner>/skat
```

Without Docker: `pnpm build`, then `pnpm --filter @skat/server start` (serves `apps/web/dist`).

| Variable                  | Meaning                                                                                                                                                                             | Default                                |
| ------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------- |
| `PORT`, `HOST`            | Listen address                                                                                                                                                                      | `3210`, `127.0.0.1` (image: `0.0.0.0`) |
| `SKAT_DB`                 | SQLite file                                                                                                                                                                         | `skat.db` (image: `/data/skat.db`)     |
| `SKAT_WEB_DIST`           | Built web app to serve                                                                                                                                                              | `apps/web/dist` (image: `/app/web`)    |
| `TRUST_PROXY`             | Trust `X-Forwarded-*` from a reverse proxy: `true`, a hop count, or comma-separated proxy addresses/CIDRs. Needed for correct client addresses (rate limits) and `https` detection. | `false`                                |
| `SKAT_RECONNECT_GRACE_MS` | How long a running hand waits for a disconnected player before it is re-dealt without them                                                                                          | `30000`                                |

Logins are limited to 10 attempts per 15 minutes per address and account name, registrations to 20 per hour and address. Behind a reverse proxy, set `TRUST_PROXY`, otherwise every client shares the proxy's address. A running hand lives in memory and is lost on restart; finished hands are stored.

## Accounts and login

All variables are optional. A value set in the environment wins over the admin UI (Einstellungen › Verwaltung › Anmeldung), which then shows it locked; anything left unset can be changed there and is stored in the database.

| Variable                                                  | Meaning                                                                                                                                     | Default                       |
| --------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------- |
| `PUBLIC_URL`                                              | External base URL, e.g. `https://skat.example.org`. Builds the OIDC redirect URI and enables `Secure` cookies for `https`.                  | taken from the request        |
| `REGISTRATION_ENABLED`                                    | Open self-registration                                                                                                                      | `true`                        |
| `PASSWORD_LOGIN_ENABLED`                                  | Login with username and password; off means OIDC only (also closes registration)                                                            | `true`                        |
| `ADMIN_USERNAME`, `ADMIN_PASSWORD`                        | Admin account, created at startup if missing; its role and password are reset to these values on every start                                | –                             |
| `ADMIN_EMAIL`                                             | Email of that admin, synced on every start; lets the admin's first OIDC login link by email                                                 | `<username>@localhost`        |
| `OIDC_ISSUER_URL`, `OIDC_CLIENT_ID`, `OIDC_CLIENT_SECRET` | OIDC client (confidential, `client_secret_basic`, PKCE). Setting the issuer switches OIDC on.                                               | –                             |
| `OIDC_ENABLED`                                            | Force OIDC on or off                                                                                                                        | on when the issuer is set     |
| `OIDC_PROVIDER_NAME`                                      | Name on the login button: "Mit Authelia anmelden"                                                                                           | `SSO`                         |
| `OIDC_AUTO_CREATE`                                        | Create accounts for unknown OIDC users, independent of `REGISTRATION_ENABLED`                                                               | `false`                       |
| `OIDC_USERNAME_CLAIM`                                     | Claim used to suggest the username of auto-created accounts                                                                                 | `preferred_username`          |
| `OIDC_ADMIN_CLAIM`, `OIDC_ADMIN_VALUE`                    | e.g. `groups` / `skatclub_admin`: OIDC users whose claim contains the value become admin, everyone else member. Synced on every OIDC login. | role not synced               |
| `OIDC_SCOPES`                                             | Requested scopes                                                                                                                            | `openid profile email groups` |

Register `${PUBLIC_URL}/api/auth/oidc/callback` as the redirect URI at the provider. Every account has a unique email address. An OIDC login first looks for the account linked to the same issuer and subject (`iss`/`sub`). Only if there is none, and the provider sends `email` with `email_verified: true`, it looks for an account with that email and links it; from then on only `iss`/`sub` count, so later email changes on either side keep the link, and another provider account that later shows the same email can't take it over. Without a match, the account is auto-created from the verified email if allowed. Keycloak and Authelia send both claims with the `email` scope. Users can link or unlink the provider themselves in "Mein Konto"; every account keeps at least one login method. Accounts created by an admin get a one-time password that must be replaced at first login; if that first login goes through the provider instead, the one-time password is dropped. Deleted accounts keep their games, shown as "Name (gelöscht)".

## Layout

- `packages/engine`: pure rules (bidding, Skat, declaration, Kontra/Re, play, game value, Ramsch, Bock, rotation, scoring modes), shared protocol types
- `apps/server`: Fastify + WebSocket, authoritative table state, accounts, SQLite persistence
- `apps/web`: Svelte 5 client ("Vereinsfarben" design: tokens in `src/styles/tokens.css`, Archivo type)
  - `src/styles/tokens.css`: every colour, type size, spacing, radius, shadow, card size, duration and z-layer
  - `src/components/PlayingCard.svelte`, `SuitIcon.svelte`/`SuitGlyph.svelte`: card art for the French tournament deck and the German deck (Eichel, Grün, Herz, Schellen); court figures are drawn by `CourtArt.svelte` from the per-card table in `src/lib/courts.ts`; the deck is a per-device setting (`src/lib/settings.svelte.ts`, `src/lib/deck.ts`)
  - `src/components/table/`: the game table, split into seats, hand, trick, phase track, action dock, result overlay and side rail
  - `src/lib/cardMotion.ts`: shared card transitions (hand to trick, trick to winner); all motion respects reduced-motion

## Data for analysis

Every finished hand is stored in `hands` (indexed columns + `record_json` with the seed, the full deal, the bid log, Skat and discards, every trick and per-action timestamps), plus per-player rows in `hand_players` (role, card points, tricks, score delta). `GET /api/tables/:id/hands/:no` returns the full record.
