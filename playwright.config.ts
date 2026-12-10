import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { defineConfig } from '@playwright/test';

const SMOKE_PORT = 3399;
const GAME_PORT = 3398;
const run = `${process.pid}`;
const SMOKE_DB = join(tmpdir(), `skat-e2e-smoke-${run}.db`);
const GAME_DB = join(tmpdir(), `skat-e2e-game-${run}.db`);
const WEB_DIST = join(import.meta.dirname, 'apps/web/dist');

export default defineConfig({
  testDir: 'e2e',
  forbidOnly: !!process.env.CI,
  // each game test drives three browsers through a whole hand
  timeout: 120_000,
  workers: process.env.CI ? 2 : 3,
  reporter: process.env.CI ? [['github'], ['html', { open: 'never' }]] : 'list',
  use: {
    locale: 'de-DE',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    // NixOS can't run Playwright's downloaded browsers; the devshell points this at its own Chromium
    launchOptions: process.env.E2E_CHROMIUM ? { executablePath: process.env.E2E_CHROMIUM } : {},
  },
  projects: [
    {
      // the built app on a fresh database, as the Docker image runs it; its tests share users, so they run in order
      name: 'smoke',
      testMatch: 'smoke.spec.ts',
      fullyParallel: false,
      use: { baseURL: `http://127.0.0.1:${SMOKE_PORT}` },
    },
    {
      // the same app with scripted deals (e2e/support/server.ts); every test has its own table, so they run in parallel
      name: 'game',
      testDir: 'e2e/game',
      fullyParallel: true,
      // no card animations: a hand re-laid out mid-click would make the click land on a neighbour
      use: {
        baseURL: `http://127.0.0.1:${GAME_PORT}`,
        viewport: { width: 1600, height: 1000 },
        reducedMotion: 'reduce',
      },
    },
  ],
  webServer: [
    {
      command: `rm -f ${SMOKE_DB}* && node apps/server/dist/index.js`,
      url: `http://127.0.0.1:${SMOKE_PORT}/api/health`,
      reuseExistingServer: false,
      env: {
        PORT: String(SMOKE_PORT),
        SKAT_DB: SMOKE_DB,
        SKAT_WEB_DIST: WEB_DIST,
        ADMIN_USERNAME: 'chef',
        ADMIN_PASSWORD: 'e2e-admin-pass',
      },
    },
    {
      command: `rm -f ${GAME_DB}* && cd apps/server && npx tsx ../../e2e/support/server.ts`,
      url: `http://127.0.0.1:${GAME_PORT}/api/health`,
      reuseExistingServer: false,
      env: { PORT: String(GAME_PORT), SKAT_DB: GAME_DB, SKAT_WEB_DIST: WEB_DIST, GUESTS_ENABLED: 'true' },
    },
  ],
});
