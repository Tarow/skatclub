// E2E-only entry point: the production app with scripted deals for tables named `e2e:<scenario>`.
// Every other table is dealt at random, as in production. Nothing here ships in the server bundle.
import { buildApp } from '../../apps/server/src/app.ts';
import { loadAuthEnv } from '../../apps/server/src/config.ts';
import { randomDeals } from '../../apps/server/src/game/table.ts';
import { scriptedDeal } from './deals.ts';

const app = await buildApp({
  dbPath: process.env.SKAT_DB ?? ':memory:',
  staticDir: process.env.SKAT_WEB_DIST,
  auth: loadAuthEnv(process.env),
  dealSource: (table) => scriptedDeal(table.name, table.handNo) ?? randomDeals(table),
});
await app.listen({ port: Number(process.env.PORT), host: '127.0.0.1' });
