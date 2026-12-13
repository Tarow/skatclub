import rateLimit from '@fastify/rate-limit';
import fastifyStatic from '@fastify/static';
import websocket from '@fastify/websocket';
import {
  archivedList,
  authConfig,
  codeParams,
  created,
  createTable,
  errorBody,
  hand,
  handParams,
  idParams,
  isRecord,
  myStats,
  myStatsQuery,
  pageQuery,
  stats,
  tableList,
} from '@skat/api';
import { DEFAULT_SETTINGS } from '@skat/engine';
import { fromNodeHeaders } from 'better-auth/node';
import Fastify, { type FastifyRequest } from 'fastify';
import {
  type Auth,
  type AuthDeps,
  type User,
  OIDC_CALLBACK_PATH,
  createAuth,
  deleteUserSessions,
  ensureEnvAdmin,
} from './auth.ts';
import { registerAuthHandler } from './authHttp.ts';
import { type AuthEnv, DEFAULT_AUTH_ENV, type TrustProxy } from './config.ts';
import type { Ctx } from './context.ts';
import { openDb, query } from './db.ts';
import { GUEST_SWEEP_MS, inviteLimiter, isGuest, retireGuest, seatedRetiredGuests, staleGuests } from './guests.ts';
import { oidcActive, resolveAuthSettings } from './settings.ts';
import { myStatsFor, statsFor } from './stats.ts';
import { type DealSource, TableManager, everMember } from './table.ts';
import { registerUserRoutes } from './users.ts';
import { WS_MAX_PAYLOAD, createGameHub } from './ws.ts';
import { type ZodTypeProvider, responds, serializerCompiler, validatorCompiler } from './zod.ts';

const TOO_MANY = { statusCode: 429, ...errorBody('rate_limited') };

export interface AppOptions {
  dbPath: string;
  staticDir?: string;
  logger?: boolean;
  /** how long a running hand waits for a disconnected player before it is re-dealt without them */
  reconnectGraceMs?: number;
  /** how long a table stays active after its last member disconnected; spectators do not count */
  archiveAfterMs?: number;
  /** auth configuration from the environment; tests pass it explicitly */
  auth?: AuthEnv;
  /** Fastify trustProxy: true, a hop count or trusted addresses; needed behind a reverse proxy */
  trustProxy?: TrustProxy;
  /** defaults to random deals; E2E runs inject scripted ones */
  dealSource?: DealSource;
}

