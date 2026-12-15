import { type ClientMessage, type ServerMessage, WS_CLOSE, clientMessage } from '@skat/api';
import type { FastifyRequest } from 'fastify';
import type { WebSocket } from 'ws';
import { type User, seatName } from '../auth/session.ts';
import type { InviteLimiter } from '../auth/guests.ts';
import type { AuthEnv } from '../config.ts';
import type { DB } from '../db/db.ts';
import { sessionValid } from '../db/users.ts';
import { type Brain, createBotDriver } from './botDriver.ts';
import { type Table, TableError, everMember } from './table.ts';
import type { TableManager } from './tableManager.ts';
import type { App } from '../http/zod.ts';

interface Conn {
  user: User;
  ip: string;
  socket: WebSocket;
  table: Table | null;
  /** start of the current rate window and messages received in it */
  windowStart: number;
  messages: number;
}

export const WS_MAX_PAYLOAD = 16 * 1024;
const WS_WINDOW_MS = 10_000;
/** per rate window, and also the most messages buffered while a new socket's session is checked */
export const WS_MAX_MESSAGES = 100;

export interface GameHubOptions {
  db: DB;
  env: AuthEnv;
  manager: TableManager;
  currentUser(req: FastifyRequest): Promise<User | null>;
  /** how long a running hand waits for a disconnected player before it is re-dealt without them */
  reconnectGraceMs: number;
  /** how long a table stays active after its last member disconnected; spectators do not count */
  archiveAfterMs: number;
  invites: InviteLimiter;
  botBrain: Brain;
  botDelayMs: number;
  botTrickDelayMs: number;
}

