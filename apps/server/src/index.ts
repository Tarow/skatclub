import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { buildApp } from './app.ts';
import { loadAuthEnv, parseTrustProxy } from './config.ts';

function int(name: string, fallback: number): number {
  const raw = process.env[name]?.trim();
  if (!raw) return fallback;
  const n = Number(raw);
  if (!Number.isInteger(n) || n < 0) throw new Error(`${name} must be a non-negative integer, got "${raw}"`);
  return n;
}

// the same relative path works from src/ (tsx) and from the bundled dist/
const staticDir = process.env.SKAT_WEB_DIST ?? fileURLToPath(new URL('../../web/dist', import.meta.url));
const app = await buildApp({
  dbPath: process.env.SKAT_DB ?? 'skat.db',
  staticDir: existsSync(staticDir) ? staticDir : undefined,
  logger: true,
  reconnectGraceMs: int('SKAT_RECONNECT_GRACE_MS', 30_000),
  archiveAfterMs: int('SKAT_ARCHIVE_AFTER_MS', 2 * 60 * 60 * 1000),
  trustProxy: parseTrustProxy(process.env.TRUST_PROXY),
  auth: loadAuthEnv(process.env),
});
if (!existsSync(staticDir)) app.log.warn(`No web build at ${staticDir}; serving the API only`);

for (const signal of ['SIGINT', 'SIGTERM'] as const)
  process.once(signal, () => {
    app.log.info(`${signal} received, shutting down`);
    app.close().then(
      () => process.exit(0),
      (e: unknown) => {
        app.log.error(e);
        process.exit(1);
      },
    );
  });

await app.listen({ port: int('PORT', 3210), host: process.env.HOST ?? '127.0.0.1' });
