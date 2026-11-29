import cookie from '@fastify/cookie';
import fastifyStatic from '@fastify/static';
import websocket from '@fastify/websocket';
import { type ClientMessage, type ServerMessage, DEFAULT_SETTINGS, isCard, SUITS } from '@skat/engine';
import Fastify from 'fastify';
import type { WebSocket } from 'ws';
import { z } from 'zod';
import {
  type User,
  createSession,
  deleteSession,
  hashPassword,
  SESSION_COOKIE,
  userForSession,
  verifyPassword,
} from './auth.ts';
import { openDb } from './db.ts';
import { type Table, TableError, TableManager } from './table.ts';

const card = z.string().refine(isCard);
const gameType = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('suit'), trump: z.enum(SUITS) }),
  z.object({ kind: z.literal('grand') }),
  z.object({ kind: z.literal('null') }),
]);
const action = z.discriminatedUnion('type', [
  z.object({ type: z.literal('bid'), value: z.number().int() }),
  z.object({ type: z.literal('hold') }),
  z.object({ type: z.literal('pass') }),
  z.object({ type: z.literal('takeSkat') }),
  z.object({ type: z.literal('playHand') }),
  z.object({
    type: z.literal('declare'),
    game: gameType,
    discard: z.array(card).max(2).optional(),
    schneider: z.boolean().optional(),
    schwarz: z.boolean().optional(),
    ouvert: z.boolean().optional(),
  }),
  z.object({ type: z.literal('kontra') }),
  z.object({ type: z.literal('re') }),
  z.object({ type: z.literal('play'), card }),
]);
const clientMessage = z.discriminatedUnion('type', [
  z.object({ type: z.literal('join'), tableId: z.number().int() }),
  z.object({ type: z.literal('leave') }),
  z.object({ type: z.literal('start') }),
  z.object({ type: z.literal('nextHand') }),
  z.object({ type: z.literal('abort') }),
  z.object({ type: z.literal('setActive'), active: z.boolean() }),
  z.object({ type: z.literal('action'), action }),
]);
const credentials = z.object({
  username: z
    .string()
    .trim()
    .min(2)
    .max(24)
    .regex(/^[\p{L}\p{N}_.-]+$/u),
  password: z.string().min(6).max(200),
});
const settingsSchema = z.object({
  ramsch: z.boolean(),
  kontra: z.boolean(),
  bock: z.boolean(),
  bockTriggers: z.object({ sixtySixty: z.boolean(), kontraLost: z.boolean(), value100: z.boolean() }),
  scoringMode: z.enum(['lossesOnly', 'opponentsPay']),
});
const createTable = z.object({ name: z.string().trim().min(1).max(40), settings: settingsSchema.optional() });

interface Conn {
  user: User;
  socket: WebSocket;
  table: Table | null;
}

export interface AppOptions {
  dbPath: string;
  staticDir?: string;
  logger?: boolean;
  /** how long a running hand waits for a disconnected player before it is re-dealt without them */
  reconnectGraceMs?: number;
}