/** The game sockets: who watches which table, the reconnect and idle timers, and the `/ws` route. */
export function createGameHub(app: App, o: GameHubOptions) {
  const { db, env, manager } = o;
  const conns = new Set<Conn>();
  const timers = new Map<Table, ReturnType<typeof setTimeout>>();
  const idleTimers = new Map<Table, ReturnType<typeof setTimeout>>();

  const send = (c: Conn, m: ServerMessage) => {
    if (c.socket.readyState === c.socket.OPEN) c.socket.send(JSON.stringify(m));
  };
  const at = (t: Table) => [...conns].filter((c) => c.table === t);

  const broadcast = (t: Table) => {
    const watching = at(t);
    const online = new Set(watching.map((c) => c.user.id));
    for (const c of watching) send(c, { type: 'table', table: t.view(c.user.id, online) });
  };

  const watchRedeal = (t: Table) => {
    clearTimeout(timers.get(t));
    timers.delete(t);
    const due = t.updateRedeal(o.reconnectGraceMs);
    if (due === null) return;
    const fire = () => {
      timers.delete(t);
      const offline = t.redealIfDue();
      if (offline) {
        const names = offline.map((id) => t.nameOf(id));
        for (const c of at(t)) send(c, { type: 'redealt', offline: names });
      }
      refresh(t);
    };
    timers.set(t, setTimeout(fire, Math.max(0, due - Date.now())));
  };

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
      idleTimers.set(t, setTimeout(fire, Math.max(0, since + o.archiveAfterMs - Date.now())));
    }
  };

  /** retired guests who still hold a seat, because the running hand needed it */
  const leaving = new Map<Table, Set<number>>();
  const freeSeats = (t: Table) => {
    const ids = leaving.get(t);
    if (!ids) return;
    for (const id of ids)
      if (!t.isMember(id) || !(t.handInProgress && t.current!.players.includes(id))) {
        ids.delete(id);
        if (t.leave(id)) manager.drop(t);
      }
    if (!ids.size) leaving.delete(t);
  };

  const bots = createBotDriver({
    brain: o.botBrain,
    delayMs: o.botDelayMs,
    trickDelayMs: o.botTrickDelayMs,
    refresh: (t) => refresh(t),
    log: (e) => app.log.error(e),
  });

  const refresh = (t: Table) => {
    freeSeats(t);
    watchRedeal(t);
    watchIdle(t);
    broadcast(t);
    bots.poke(t);
  };

  /** a table the hub did not see being created: wire its online check and start its idle clock */
  const adopt = (t: Table) => {
    t.isOnline = (uid) => at(t).some((c) => c.user.id === uid);
    watchIdle(t);
  };

  /** guests only come in by invitation; afterwards the table is theirs to return to */
  const admitGuest = (c: Conn, t: Table, code: string | undefined) => {
    if (everMember(db, t.id, c.user.id)) return;
    if (code === undefined) throw new TableError('invite_required');
    if (o.invites.blocked(c.ip)) throw new TableError('rate_limited');
    if (t.admits(code)) return;
    o.invites.failed(c.ip);
    throw new TableError('invite_required');
  };

  const handle = (c: Conn, msg: ClientMessage) => {
    if (msg.type === 'join') {
      const t = manager.open(msg.tableId);
      // a training table is its owner's alone, not even to watch
      if (!t || (t.bots && !t.isMember(c.user.id))) throw new TableError('table_not_found');
      if (c.user.isGuest) admitGuest(c, t, msg.code);
      const prev = c.table;
      c.table = t;
      // an archived table is only viewed
      if (!t.archived) t.join(c.user.id, seatName(c.user));
      if (prev && prev !== t) refresh(prev);
      refresh(t);
      return;
    }
    const t = c.table;
    if (!t) throw new TableError('not_joined');
    if (t.archived) throw new TableError('table_archived');
    const leave = () => {
      if (t.leave(c.user.id)) manager.drop(t);
      for (const other of at(t))
        if (other.user.id === c.user.id) {
          other.table = null;
          send(other, { type: 'left' });
        }
    };
    switch (msg.type) {
      case 'leave':
        leave();
        break;
      case 'archive':
        // closing a training table deletes it, so there is nothing left to show: the owner just leaves
        if (t.bots) leave();
        else {
          t.close(c.user.id);
          manager.drop(t);
        }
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
      socket.close(WS_CLOSE.forbiddenOrigin, 'forbidden origin');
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
      if (++c.messages > WS_MAX_MESSAGES) return socket.close(WS_CLOSE.rateLimit, 'rate limit');
      // sessions can expire or be revoked while the socket stays open; checked synchronously to keep the game loop sync
      if (!sessionValid(db, c.user.sessionToken)) return socket.close(WS_CLOSE.unauthorized, 'unauthorized');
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

    socket.on('message', (raw) => {
      if (c) onMessage(c, raw);
      else if (early.push(raw) > WS_MAX_MESSAGES) socket.close(WS_CLOSE.rateLimit, 'rate limit');
    });
    socket.on('close', () => {
      if (!c) return;
      conns.delete(c);
      if (c.table) refresh(c.table);
    });

    o.currentUser(req).then(
      (user) => {
        if (socket.readyState !== socket.OPEN) return;
        if (!user || user.mustChangePassword) return socket.close(WS_CLOSE.unauthorized, 'unauthorized');
        const conn: Conn = { user, ip: req.ip, socket, table: null, windowStart: Date.now(), messages: 0 };
        c = conn;
        conns.add(conn);
        for (const raw of early.splice(0)) onMessage(conn, raw);
      },
      (e: unknown) => {
        app.log.error(e);
        socket.close(WS_CLOSE.serverError, 'server error');
      },
    );
  });

  return {
    adopt,
    refresh,
    /** closes the sockets of the matching users, e.g. after a sign-out or password change */
    disconnect(match: (user: User) => boolean) {
      for (const c of conns) if (match(c.user)) c.socket.close(WS_CLOSE.unauthorized, 'unauthorized');
    },
    /** a retired guest: closes its sockets and gives up its seats */
    retire(userId: number) {
      for (const c of conns) if (c.user.id === userId) c.socket.close(WS_CLOSE.unauthorized, 'unauthorized');
      for (const t of [...manager.tables.values()])
        if (t.isMember(userId)) {
          // no new deal includes them, also while their seat is still needed
          t.setActive(userId, false);
          leaving.set(t, (leaving.get(t) ?? new Set()).add(userId));
          refresh(t);
        }
    },
    /** a renamed or deleted account: update open sockets and the tables showing the name */
    renamed(userId: number, displayName: string | undefined) {
      if (displayName !== undefined) for (const c of conns) if (c.user.id === userId) c.user.displayName = displayName;
      for (const t of manager.refreshName(userId)) refresh(t);
    },
    dispose() {
      for (const t of [...timers.values(), ...idleTimers.values()]) clearTimeout(t);
      bots.dispose();
    },
  };
}

export type GameHub = ReturnType<typeof createGameHub>;
