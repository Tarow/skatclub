import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { defineConfig } from '@playwright/test';

const PORT = 3399;
const DB = join(tmpdir(), 'skat-e2e.db');

export default defineConfig({
  testDir: 'e2e',
  fullyParallel: false,
  workers: 1,
  forbidOnly: !!process.env.CI,
  reporter: process.env.CI ? 'github' : 'list',
  use: {
    baseURL: `http://127.0.0.1:${PORT}`,
    locale: 'de-DE',
    trace: 'retain-on-failure',
    // NixOS can't run Playwright's downloaded browsers; the devshell points this at its own Chromium
    launchOptions: process.env.E2E_CHROMIUM ? { executablePath: process.env.E2E_CHROMIUM } : {},
  },
  // the built app on a fresh database, as the Docker image runs it
  webServer: {
    command: `rm -f ${DB} ${DB}-wal ${DB}-shm && node apps/server/dist/index.js`,
    url: `http://127.0.0.1:${PORT}/api/health`,
    reuseExistingServer: false,
    env: {
      PORT: String(PORT),
      SKAT_DB: DB,
      SKAT_WEB_DIST: join(import.meta.dirname, 'apps/web/dist'),
      ADMIN_USERNAME: 'chef',
      ADMIN_PASSWORD: 'e2e-admin-pass',
    },
  },
});
