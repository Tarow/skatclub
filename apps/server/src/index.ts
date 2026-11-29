import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { buildApp } from './app.ts';
import { loadAuthEnv } from './config.ts';

const staticDir = fileURLToPath(new URL('../../web/dist', import.meta.url));
const app = await buildApp({
  dbPath: process.env.SKAT_DB ?? 'skat.db',
  staticDir: existsSync(staticDir) ? staticDir : undefined,
  logger: true,
  reconnectGraceMs: process.env.SKAT_RECONNECT_GRACE_MS ? Number(process.env.SKAT_RECONNECT_GRACE_MS) : undefined,
  auth: loadAuthEnv(process.env),
});
await app.listen({ port: Number(process.env.PORT ?? 3210), host: process.env.HOST ?? '127.0.0.1' });
