import rateLimit from '@fastify/rate-limit';
import fastifyStatic from '@fastify/static';
import websocket from '@fastify/websocket';
import {
  type Stats,
  archivedList,
  authConfig,
  clientMessage,
  created,
  createTable,
  hand,
  handParams,
  codeParams,
  idParams,
  tableStatsParams,
  stats,
  tableList,
} from '@skat/api';
import { type ClientMessage, type ServerMessage, DEFAULT_SETTINGS, errorBody } from '@skat/engine';
import Fastify, { type FastifyRequest } from 'fastify';
import type { WebSocket } from 'ws';
import {
  type Auth,
  type AuthDeps,
  type User,
  createAuth,
  deleteUserSessions,
  ensureEnvAdmin,
  nameSql,
  sessionValid,
} from './auth.ts';
import { registerAuthHandler } from './authHttp.ts';
import { type AuthEnv, DEFAULT_AUTH_ENV, type TrustProxy } from './config.ts';
import type { Ctx } from './context.ts';
import { openDb } from './db.ts';
import { oidcActive, resolveAuthSettings } from './settings.ts';
import { type Table, TableError, TableManager } from './table.ts';
import { registerUserRoutes } from './users.ts';
import { type ZodTypeProvider, responds, serializerCompiler, validatorCompiler } from './zod.ts';
import { fromNodeHeaders } from 'better-auth/node';

interface Conn {
  user: User;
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
  /** how long a table stays active after its last member disconnected; spectators do not count */
  archiveAfterMs?: number;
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
  await app.register(websocket, { options: { maxPayload: WS_MAX_PAYLOAD } });
  await app.register(rateLimit, { global: false, errorResponseBuilder: () => tooMany });

  const settings = () => resolveAuthSettings(db, env);
  if (!settings().passwordLoginEnabled.value && !oidcActive(settings()))
    app.log.warn('Password login and OIDC are both disabled: nobody can log in');