export async function buildApp(opts: AppOptions) {
  const db = openDb(opts.dbPath);
  const manager = new TableManager(db);
  const conns = new Set<Conn>();
  const app = Fastify({ logger: opts.logger ?? false });
  await app.register(cookie);
  await app.register(websocket);

  const currentUser = (req: { cookies: Record<string, string | undefined> }) =>
    userForSession(db, req.cookies[SESSION_COOKIE]);

  const setSession = (reply: { setCookie: Function }, userId: number) =>
    reply.setCookie(SESSION_COOKIE, createSession(db, userId), {
      path: '/',
      httpOnly: true,
      sameSite: 'lax',
      maxAge: 30 * 24 * 3600,
    });

  app.post('/api/register', async (req, reply) => {
    const p = credentials.safeParse(req.body);
    if (!p.success) return reply.code(400).send({ error: 'Ungültiger Name oder Passwort (min. 6 Zeichen)' });
    const exists = db.prepare('SELECT 1 FROM users WHERE username = ?').get(p.data.username);
    if (exists) return reply.code(409).send({ error: 'Name bereits vergeben' });
    const res = db
      .prepare('INSERT INTO users (username, password_hash, created_at) VALUES (?, ?, ?)')
      .run(p.data.username, await hashPassword(p.data.password), Date.now());
    const id = Number(res.lastInsertRowid);
    setSession(reply, id);
    return { id, username: p.data.username };
  });

  app.post('/api/login', async (req, reply) => {
    const p = credentials.safeParse(req.body);
    const row = p.success
      ? (db.prepare('SELECT id, username, password_hash FROM users WHERE username = ?').get(p.data.username) as
          | { id: number; username: string; password_hash: string }
          | undefined)
      : undefined;
    if (!row || !(await verifyPassword(p.data!.password, row.password_hash)))
      return reply.code(401).send({ error: 'Name oder Passwort falsch' });
    setSession(reply, row.id);
    return { id: row.id, username: row.username };
  });

  app.post('/api/logout', async (req, reply) => {
    const t = req.cookies[SESSION_COOKIE];
    if (t) deleteSession(db, t);
    reply.clearCookie(SESSION_COOKIE, { path: '/' });
    return { ok: true };
  });

  app.get('/api/me', async (req, reply) => {
    const u = currentUser(req);
    if (!u) return reply.code(401).send({ error: 'Nicht angemeldet' });
    const row = db.prepare('SELECT created_at AS createdAt FROM users WHERE id = ?').get(u.id) as { createdAt: number };
    return { ...u, createdAt: row.createdAt };
  });

  app.get('/api/tables', async (req, reply) => {
    if (!currentUser(req)) return reply.code(401).send({ error: 'Nicht angemeldet' });
    return manager.list();
  });

  app.post('/api/tables', async (req, reply) => {
    const u = currentUser(req);
    if (!u) return reply.code(401).send({ error: 'Nicht angemeldet' });
    const p = createTable.safeParse(req.body);
    if (!p.success) return reply.code(400).send({ error: 'Ungültige Eingabe' });
    const t = manager.create(u.id, u.username, p.data.name, p.data.settings ?? DEFAULT_SETTINGS);
    return { id: t.id };
  });

  // Full replayable record of a single hand, for analysis tooling.
  app.get('/api/tables/:id/hands/:no', async (req, reply) => {
    if (!currentUser(req)) return reply.code(401).send({ error: 'Nicht angemeldet' });
    const { id, no } = req.params as { id: string; no: string };
    const row = db
      .prepare('SELECT record_json, result_json FROM hands WHERE table_id = ? AND hand_no = ?')
      .get(+id, +no) as { record_json: string; result_json: string } | undefined;
    if (!row) return reply.code(404).send({ error: 'Nicht gefunden' });
    return { record: JSON.parse(row.record_json), result: JSON.parse(row.result_json) };
  });

  app.get('/api/users/:id/stats', async (req, reply) => {
    if (!currentUser(req)) return reply.code(401).send({ error: 'Nicht angemeldet' });
    const id = +(req.params as { id: string }).id;
    const user = db.prepare('SELECT id, username, created_at AS createdAt FROM users WHERE id = ?').get(id);
    if (!user) return reply.code(404).send({ error: 'Nicht gefunden' });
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
      .get(id);
    const byGame = db
      .prepare(
        `SELECT h.game, COUNT(*) AS games, SUM(h.won) AS wins
         FROM hand_players hp JOIN hands h ON h.id = hp.hand_id
         WHERE hp.user_id = ? AND hp.role = 'declarer' GROUP BY h.game ORDER BY games DESC`,
      )
      .all(id);
    const recent = db
      .prepare(
        `SELECT t.name AS tableName, h.table_id AS tableId, h.hand_no AS handNo, h.kind, h.game, hp.role,
                h.won, h.final_value AS value, hp.delta, h.ended_at AS endedAt
         FROM hand_players hp JOIN hands h ON h.id = hp.hand_id JOIN tables t ON t.id = h.table_id
         WHERE hp.user_id = ? AND hp.seat IS NOT NULL ORDER BY h.ended_at DESC LIMIT 12`,
      )
      .all(id);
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
        const names = offline.map((id) => t.nameOf(id)).join(', ');
        const message = `${names} ${offline.length > 1 ? 'sind' : 'ist'} offline. Es wurde ohne ${offline.length > 1 ? 'sie' : names} neu gegeben.`;
        for (const c of conns) if (c.table === t) send(c, { type: 'notice', message });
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
      if (!t || t.closed) throw new TableError('Tisch nicht gefunden');
      const prev = c.table;
      c.table = t;
      attach(t);
      t.join(c.user.id, c.user.username);
      if (prev && prev !== t) refresh(prev);
      refresh(t);
      return;
    }
    const t = c.table;
    if (!t) throw new TableError('Keinem Tisch beigetreten');
    switch (msg.type) {
      case 'leave':
        t.leave(c.user.id);
        for (const o of conns) if (o.table === t && o.user.id === c.user.id) {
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

  app.get('/ws', { websocket: true }, (socket, req) => {
    const user = currentUser(req);
    if (!user) {
      socket.close(4001, 'unauthorized');
      return;
    }
    const c: Conn = { user, socket, table: null };
    conns.add(c);
    socket.on('message', (raw) => {
      let parsed: unknown;
      try {
        parsed = JSON.parse(String(raw));
      } catch {
        return send(c, { type: 'error', message: 'Ungültige Nachricht' });
      }
      const p = clientMessage.safeParse(parsed);
      if (!p.success) return send(c, { type: 'error', message: 'Ungültige Nachricht' });
      try {
        handle(c, p.data as ClientMessage);
      } catch (e) {
        if (e instanceof TableError) send(c, { type: 'error', message: e.message });
        else {
          app.log.error(e);
          send(c, { type: 'error', message: 'Serverfehler' });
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
      req.url.startsWith('/api') ? reply.code(404).send({ error: 'Not found' }) : reply.sendFile('index.html'),
    );
  }

  app.addHook('onClose', async () => {
    for (const t of timers.values()) clearTimeout(t);
    db.close();
  });
  return app;
}
