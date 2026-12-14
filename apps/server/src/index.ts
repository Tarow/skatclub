import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { buildApp } from './app.ts';
import { loadServerEnv } from './config.ts';

const env = loadServerEnv(process.env);
// the same relative path works from src/ (tsx) and from the bundled dist/
const staticDir = env.webDist ?? fileURLToPath(new URL('../../web/dist', import.meta.url));
const app = await buildApp({
  dbPath: env.dbPath,
  staticDir: existsSync(staticDir) ? staticDir : undefined,
  logger: true,
  reconnectGraceMs: env.reconnectGraceMs,
  archiveAfterMs: env.archiveAfterMs,
  trustProxy: env.trustProxy,
  auth: env.auth,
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

await app.listen({ port: env.port, host: env.host });
