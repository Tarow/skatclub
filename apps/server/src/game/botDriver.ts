import { Worker } from 'node:worker_threads';
import type { BotLevel } from '@skat/api';
import { type Observation, legalActions, observe } from '@skat/bot';
import { type Action, type Seat, SEATS } from '@skat/engine';
import { type FromWorker, type ThinkRequest, type ToWorker, BotPool } from './botPool.ts';
import type { Table } from './table.ts';

/** Where bot decisions are computed. */
export interface Brain {
  think(key: string, level: BotLevel, obs: Observation): Promise<Action | null>;
  forget(prefix: string): void;
  close(): void;
}

/** In the server's own thread; for tests, where a worker cannot load TypeScript. */
export function localBrain(): Brain {
  const pool = new BotPool();
  return {
    think: async (key, level, obs) => pool.think(key, level, obs),
    forget: (prefix) => pool.forget(prefix),
    close() {},
  };
}

/** In a worker thread, started on first use and again after a crash. */
export function workerBrain(): Brain {
  type Pending = Map<number, { resolve(a: Action | null): void; reject(e: Error): void }>;
  // each worker has its own requests: a crashed one fails only those, not the ones of its replacement
  let worker: { w: Worker; pending: Pending } | null = null;
  let nextId = 0;

  const start = () => {
    const pending: Pending = new Map();
    // the source runs as .ts (tsx), the bundle as .js next to index.js
    const ext = import.meta.url.endsWith('.ts') ? 'ts' : 'js';
    const w = new Worker(new URL(`./botWorker.${ext}`, import.meta.url));
    w.unref();
    w.on('message', (m: FromWorker) => {
      const p = pending.get(m.id);
      pending.delete(m.id);
      if ('error' in m) p?.reject(new Error(m.error));
      else p?.resolve(m.action);
    });
    const self = { w, pending };
    // a crash emits 'error' and then 'exit'; by then a replacement may already be running
    const fail = (e: Error) => {
      if (worker === self) worker = null;
      for (const p of pending.values()) p.reject(e);
      pending.clear();
    };
    w.on('error', fail);
    w.on('exit', (code) => fail(new Error(`bot worker exited with ${code}`)));
    return self;
  };

  return {
    think(key, level, obs) {
      const req: ThinkRequest = { id: nextId++, key, level, obs };
      const target = (worker ??= start());
      return new Promise((resolve, reject) => {
        target.pending.set(req.id, { resolve, reject });
        target.w.postMessage(req satisfies ToWorker);
      });
    },
    forget(prefix) {
      worker?.w.postMessage({ forget: prefix } satisfies ToWorker);
    },
    close() {
      void worker?.w.terminate();
      worker = null;
    },
  };
}

/** a bot must never get the table stuck: after a failure it makes the first legal move, or lets a call pass */
function fallback(obs: Observation): Action | null {
  if (obs.toAct !== obs.seat) return null;
  return legalActions(obs).find((a) => a.type !== 'kontra' && a.type !== 're') ?? null;
}

export interface BotDriverOptions {
  brain: Brain;
  /** least time a bot takes for a move, so people can follow the game */
  delayMs: number;
  /** least time before a bot leads the next trick, so people can read the finished one */
  trickDelayMs: number;
  /** after a bot acted: broadcast, which pokes the driver again */
  refresh(t: Table): void;
  log(e: unknown): void;
}

/**
 * Lets the bots of training tables play: after every change it finds a bot with something to do and asks the brain.
 * One decision per table at a time; out-of-turn calls (Kontra/Re) are offered once per position.
 */
export function createBotDriver(o: BotDriverOptions) {
  const thinking = new Set<Table>();
  /** after shutdown, answers still arriving from the brain are dropped */
  let disposed = false;
  /** per table: the position and the seats that already let an out-of-turn call pass there */
  const passed = new Map<Table, { log: number; handNo: number; seats: Set<Seat> }>();
  const timers = new Set<ReturnType<typeof setTimeout>>();

  const later = (ms: number, fn: () => void) => {
    if (disposed) return;
    const id = setTimeout(() => {
      timers.delete(id);
      fn();
    }, ms);
    timers.add(id);
  };

  const passedAt = (t: Table) => {
    const s = t.current!.state;
    let p = passed.get(t);
    if (!p || p.log !== s.log.length || p.handNo !== t.handNo)
      passed.set(t, (p = { log: s.log.length, handNo: t.handNo, seats: new Set() }));
    return p.seats;
  };

  /** the bot seat to ask next: one that may call Kontra/Re out of turn first, else the one whose turn it is */
  function next(t: Table): { seat: Seat; userId: number; obs: Observation } | null {
    const cur = t.current!;
    const done = passedAt(t);
    let turn: { seat: Seat; userId: number; obs: Observation } | null = null;
    for (const seat of SEATS) {
      const userId = cur.players[seat]!;
      if (!t.isBot(userId)) continue;
      const obs = observe(cur.state, seat);
      if (obs.toAct === seat) turn = { seat, userId, obs };
      else if ((obs.canKontra || obs.canRe) && !done.has(seat)) return { seat, userId, obs };
    }
    return turn;
  }

  function poke(t: Table) {
    if (!t.bots || disposed) return;
    if (t.archived) {
      passed.delete(t);
      o.brain.forget(`${t.id}:`);
      return;
    }
    if (thinking.has(t) || !t.handInProgress) return;
    const ask = next(t);
    if (!ask) return;
    const state = t.current!.state;
    thinking.add(t);
    const started = Date.now();
    const leads = ask.obs.toAct === ask.seat && ask.obs.trick.length === 0 && ask.obs.tricks.length > 0;
    const delay = leads ? o.trickDelayMs : o.delayMs;
    const finish = (action: Action | null, fallBack = true): void => {
      thinking.delete(t);
      if (disposed) return;
      // the hand moved on meanwhile (the human called Kontra, the table closed …): look again
      if (t.archived || !t.current || t.current.state !== state) return poke(t);
      if (!action) {
        if (ask.obs.toAct === ask.seat) return fallBack ? finish(fallback(ask.obs), false) : undefined;
        passedAt(t).add(ask.seat);
        return poke(t);
      }
      try {
        t.act(ask.userId, action);
      } catch (e) {
        o.log(e);
        if (fallBack) finish(fallback(ask.obs), false);
        return;
      }
      o.refresh(t);
    };
    o.brain.think(`${t.id}:${ask.userId}`, t.bots, ask.obs).then(
      (action) => later(Math.max(0, delay - (Date.now() - started)), () => finish(action)),
      (e: unknown) => {
        // terminating the worker at shutdown rejects what it was still working on
        if (disposed) return;
        o.log(e);
        finish(fallback(ask.obs), false);
      },
    );
  }

  return {
    poke,
    dispose() {
      disposed = true;
      for (const id of timers) clearTimeout(id);
      o.brain.close();
    },
  };
}

export type BotDriver = ReturnType<typeof createBotDriver>;
