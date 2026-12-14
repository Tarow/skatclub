import { idParams, myStats, myStatsQuery, stats } from '@skat/api';
import type { Ctx } from '../context.ts';
import { myStatsFor, statsFor } from '../db/stats.ts';
import { fail } from '../http/errors.ts';
import { type App, responds } from '../http/zod.ts';

export function registerStatsRoutes(app: App, ctx: Ctx) {
  const { db } = ctx;

  app.get('/api/users/:id/stats', { schema: { params: idParams, response: responds(stats) } }, async (req) => {
    await ctx.requireAccount(req);
    return statsFor(db, req.params.id) ?? fail('not_found');
  });

  const myRoute = { schema: { querystring: myStatsQuery, response: responds(myStats) } };
  app.get('/api/me/stats', myRoute, async (req) => {
    const me = await ctx.requireAccount(req);
    return myStatsFor(db, me.id, req.query.year, req.query.tz);
  });
}