export async function buildApp(opts: AppOptions) {
  const env = opts.auth ?? DEFAULT_AUTH_ENV;
  const db = openDb(opts.dbPath);
  if (env.adminUsername && env.adminPassword)
    await ensureEnvAdmin(db, env.adminUsername, env.adminPassword, env.adminEmail);
  const manager = new TableManager(db, opts.dealSource);
  const app = Fastify({
    logger: opts.logger ?? false,
    trustProxy: opts.trustProxy ?? false,
  }).withTypeProvider<ZodTypeProvider>();
  app.setValidatorCompiler(validatorCompiler);
  app.setSerializerCompiler(serializerCompiler);
  app.setErrorHandler((err, req, reply) => {
    if (isRecord(err) && err.code === 'FST_ERR_VALIDATION') {
      const invalid = req.routeOptions.config.invalid;
      return reply.code(invalid?.status ?? 400).send(errorBody(invalid?.code ?? 'invalid_input'));
    }
    // @fastify/rate-limit throws its plain response body; without an explicit status it would meet the 200 schema
    if (!(err instanceof Error))
      return reply.code(isRecord(err) && typeof err.statusCode === 'number' ? err.statusCode : 500).send(err);
    throw err;
  });
  await app.register(websocket, { options: { maxPayload: WS_MAX_PAYLOAD } });
  await app.register(rateLimit, { global: false, errorResponseBuilder: () => TOO_MANY });

  const settings = () => resolveAuthSettings(db, env);
  if (!settings().passwordLoginEnabled.value && !oidcActive(settings()))
    app.log.warn('Password login and OIDC are both disabled: nobody can log in');

  // Better Auth fixes its OIDC provider at creation, so the instance is rebuilt when those settings change.
  // Everything it keeps between requests (sessions, OAuth state, rate limits) lives in the database.
  const deps: AuthDeps = { db, env, settings, claims: new Map(), guestReplaced: (id) => retire(id) };
  let cached: { key: string; auth: Auth } | null = null;
  const auth = () => {
    const s = settings();
    const key = JSON.stringify([
      oidcActive(s),
      s.oidcIssuerUrl.value,
      s.oidcClientId.value,
      s.oidcClientSecret.value,
      s.oidcAutoCreate.value,
    ]);
    if (cached?.key !== key) cached = { key, auth: createAuth(deps) };
    return cached.auth;
  };

  const currentUser = async (req: FastifyRequest): Promise<User | null> => {
    const s = await auth().api.getSession({ headers: fromNodeHeaders(req.headers) });
    if (!s || s.user.deletedAt) return null;
    // also covers a guest created in the moment guests were switched off, before the sweep could see it
    if (s.user.isAnonymous && !settings().guestsEnabled.value) return null;
    return {
      id: Number(s.user.id),
      username: s.user.username ?? '',
      displayName: s.user.name,
      isAdmin: !!s.user.isAdmin,
      isGuest: !!s.user.isAnonymous,
      mustChangePassword: !!s.user.mustChangePassword,
      sessionToken: s.session.token,
    };
  };

  const invites = inviteLimiter();
  const hub = createGameHub(app, {
    db,
    env,
    manager,
    invites,
    currentUser,
    reconnectGraceMs: opts.reconnectGraceMs ?? 30_000,
    archiveAfterMs: opts.archiveAfterMs ?? 2 * 60 * 60 * 1000,
  });
  // after a restart nobody is connected, so every loaded table starts its idle clock
  for (const t of manager.tables.values()) hub.adopt(t);

  function retire(guestId: number) {
    retireGuest(db, guestId);
    hub.retire(guestId);
  }
  const sweepGuests = () => {
    for (const id of staleGuests(db, settings().guestsEnabled.value)) retire(id);
    for (const id of seatedRetiredGuests(db)) hub.retire(id);
  };
  sweepGuests();
  const guestSweep = setInterval(() => {
    try {
      sweepGuests();
    } catch (e) {
      app.log.error(e);
    }
  }, GUEST_SWEEP_MS);
  guestSweep.unref();

  const ctx: Ctx = {
    db,
    env,
    settings,
    authChanged() {
      cached = null;
    },
    async requireUser(req, reply, o) {
      const u = await currentUser(req);
      if (!u) {
        reply.code(401).send(errorBody('not_signed_in'));
        return null;
      }
      if (u.mustChangePassword && !o?.allowPendingPassword) {
        reply.code(403).send(errorBody('must_set_password'));
        return null;
      }
      return u;
    },
    async requireAccount(req, reply, o) {
      const u = await ctx.requireUser(req, reply, o);
      if (u?.isGuest) {
        reply.code(403).send(errorBody('guest_forbidden'));
        return null;
      }
      return u;
    },
    async requireAdmin(req, reply) {
      const u = await ctx.requireUser(req, reply);
      if (u && !u.isAdmin) {
        reply.code(403).send(errorBody('admin_only'));
        return null;
      }
      return u;
    },
    sweepGuests,
    kickUser(userId, keepToken) {
      deleteUserSessions(db, userId, keepToken);
      hub.disconnect((u) => u.id === userId && u.sessionToken !== keepToken);
    },
    userChanged(userId) {
      const row = query<{ display_name: string }>(db, 'SELECT display_name FROM users WHERE id = ?').get(userId);
      hub.renamed(userId, row?.display_name);
    },
    redirectUri(req) {
      return `${env.publicUrl ?? `${req.protocol}://${req.host}`}${OIDC_CALLBACK_PATH}`;
    },
  };
  const { requireUser, requireAccount } = ctx;

  app.get('/api/health', async () => {
    db.prepare('SELECT 1').get();
    return { ok: true };
  });

  app.get('/api/config/auth', { schema: { response: responds(authConfig) } }, async () => {
    const s = settings();
    return {
      registrationEnabled: s.registrationEnabled.value && s.passwordLoginEnabled.value,
      passwordLoginEnabled: s.passwordLoginEnabled.value,
      guestsEnabled: s.guestsEnabled.value,
      oidc: { enabled: oidcActive(s), providerName: s.oidcProviderName.value },
    };
  });

  registerAuthHandler(app, db, auth, (token, userId) => {
    hub.disconnect((u) => u.sessionToken === token);
    // a guest who signs out cannot come back, so the seat is free right away
    if (isGuest(db, userId)) retire(userId);
  });
  registerUserRoutes(app, ctx);

  app.get('/api/tables', { schema: { response: responds(tableList) } }, async (req, reply) => {
    const u = await requireUser(req, reply);
    if (!u) return reply;
    // guests only see the tables they were invited to
    const tables = manager.list();
    return u.isGuest ? tables.filter((t) => t.seats.some((s) => s.userId === u.id)) : tables;
  });

  app.get(
    '/api/tables/archived',
    { schema: { querystring: pageQuery, response: responds(archivedList) } },
    async (req, reply) => {
      const u = await requireAccount(req, reply);
      if (!u) return reply;
      return manager.archivedFor(u.id, req.query.offset);
    },
  );

  app.get(
    '/api/tables/code/:code',
    { schema: { params: codeParams, response: responds(created) } },
    async (req, reply) => {
      if (!(await requireUser(req, reply))) return reply;
      if (invites.blocked(req.ip)) return reply.code(429).send(errorBody('rate_limited'));
      const t = manager.byCode(req.params.code);
      if (t) return { id: t.id };
      invites.failed(req.ip);
      return reply.code(404).send(errorBody('table_not_found'));
    },
  );

  const tableRoute = {
    config: { rateLimit: { max: 30, timeWindow: '1 hour' } },
    schema: { body: createTable, response: responds(created) },
  } as const;
  app.post('/api/tables', tableRoute, async (req, reply) => {
    const u = await requireAccount(req, reply);
    if (!u) return reply;
    const t = manager.create(u.id, u.displayName, req.body.name, req.body.settings ?? DEFAULT_SETTINGS);
    hub.adopt(t);
    return { id: t.id };
  });

  // Full replayable record of a single hand, for analysis tooling.
  app.get(
    '/api/tables/:id/hands/:no',
    { schema: { params: handParams, response: responds(hand) } },
    async (req, reply) => {
      const u = await requireUser(req, reply);
      if (!u) return reply;
      const { id, no } = req.params;
      if (u.isGuest && !everMember(db, id, u.id)) return reply.code(403).send(errorBody('guest_forbidden'));
      const row = query<{ record_json: string; result_json: string }>(
        db,
        'SELECT record_json, result_json FROM hands WHERE table_id = ? AND hand_no = ?',
      ).get(id, no);
      if (!row) return reply.code(404).send(errorBody('not_found'));
      return { record: JSON.parse(row.record_json), result: JSON.parse(row.result_json) };
    },
  );

  app.get('/api/users/:id/stats', { schema: { params: idParams, response: responds(stats) } }, async (req, reply) => {
    const me = await requireAccount(req, reply);
    if (!me) return reply;
    return statsFor(db, req.params.id) ?? reply.code(404).send(errorBody('not_found'));
  });

  app.get(
    '/api/me/stats',
    { schema: { querystring: myStatsQuery, response: responds(myStats) } },
    async (req, reply) => {
      const me = await requireAccount(req, reply);
      if (!me) return reply;
      return myStatsFor(db, me.id, req.query.year, req.query.tz);
    },
  );

  if (opts.staticDir) {
    await app.register(fastifyStatic, { root: opts.staticDir });
    app.setNotFoundHandler((req, reply) =>
      req.url.startsWith('/api') ? reply.code(404).send(errorBody('not_found')) : reply.sendFile('index.html'),
    );
  }

  app.addHook('onClose', async () => {
    clearInterval(guestSweep);
    hub.dispose();
    db.close();
  });
  return app;
}
