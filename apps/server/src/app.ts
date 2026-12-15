import rateLimit from '@fastify/rate-limit';
import fastifyStatic from '@fastify/static';
import websocket from '@fastify/websocket';
import { errorBody } from '@skat/api';
import Fastify, { type FastifyRequest } from 'fastify';
import { type Auth, type AuthDeps, OIDC_CALLBACK_PATH, createAuth } from './auth/betterAuth.ts';
import {
  GUEST_SWEEP_MS,
  inviteLimiter,
  isGuest,
  retireGuest,
  seatedRetiredGuests,
  staleGuests,
} from './auth/guests.ts';
import { registerAuthHandler } from './auth/http.ts';
import { ensureEnvAdmin } from './auth/passwords.ts';
import { currentUser } from './auth/session.ts';
import { oidcActive, resolveAuthSettings } from './auth/settings.ts';
import { type AuthEnv, DEFAULT_AUTH_ENV, SERVER_DEFAULTS, type TrustProxy } from './config.ts';
import type { Ctx } from './context.ts';
import { accounts } from './db/accounts.ts';
import { openDb, query } from './db/db.ts';
import { deleteUserSessions } from './db/users.ts';
import { type Brain, workerBrain } from './game/botDriver.ts';
import { WS_MAX_PAYLOAD, createGameHub } from './game/hub.ts';
import type { DealSource } from './game/table.ts';
import { TableManager } from './game/tableManager.ts';
import { fail, registerErrorHandler } from './http/errors.ts';
import { registerSecurityHeaders } from './http/securityHeaders.ts';
import { type ZodTypeProvider, serializerCompiler, validatorCompiler } from './http/zod.ts';
import { registerAccountRoutes } from './routes/account.ts';
import { registerAdminRoutes } from './routes/admin.ts';
import { registerPublicRoutes } from './routes/public.ts';
import { registerStatsRoutes } from './routes/stats.ts';
import { registerTableRoutes } from './routes/tables.ts';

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
  /** where bots think: a worker thread by default; tests think in-process */
  botBrain?: Brain;
  /** least time a bot takes for a move */
  botDelayMs?: number;
  /** least time before a bot leads the next trick */
  botTrickDelayMs?: number;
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
  registerErrorHandler(app);
  registerSecurityHeaders(app);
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
  const userOf = (req: FastifyRequest) => currentUser(auth(), settings(), req);

  const invites = inviteLimiter();
  const hub = createGameHub(app, {
    db,
    env,
    manager,
    invites,
    currentUser: userOf,
    reconnectGraceMs: opts.reconnectGraceMs ?? SERVER_DEFAULTS.reconnectGraceMs,
    archiveAfterMs: opts.archiveAfterMs ?? SERVER_DEFAULTS.archiveAfterMs,
    botBrain: opts.botBrain ?? workerBrain(),
    botDelayMs: opts.botDelayMs ?? SERVER_DEFAULTS.botDelayMs,
    botTrickDelayMs: opts.botTrickDelayMs ?? SERVER_DEFAULTS.botTrickDelayMs,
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
    accounts: accounts(db, env),
    settings,
    authChanged() {
      cached = null;
    },
    async requireUser(req, o) {
      const u = (await userOf(req)) ?? fail('not_signed_in');
      if (u.mustChangePassword && !o?.allowPendingPassword) fail('must_set_password');
      return u;
    },
    async requireAccount(req, o) {
      const u = await ctx.requireUser(req, o);
      if (u.isGuest) fail('guest_forbidden');
      return u;
    },
    async requireAdmin(req) {
      const u = await ctx.requireUser(req);
      if (!u.isAdmin) fail('admin_only');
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

  registerPublicRoutes(app, ctx);
  registerAuthHandler(app, db, auth, (token, userId) => {
    hub.disconnect((u) => u.sessionToken === token);
    // a guest who signs out cannot come back, so the seat is free right away
    if (isGuest(db, userId)) retire(userId);
  });
  registerAccountRoutes(app, ctx);
  registerAdminRoutes(app, ctx);
  registerTableRoutes(app, ctx, { manager, hub, invites });
  registerStatsRoutes(app, ctx);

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
