import { archivedList, codeParams, created, createTable, hand, handParams, pageQuery, tableList } from '@skat/api';
import { DEFAULT_SETTINGS } from '@skat/engine';
import type { InviteLimiter } from '../auth/guests.ts';
import type { Ctx } from '../context.ts';
import { archivedFor } from '../db/archive.ts';
import { query } from '../db/db.ts';
import type { GameHub } from '../game/hub.ts';
import { everMember } from '../game/table.ts';
import type { TableManager } from '../game/tableManager.ts';
import { fail } from '../http/errors.ts';
import { RATE_LIMITS } from '../http/rateLimits.ts';
import { type App, responds } from '../http/zod.ts';

export interface TableDeps {
  manager: TableManager;
  hub: GameHub;
  invites: InviteLimiter;
}

/** The lobby's tables, the archive and stored hands; playing itself goes over the game socket. */
export function registerTableRoutes(app: App, ctx: Ctx, { manager, hub, invites }: TableDeps) {
  const { db } = ctx;

  app.get('/api/tables', { schema: { response: responds(tableList) } }, async (req) => {
    const u = await ctx.requireUser(req);
    // guests only see the tables they were invited to
    const tables = manager.list(u.id);
    return u.isGuest ? tables.filter((t) => t.seats.some((s) => s.userId === u.id)) : tables;
  });

  const archivedRoute = { schema: { querystring: pageQuery, response: responds(archivedList) } };
  app.get('/api/tables/archived', archivedRoute, async (req) => {
    const u = await ctx.requireAccount(req);
    return archivedFor(db, u.id, req.query.offset);
  });

  const codeRoute = { schema: { params: codeParams, response: responds(created) } };
  app.get('/api/tables/code/:code', codeRoute, async (req) => {
    await ctx.requireUser(req);
    if (invites.blocked(req.ip)) fail('rate_limited');
    const t = manager.byCode(req.params.code);
    if (t) return { id: t.id };
    invites.failed(req.ip);
    return fail('table_not_found');
  });

  const createRoute = {
    config: { rateLimit: RATE_LIMITS.createTable },
    schema: { body: createTable, response: responds(created) },
  } as const;
  app.post('/api/tables', createRoute, async (req) => {
    const u = await ctx.requireAccount(req);
    const { name, settings, bots } = req.body;
    const t = manager.create(u.id, u.displayName, name, settings ?? DEFAULT_SETTINGS, bots);
    hub.adopt(t);
    return { id: t.id };
  });

  // the full replayable record of a single hand, for analysis tooling
  const handRoute = { schema: { params: handParams, response: responds(hand) } };
  app.get('/api/tables/:id/hands/:no', handRoute, async (req) => {
    const u = await ctx.requireUser(req);
    const { id, no } = req.params;
    if (u.isGuest && !everMember(db, id, u.id)) fail('guest_forbidden');
    // training tables are private to their owner
    if (manager.tables.get(id)?.bots && !everMember(db, id, u.id)) fail('not_found');
    const row = query<{ record_json: string; result_json: string }>(
      db,
      'SELECT record_json, result_json FROM hands WHERE table_id = ? AND hand_no = ?',
    ).get(id, no);
    if (!row) fail('not_found');
    return { record: JSON.parse(row.record_json), result: JSON.parse(row.result_json) };
  });
}
