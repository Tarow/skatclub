import cookie from '@fastify/cookie';
import rateLimit from '@fastify/rate-limit';
import fastifyStatic from '@fastify/static';
import websocket from '@fastify/websocket';
import {
  type Stats,
  authConfig,
  clientMessage,
  created,
  createTable,
  credentials,
  hand,
  handParams,
  idParams,
  ok,
  registration,
  signedIn,
  stats,
  tableList,
} from '@skat/api';
import { type ClientMessage, type ServerMessage, DEFAULT_SETTINGS, errorBody } from '@skat/engine';
import Fastify, { type FastifyReply, type FastifyRequest } from 'fastify';
import type { WebSocket } from 'ws';
import {
  type User,
  createSession,
  deleteSession,
  deleteUserSessions,
  emailTaken,
  ensureEnvAdmin,
  hashPassword,
  nameSql,
  SESSION_COOKIE,
  SESSION_MS,
  userForSession,
  usernameTaken,
  verifyPassword,
} from './auth.ts';
import { type AuthEnv, DEFAULT_AUTH_ENV, type TrustProxy } from './config.ts';
import type { Ctx } from './context.ts';
import { openDb, uniqueViolation } from './db.ts';
import { registerOidcRoutes } from './oidc.ts';
import { oidcActive, resolveAuthSettings } from './settings.ts';
import { type Table, TableError, TableManager } from './table.ts';
import { registerUserRoutes } from './users.ts';
import { type ZodTypeProvider, responds, serializerCompiler, validatorCompiler } from './zod.ts';

interface Conn {
  user: User;
  token: string;
  socket: WebSocket;
  table: Table | null;
  /** start of the current rate window and messages received in it */
  windowStart: number;
  messages: number;
}

const WS_MAX_PAYLOAD = 16 * 1024;
const WS_WINDOW_MS = 10_000;
const WS_MAX_MESSAGES = 100;
const WS_UNAUTHORIZED = 4001;
const WS_FORBIDDEN_ORIGIN = 4003;

const tooMany = { statusCode: 429, error: 'rate_limited' };

export interface AppOptions {
  dbPath: string;
  staticDir?: string;
  logger?: boolean;
  /** how long a running hand waits for a disconnected player before it is re-dealt without them */
  reconnectGraceMs?: number;
  /** auth configuration from the environment; tests pass it explicitly */
  auth?: AuthEnv;
  /** Fastify trustProxy: true, a hop count or trusted addresses; needed behind a reverse proxy */
  trustProxy?: TrustProxy;
}

