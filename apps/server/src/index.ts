import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { buildApp } from './app.ts';

const staticDir = fileURLToPath(new URL('../../web/dist', import.meta.url));
const app = await buildApp({
  dbPath: process.env.SKAT_DB ?? 'skat.db',
  staticDir: existsSync(staticDir) ? staticDir : undefined,
  logger: true,
});
await app.listen({ port: Number(process.env.PORT ?? 3210), host: process.env.HOST ?? '127.0.0.1' });