  // Better Auth fixes its OIDC provider at creation, so the instance is rebuilt when those settings change.
  // Everything it keeps between requests (sessions, OAuth state, rate limits) lives in the database.
  const deps: AuthDeps = { db, env, settings, claims: new Map() };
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
    return {
      id: Number(s.user.id),
      username: s.user.username ?? '',
      displayName: s.user.name,
      isAdmin: !!s.user.isAdmin,
      mustChangePassword: !!s.user.mustChangePassword,
      sessionToken: s.session.token,
    };
  };

  const ctx: Ctx = {
    db,
    env,
    settings,
    auth,
    authChanged() {
      cached = null;
    },
    currentUser,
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
    async requireAdmin(req, reply) {
      const u = await ctx.requireUser(req, reply);
      if (u && !u.isAdmin) {
        reply.code(403).send(errorBody('admin_only'));
        return null;
      }
      return u;
    },
    kickUser(userId, keepToken) {
      deleteUserSessions(db, userId, keepToken);
      for (const c of conns)
        if (c.user.id === userId && c.user.sessionToken !== keepToken) c.socket.close(WS_UNAUTHORIZED, 'unauthorized');
    },
    userChanged(userId) {
      const row = db.prepare('SELECT display_name FROM users WHERE id = ?').get(userId) as
        { display_name: string } | undefined;
      for (const c of conns) if (c.user.id === userId && row) c.user.displayName = row.display_name;
      for (const t of manager.refreshName(userId)) refresh(t);
    },
    redirectUri(req) {
      return `${env.publicUrl ?? `${req.protocol}://${req.host}`}/api/auth/callback/oidc`;
    },
  };
  const requireUser = ctx.requireUser;

  const perIp = (max: number, timeWindow: string) => ({ max, timeWindow });

  app.get('/api/health', async () => {
    db.prepare('SELECT 1').get();
    return { ok: true };
  });

  app.get('/api/config/auth', { schema: { response: responds(authConfig) } }, async () => {
    const s = settings();
    return {
      registrationEnabled: s.registrationEnabled.value && s.passwordLoginEnabled.value,
      passwordLoginEnabled: s.passwordLoginEnabled.value,
      oidc: { enabled: oidcActive(s), providerName: s.oidcProviderName.value },
    };
  });

  registerAuthHandler(app, db, auth, (token) => {
    for (const c of conns) if (c.user.sessionToken === token) c.socket.close(WS_UNAUTHORIZED, 'unauthorized');
  });
  registerUserRoutes(app, ctx);

  app.get('/api/tables', { schema: { response: responds(tableList) } }, async (req, reply) => {
    if (!(await requireUser(req, reply))) return reply;
    return manager.list();
  });

  app.get('/api/tables/archived', { schema: { response: responds(archivedList) } }, async (req, reply) => {
    const u = await requireUser(req, reply);
    if (!u) return reply;
    return manager.archivedFor(u.id);
  });

  app.get(
    '/api/tables/code/:code',
    { schema: { params: codeParams, response: responds(created) } },
    async (req, reply) => {
      if (!(await requireUser(req, reply))) return reply;
      const t = manager.byCode(req.params.code);
      return t ? { id: t.id } : reply.code(404).send(errorBody('table_not_found'));
    },
  );

  const tableRoute = {
    config: { rateLimit: perIp(30, '1 hour') },
    schema: { body: createTable, response: responds(created) },
  } as const;
  app.post('/api/tables', tableRoute, async (req, reply) => {
    const u = await requireUser(req, reply);
    if (!u) return reply;
    const t = manager.create(u.id, u.displayName, req.body.name, req.body.settings ?? DEFAULT_SETTINGS);
    attach(t);
    watchIdle(t);
    return { id: t.id };
  });

  // Full replayable record of a single hand, for analysis tooling.
  app.get(
    '/api/tables/:id/hands/:no',
    { schema: { params: handParams, response: responds(hand) } },
    async (req, reply) => {
      if (!(await requireUser(req, reply))) return reply;
      const { id, no } = req.params;
      const row = db
        .prepare('SELECT record_json, result_json FROM hands WHERE table_id = ? AND hand_no = ?')
        .get(id, no) as { record_json: string; result_json: string } | undefined;
      if (!row) return reply.code(404).send(errorBody('not_found'));
      return { record: JSON.parse(row.record_json), result: JSON.parse(row.result_json) };
    },
  );

  // tableId 0 = every table the player sat at
  const statsFor = (id: number, viewerId: number, tableId: number): Stats | null => {
    const user = db
      .prepare(
        `SELECT u.id, ${nameSql('u')} AS username, u.username AS handle, CAST(unixepoch(u.created_at, 'subsec') * 1000 AS INTEGER) AS createdAt FROM users u WHERE u.id = ?`,
      )
      .get(id) as Stats['user'] | undefined;
    if (!user) return null;
    const only = tableId ? 'AND h.table_id = :table' : '';
    const p = { id, table: tableId, viewer: viewerId };
    // node:sqlite rejects named parameters a statement does not use
    const q = (sql: string) => {
      const st = db.prepare(sql);
      const args = Object.fromEntries(Object.entries(p).filter(([k]) => sql.includes(`:${k}`)));
      return { get: () => st.get(args), all: () => st.all(args) };
    };
    const summary = q(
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
           ROUND(AVG(h.bid) FILTER (WHERE hp.role = 'declarer')) AS avgBid,
           COUNT(DISTINCT h.table_id) AS tables
         FROM hand_players hp JOIN hands h ON h.id = hp.hand_id WHERE hp.user_id = :id ${only}`,
    ).get() as Stats['summary'];
    const byGame = q(
      `SELECT h.game, COUNT(*) AS games, SUM(h.won) AS wins
         FROM hand_players hp JOIN hands h ON h.id = hp.hand_id
         WHERE hp.user_id = :id AND hp.role = 'declarer' ${only} GROUP BY h.game ORDER BY games DESC`,
    ).all() as Stats['byGame'];
    const recent = q(
      `SELECT t.name AS tableName, h.table_id AS tableId, h.hand_no AS handNo, h.kind, h.game, hp.role,
                h.won, h.final_value AS value, hp.delta, h.ended_at AS endedAt
         FROM hand_players hp JOIN hands h ON h.id = hp.hand_id JOIN tables t ON t.id = h.table_id
         WHERE hp.user_id = :id AND hp.seat IS NOT NULL ${only} ORDER BY h.ended_at DESC LIMIT 12`,
    ).all() as Stats['recent'];
    const lastSolo = q(
      `SELECT h.won FROM hand_players hp JOIN hands h ON h.id = hp.hand_id
         WHERE hp.user_id = :id AND hp.role = 'declarer' AND h.kind = 'game' ${only}
         ORDER BY h.ended_at DESC LIMIT 10`,
    )
      .all()
      .map((r) => !!(r as { won: number }).won);
    // how the viewer fares as a defender when this player is the declarer, and (own stats) against everyone
    const versus = q(
      `SELECT h.declarer_id AS userId, ${nameSql('u')} AS name, COUNT(*) AS games,
                COUNT(*) FILTER (WHERE h.won = 0) AS wins
         FROM hand_players hp JOIN hands h ON h.id = hp.hand_id JOIN users u ON u.id = h.declarer_id
         WHERE hp.user_id = :viewer AND hp.role = 'defender' ${only}
           AND (:viewer = :id OR h.declarer_id = :id)
         GROUP BY h.declarer_id ORDER BY games DESC LIMIT 6`,
    ).all() as Stats['versus'];
    const perTable = q(
      `SELECT h.table_id AS tableId, t.name AS tableName, COALESCE(SUM(hp.delta), 0) AS delta, MAX(h.ended_at) AS lastAt
         FROM hand_players hp JOIN hands h ON h.id = hp.hand_id JOIN tables t ON t.id = h.table_id
         WHERE hp.user_id = :id GROUP BY h.table_id ORDER BY lastAt DESC`,
    ).all() as Stats['perTable'];
    return {
      user,
      summary,
      byGame,
      recent,
      lastSolo,
      versus,
      perTable: perTable.slice(0, 8).reverse(),
      tableList: perTable.map((r) => ({ id: r.tableId, name: r.tableName })),
    };
  };

  app.get('/api/users/:id/stats', { schema: { params: idParams, response: responds(stats) } }, async (req, reply) => {
    const me = await requireUser(req, reply);
    if (!me) return reply;
    return statsFor(req.params.id, me.id, 0) ?? reply.code(404).send(errorBody('not_found'));
  });
  app.get(
    '/api/users/:id/stats/:table',
    { schema: { params: tableStatsParams, response: responds(stats) } },
    async (req, reply) => {
      const me = await requireUser(req, reply);
      if (!me) return reply;
      return statsFor(req.params.id, me.id, req.params.table) ?? reply.code(404).send(errorBody('not_found'));
    },
  );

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

  const archiveAfter = opts.archiveAfterMs ?? 2 * 60 * 60 * 1000;
  const idleTimers = new Map<Table, ReturnType<typeof setTimeout>>();
  const watchIdle = (t: Table) => {
    const since = t.updateIdle();
    if (since === null) {
      clearTimeout(idleTimers.get(t));
      idleTimers.delete(t);
    } else if (!idleTimers.has(t)) {
      const fire = () => {
        idleTimers.delete(t);
        t.archive('auto');
        manager.drop(t);
        refresh(t);
      };
      idleTimers.set(t, setTimeout(fire, Math.max(0, since + archiveAfter - Date.now())));
    }
  };
  const refresh = (t: Table) => {
    watch(t);
    watchIdle(t);
    broadcast(t);
  };
  // after a restart nobody is connected, so every loaded table starts its idle clock
  for (const t of manager.tables.values()) {
    attach(t);
    watchIdle(t);
  }

  const handle = (c: Conn, msg: ClientMessage) => {
    if (msg.type === 'join') {
      const t = manager.open(msg.tableId);
      if (!t) throw new TableError('table_not_found');
      const prev = c.table;
      c.table = t;
      // an archived table is only viewed
      if (!t.archived) t.join(c.user.id, c.user.displayName);
      if (prev && prev !== t) refresh(prev);
      refresh(t);
      return;
    }
    const t = c.table;
    if (!t) throw new TableError('not_joined');
    if (t.archived) throw new TableError('table_archived');
    switch (msg.type) {
      case 'leave':
        t.leave(c.user.id);
        for (const o of conns)
          if (o.table === t && o.user.id === c.user.id) {
            o.table = null;
            send(o, { type: 'left' });
          }
        if (t.archived) manager.drop(t);
        break;
      case 'archive':
        t.close(c.user.id);
        manager.drop(t);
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
    let c: Conn | null = null;
    // messages that arrive while the session is being checked are handled afterwards, in order
    const early: unknown[] = [];

    const onMessage = (c: Conn, raw: unknown) => {
      const now = Date.now();
      if (now - c.windowStart > WS_WINDOW_MS) {
        c.windowStart = now;
        c.messages = 0;
      }
      if (++c.messages > WS_MAX_MESSAGES) return socket.close(1008, 'rate limit');
      // sessions can expire or be revoked while the socket stays open; checked synchronously to keep the game loop sync
      if (!sessionValid(db, c.user.sessionToken)) return socket.close(WS_UNAUTHORIZED, 'unauthorized');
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
    };

    socket.on('message', (raw) => (c ? onMessage(c, raw) : early.push(raw)));
    socket.on('close', () => {
      if (!c) return;
      conns.delete(c);
      if (c.table) refresh(c.table);
    });

    currentUser(req).then(
      (user) => {
        if (socket.readyState !== socket.OPEN) return;
        if (!user || user.mustChangePassword) return socket.close(WS_UNAUTHORIZED, 'unauthorized');
        const conn: Conn = { user, socket, table: null, windowStart: Date.now(), messages: 0 };
        c = conn;
        conns.add(conn);
        for (const raw of early.splice(0)) onMessage(conn, raw);
      },
      (e: unknown) => {
        app.log.error(e);
        socket.close(1011, 'server error');
      },
    );
  });

  if (opts.staticDir) {
    await app.register(fastifyStatic, { root: opts.staticDir });
    app.setNotFoundHandler((req, reply) =>
      req.url.startsWith('/api') ? reply.code(404).send(errorBody('not_found')) : reply.sendFile('index.html'),
    );
  }

  app.addHook('onClose', async () => {
    for (const t of [...timers.values(), ...idleTimers.values()]) clearTimeout(t);
    db.close();
  });
  return app;
}