export async function buildApp(opts: AppOptions) {
  const env = opts.auth ?? DEFAULT_AUTH_ENV;
  const db = openDb(opts.dbPath);
  if (env.adminUsername && env.adminPassword)
    await ensureEnvAdmin(db, env.adminUsername, env.adminPassword, env.adminEmail);
  const manager = new TableManager(db);
  const conns = new Set<Conn>();
  const app = Fastify({
    logger: opts.logger ?? false,
    trustProxy: opts.trustProxy ?? false,
  }).withTypeProvider<ZodTypeProvider>();
  app.setValidatorCompiler(validatorCompiler);
  app.setSerializerCompiler(serializerCompiler);
  app.setErrorHandler((err, req, reply) => {
    const e = err as { code?: unknown; statusCode?: number };
    if (e.code === 'FST_ERR_VALIDATION') {
      const invalid = req.routeOptions.config.invalid;
      return reply.code(invalid?.status ?? 400).send(errorBody(invalid?.code ?? 'invalid_input'));
    }
    // @fastify/rate-limit throws its plain response body; without an explicit status it would meet the 200 schema
    if (!(err instanceof Error)) return reply.code(e.statusCode ?? 500).send(err);
    throw err;
  });
  await app.register(cookie);
  await app.register(websocket, { options: { maxPayload: WS_MAX_PAYLOAD } });
  await app.register(rateLimit, { global: false, errorResponseBuilder: () => tooMany });

  const settings = () => resolveAuthSettings(db, env);
  if (!settings().passwordLoginEnabled.value && !oidcActive(settings()))
    app.log.warn('Password login and OIDC are both disabled: nobody can log in');

  const currentUser = (req: { cookies: Record<string, string | undefined> }) =>
    userForSession(db, req.cookies[SESSION_COOKIE]);

  const ctx: Ctx = {
    db,
    env,
    settings,
    currentUser,
    requireUser(req, reply, o) {
      const u = currentUser(req);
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
    requireAdmin(req, reply) {
      const u = ctx.requireUser(req, reply);
      if (u && !u.isAdmin) {
        reply.code(403).send(errorBody('admin_only'));
        return null;
      }
      return u;
    },
    setSession(reply, userId) {
      reply.setCookie(SESSION_COOKIE, createSession(db, userId), {
        path: '/',
        httpOnly: true,
        sameSite: 'lax',
        secure: env.publicUrl ? env.publicUrl.startsWith('https:') : reply.request.protocol === 'https',
        maxAge: SESSION_MS / 1000,
      });
    },
    kickUser(userId, keepToken) {
      deleteUserSessions(db, userId, keepToken);
      for (const c of conns)
        if (c.user.id === userId && c.token !== keepToken) c.socket.close(WS_UNAUTHORIZED, 'unauthorized');
    },
    userChanged(userId) {
      const row = db.prepare('SELECT display_name FROM users WHERE id = ?').get(userId) as
        { display_name: string } | undefined;
      for (const c of conns) if (c.user.id === userId && row) c.user.displayName = row.display_name;
      for (const t of manager.refreshName(userId)) refresh(t);
    },
    redirectUri(req) {
      return `${env.publicUrl ?? `${req.protocol}://${req.host}`}/api/auth/oidc/callback`;
    },
  };
  const requireUser = ctx.requireUser;

  const perIp = (max: number, timeWindow: string) => ({ max, timeWindow });

  app.get('/api/health', async () => {
    db.prepare('SELECT 1').get();
    return { ok: true };
  });

  app.get('/api/auth/config', { schema: { response: responds(authConfig) } }, async () => {
    const s = settings();
    return {
      registrationEnabled: s.registrationEnabled.value && s.passwordLoginEnabled.value,
      passwordLoginEnabled: s.passwordLoginEnabled.value,
      oidc: { enabled: oidcActive(s), providerName: s.oidcProviderName.value },
    };
  });

  const registerRoute = {
    config: { rateLimit: perIp(20, '1 hour'), invalid: { code: 'invalid_registration' } },
    schema: { body: registration, response: responds(signedIn) },
    // registration creates password accounts, so it closes together with password login
    preValidation: async (_req: FastifyRequest, reply: FastifyReply) => {
      const s = settings();
      if (!s.registrationEnabled.value || !s.passwordLoginEnabled.value)
        return reply.code(403).send(errorBody('registration_closed'));
    },
  } as const;
  app.post('/api/register', registerRoute, async (req, reply) => {
    const USERNAME_TAKEN = errorBody('username_taken');
    const EMAIL_TAKEN = errorBody('email_taken');
    if (usernameTaken(db, req.body.username)) return reply.code(409).send(USERNAME_TAKEN);
    if (emailTaken(db, req.body.email)) return reply.code(409).send(EMAIL_TAKEN);
    const hash = await hashPassword(req.body.password);
    const now = Date.now();
    let id: number;
    try {
      const res = db
        .prepare(
          'INSERT INTO users (username, display_name, email, password_hash, password_changed_at, locale, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
        )
        .run(req.body.username, req.body.username, req.body.email, hash, now, req.body.locale ?? null, now);
      id = Number(res.lastInsertRowid);
    } catch (e) {
      const col = uniqueViolation(e);
      if (col === null) throw e;
      return reply.code(409).send(col === 'users.email' ? EMAIL_TAKEN : USERNAME_TAKEN);
    }
    ctx.setSession(reply, id);
    return { id, username: req.body.username };
  });

  const loginKey = (req: FastifyRequest) => {
    const name = (req.body as { username?: unknown } | undefined)?.username;
    return `${req.ip}|${typeof name === 'string' ? name.trim().toLowerCase() : ''}`;
  };
  // keyed by address and account name, so guessing one account's password does not lock out a club behind one NAT
  const loginLimit = { max: 10, timeWindow: '15 minutes', hook: 'preValidation' as const, keyGenerator: loginKey };
  const loginRoute = {
    config: { rateLimit: loginLimit, invalid: { status: 401, code: 'wrong_credentials' } },
    schema: { body: credentials, response: responds(signedIn) },
    preValidation: async (_req: FastifyRequest, reply: FastifyReply) => {
      if (!settings().passwordLoginEnabled.value) return reply.code(403).send(errorBody('password_login_disabled'));
    },
  } as const;

  app.post('/api/login', loginRoute, async (req, reply) => {
    const row = db
      .prepare('SELECT id, username, password_hash FROM users WHERE username = ? AND deleted_at IS NULL')
      .get(req.body.username) as { id: number; username: string; password_hash: string | null } | undefined;
    if (!(await verifyPassword(req.body.password, row?.password_hash)) || !row)
      return reply.code(401).send(errorBody('wrong_credentials'));
    ctx.setSession(reply, row.id);
    return { id: row.id, username: row.username };
  });

  app.post('/api/logout', { schema: { response: responds(ok) } }, async (req, reply) => {
    const t = req.cookies[SESSION_COOKIE];
    if (t) {
      deleteSession(db, t);
      for (const c of conns) if (c.token === t) c.socket.close(WS_UNAUTHORIZED, 'unauthorized');
    }
    reply.clearCookie(SESSION_COOKIE, { path: '/' });
    return { ok: true as const };
  });

  registerUserRoutes(app, ctx);
  registerOidcRoutes(app, ctx);

  app.get('/api/tables', { schema: { response: responds(tableList) } }, async (req, reply) => {
    if (!requireUser(req, reply)) return reply;
    return manager.list();
  });

  const tableRoute = {
    config: { rateLimit: perIp(30, '1 hour') },
    schema: { body: createTable, response: responds(created) },
  } as const;
  app.post('/api/tables', tableRoute, async (req, reply) => {
    const u = requireUser(req, reply);
    if (!u) return reply;
    const t = manager.create(u.id, u.displayName, req.body.name, req.body.settings ?? DEFAULT_SETTINGS);
    return { id: t.id };
  });

  // Full replayable record of a single hand, for analysis tooling.
  app.get(
    '/api/tables/:id/hands/:no',
    { schema: { params: handParams, response: responds(hand) } },
    async (req, reply) => {
      if (!requireUser(req, reply)) return reply;
      const { id, no } = req.params;
      const row = db
        .prepare('SELECT record_json, result_json FROM hands WHERE table_id = ? AND hand_no = ?')
        .get(id, no) as { record_json: string; result_json: string } | undefined;
      if (!row) return reply.code(404).send(errorBody('not_found'));
      return { record: JSON.parse(row.record_json), result: JSON.parse(row.result_json) };
    },
  );

  app.get('/api/users/:id/stats', { schema: { params: idParams, response: responds(stats) } }, async (req, reply) => {
    if (!requireUser(req, reply)) return reply;
    const { id } = req.params;
    const user = db
      .prepare(`SELECT u.id, ${nameSql('u')} AS username, u.created_at AS createdAt FROM users u WHERE u.id = ?`)
      .get(id) as Stats['user'] | undefined;
    if (!user) return reply.code(404).send(errorBody('not_found'));
    const summary = db
      .prepare(
        `SELECT
           COUNT(*) FILTER (WHERE hp.seat IS NOT NULL) AS handsPlayed,
           COUNT(*) FILTER (WHERE hp.role = 'declarer') AS declarerGames,
           COUNT(*) FILTER (WHERE hp.role = 'declarer' AND h.won = 1) AS declarerWins,
           COUNT(*) FILTER (WHERE hp.role = 'defender') AS defenderGames,
           COUNT(*) FILTER (WHERE hp.role = 'defender' AND h.won = 0) AS defenderWins,
           COUNT(*) FILTER (WHERE hp.role = 'ramsch') AS ramschHands,
           COUNT(*) FILTER (WHERE hp.role = 'ramsch' AND hp.delta < 0) AS ramschLosses,
           COUNT(*) FILTER (WHERE h.kontra_id = hp.user_id) AS kontraGiven,
           COALESCE(SUM(hp.delta), 0) AS totalDelta,
           COALESCE(MIN(hp.delta), 0) AS worstHand,
           ROUND(AVG(hp.card_points) FILTER (WHERE hp.role = 'declarer' AND h.game != 'null'), 1) AS avgDeclarerPoints,
           COUNT(DISTINCT h.table_id) AS tables
         FROM hand_players hp JOIN hands h ON h.id = hp.hand_id WHERE hp.user_id = ?`,
      )
      .get(id) as Stats['summary'];
    const byGame = db
      .prepare(
        `SELECT h.game, COUNT(*) AS games, SUM(h.won) AS wins
         FROM hand_players hp JOIN hands h ON h.id = hp.hand_id
         WHERE hp.user_id = ? AND hp.role = 'declarer' GROUP BY h.game ORDER BY games DESC`,
      )
      .all(id) as Stats['byGame'];
    const recent = db
      .prepare(
        `SELECT t.name AS tableName, h.table_id AS tableId, h.hand_no AS handNo, h.kind, h.game, hp.role,
                h.won, h.final_value AS value, hp.delta, h.ended_at AS endedAt
         FROM hand_players hp JOIN hands h ON h.id = hp.hand_id JOIN tables t ON t.id = h.table_id
         WHERE hp.user_id = ? AND hp.seat IS NOT NULL ORDER BY h.ended_at DESC LIMIT 12`,
      )
      .all(id) as Stats['recent'];
    return { user, summary, byGame, recent };
  });

  const send = (c: Conn, m: ServerMessage) => {
    if (c.socket.readyState === c.socket.OPEN) c.socket.send(JSON.stringify(m));
  };

  const broadcast = (t: Table) => {
    const online = new Set([...conns].filter((c) => c.table === t).map((c) => c.user.id));
    for (const c of conns) if (c.table === t) send(c, { type: 'table', table: t.view(c.user.id, online) });
  };

  const attach = (t: Table) => {
    t.isOnline = (uid) => [...conns].some((c) => c.table === t && c.user.id === uid);
  };

  const grace = opts.reconnectGraceMs ?? 30_000;
  const timers = new Map<Table, ReturnType<typeof setTimeout>>();
  const watch = (t: Table) => {
    clearTimeout(timers.get(t));
    timers.delete(t);
    const at = t.updateRedeal(grace);
    if (at === null) return;
    const fire = () => {
      timers.delete(t);
      const offline = t.redealIfDue();
      if (offline) {
        const names = offline.map((id) => t.nameOf(id));
        for (const c of conns) if (c.table === t) send(c, { type: 'redealt', offline: names });
      }
      refresh(t);
    };
    timers.set(t, setTimeout(fire, Math.max(0, at - Date.now())));
  };
  const refresh = (t: Table) => {
    watch(t);
    broadcast(t);
  };

  const handle = (c: Conn, msg: ClientMessage) => {
    if (msg.type === 'join') {
      const t = manager.get(msg.tableId);
      if (!t || t.closed) throw new TableError('table_not_found');
      const prev = c.table;
      c.table = t;
      attach(t);
      t.join(c.user.id, c.user.displayName);
      if (prev && prev !== t) refresh(prev);
      refresh(t);
      return;
    }
    const t = c.table;
    if (!t) throw new TableError('not_joined');
    switch (msg.type) {
      case 'leave':
        t.leave(c.user.id);
        for (const o of conns)
          if (o.table === t && o.user.id === c.user.id) {
            o.table = null;
            send(o, { type: 'left' });
          }
        if (t.closed) manager.drop(t);
        break;
      case 'start':
        t.start(c.user.id);
        break;
      case 'nextHand':
        t.nextHand(c.user.id);
        break;
      case 'abort':
        t.abort(c.user.id);
        break;
      case 'setActive':
        t.setActive(c.user.id, msg.active);
        break;
      case 'action':
        t.act(c.user.id, msg.action);
        break;
    }
    refresh(t);
  };

  // SameSite=lax cookies still reach the socket from sibling subdomains, so a browser Origin must match
  const originAllowed = (req: FastifyRequest) => {
    const origin = req.headers.origin;
    if (!origin) return true;
    try {
      return new URL(origin).host === (env.publicUrl ? new URL(env.publicUrl).host : req.host);
    } catch {
      return false;
    }
  };

  app.get('/ws', { websocket: true }, (socket, req) => {
    if (!originAllowed(req)) {
      socket.close(WS_FORBIDDEN_ORIGIN, 'forbidden origin');
      return;
    }
    const token = req.cookies[SESSION_COOKIE];
    const user = currentUser(req);
    if (!token || !user || user.mustChangePassword) {
      socket.close(WS_UNAUTHORIZED, 'unauthorized');
      return;
    }
    const c: Conn = { user, token, socket, table: null, windowStart: Date.now(), messages: 0 };
    conns.add(c);
    socket.on('message', (raw) => {
      const now = Date.now();
      if (now - c.windowStart > WS_WINDOW_MS) {
        c.windowStart = now;
        c.messages = 0;
      }
      if (++c.messages > WS_MAX_MESSAGES) return socket.close(1008, 'rate limit');
      // sessions can expire or be revoked while the socket stays open
      if (!userForSession(db, token)) return socket.close(WS_UNAUTHORIZED, 'unauthorized');
      let parsed: unknown;
      try {
        parsed = JSON.parse(String(raw));
      } catch {
        return send(c, { type: 'error', code: 'invalid_message' });
      }
      const p = clientMessage.safeParse(parsed);
      if (!p.success) return send(c, { type: 'error', code: 'invalid_message' });
      try {
        handle(c, p.data);
      } catch (e) {
        if (e instanceof TableError) send(c, { type: 'error', code: e.code, params: e.params });
        else {
          app.log.error(e);
          send(c, { type: 'error', code: 'server_error' });
        }
      }
    });
    socket.on('close', () => {
      conns.delete(c);
      if (c.table) refresh(c.table);
    });
  });

  if (opts.staticDir) {
    await app.register(fastifyStatic, { root: opts.staticDir });
    app.setNotFoundHandler((req, reply) =>
      req.url.startsWith('/api') ? reply.code(404).send(errorBody('not_found')) : reply.sendFile('index.html'),
    );
  }

  app.addHook('onClose', async () => {
    for (const t of timers.values()) clearTimeout(t);
    db.close();
  });
  return app;
}
