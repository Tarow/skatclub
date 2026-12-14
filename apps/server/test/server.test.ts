import type { ClientMessage, ServerMessage, TableView } from '@skat/api';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import WebSocket from 'ws';
import { buildApp } from '../src/app.ts';
import { listenLocal, sessionCookie } from './support.ts';

let app: Awaited<ReturnType<typeof buildApp>>;
let base: string;

beforeAll(async () => {
  app = await buildApp({ dbPath: ':memory:', reconnectGraceMs: 300 });
  base = await listenLocal(app);
});
afterAll(() => app.close());

async function register(username: string) {
  const res = await fetch(`http://${base}/api/auth/sign-up/email`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', origin: `http://${base}` },
    body: JSON.stringify({ username, email: `${username}@test.local`, password: 'secret123' }),
  });
  expect(res.status).toBe(200);
  const { user } = (await res.json()) as { user: { id: string } };
  return { id: Number(user.id), cookie: sessionCookie(res) };
}

class Client {
  ws!: WebSocket;
  view: TableView | null = null;
  errors: string[] = [];
  private waiters: (() => void)[] = [];
  constructor(public user: { id: number; cookie: string }) {}
  open() {
    this.ws = new WebSocket(`ws://${base}/ws`, { headers: { cookie: this.user.cookie } });
    this.ws.on('message', (raw: Buffer) => {
      const m = JSON.parse(raw.toString()) as ServerMessage;
      if (m.type === 'table') this.view = m.table;
      if (m.type === 'error') this.errors.push(m.code);
      this.waiters.splice(0).forEach((w) => w());
    });
    return new Promise((r) => this.ws.on('open', r));
  }
  send(m: ClientMessage) {
    this.ws.send(JSON.stringify(m));
  }
  async until(pred: (v: TableView) => boolean, ms = 2000) {
    const end = Date.now() + ms;
    while (!(this.view && pred(this.view))) {
      if (Date.now() > end) throw new Error('timeout; errors: ' + this.errors.join(','));
      await new Promise<void>((r) => {
        this.waiters.push(r);
        setTimeout(r, 50);
      });
    }
    return this.view;
  }
}

async function api(path: string, cookie: string, body?: unknown) {
  const res = await fetch(`http://${base}${path}`, {
    method: body ? 'POST' : 'GET',
    headers: { cookie, ...(body ? { 'content-type': 'application/json' } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  return { status: res.status, body: await res.json() };
}

/** Drives one hand with simple bots: Mittelhand bids 18, everyone else passes; cards = first legal. */
async function playHand(clients: Client[], ramschAll = false) {
  const byId = new Map(clients.map((c) => [c.user.id, c]));
  const fp = (v: TableView | null) =>
    v?.hand
      ? JSON.stringify([
          v.handNo,
          v.dealer,
          v.hand.phase,
          v.hand.bidLog.length,
          v.hand.trick.length,
          v.hand.tricksWon,
          v.hand.skatTaken,
        ])
      : '';
  const synced = async () => {
    const target = fp(clients[0]!.view);
    await Promise.all(clients.map((c) => c.until((v) => fp(v) === target)));
  };
  await synced();
  for (let guard = 0; guard < 200; guard++) {
    const v = clients[0]!.view!;
    const h = v.hand!;
    if (h.phase === 'done') return v;
    const uid = v.players[h.toAct!]!;
    const c = byId.get(uid)!;
    const hv = c.view!.hand!;
    const before = JSON.stringify(v.hand);
    if (hv.phase === 'bidding') {
      const bid = !ramschAll && hv.bidding.awaiting === 'bidder' && hv.bidding.value === 0 && hv.toAct === 1;
      c.send({ type: 'action', action: bid ? { type: 'bid', value: 18 } : { type: 'pass' } });
    } else if (hv.phase === 'skat') c.send({ type: 'action', action: { type: 'takeSkat' } });
    else if (hv.phase === 'declaring')
      c.send({ type: 'action', action: { type: 'declare', game: { kind: 'grand' }, discard: hv.hand.slice(0, 2) } });
    else c.send({ type: 'action', action: { type: 'play', card: hv.legal[0]! } });
    await clients[0]!.until((nv) => JSON.stringify(nv.hand) !== before);
    await synced();
  }
  throw new Error('hand did not finish');
}

describe('server', () => {
  it('rejects unauthenticated access and bad credentials', async () => {
    expect((await api('/api/tables', '')).status).toBe(401);
    const r = await fetch(`http://${base}/api/auth/sign-in/username`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', origin: `http://${base}` },
      body: JSON.stringify({ username: 'nobody', password: 'wrongpass' }),
    });
    expect(r.status).toBe(401);
  });

  it('plays hands at a 4-player table with rotation, scoring and persistence', async () => {
    const users = await Promise.all(['anna', 'ben', 'cora', 'dirk'].map(register));
    const clients = users.map((u) => new Client(u));
    await Promise.all(clients.map((c) => c.open()));

    const { body } = await api('/api/tables', users[0]!.cookie, {
      name: 'Stammtisch',
      settings: {
        ramsch: true,
        kontra: true,
        bock: true,
        bockTriggers: { sixtySixty: true, kontraLost: false, value100: false },
        scoringMode: 'lossesOnly',
      },
    });
    for (const c of clients) c.send({ type: 'join', tableId: body.id });
    await clients[0]!.until((v) => v.members.length === 4 && v.members.every((m) => m.online));

    clients[1]!.send({ type: 'start' });
    await clients[1]!.until(() => clients[1]!.errors.length > 0);
    expect(clients[1]!.errors[0]).toBe('host_only_start');

    clients[0]!.send({ type: 'start' });
    const v1 = await clients[0]!.until((v) => v.hand !== null);
    expect(v1.dealer).toBe(users[0]!.id);
    expect(v1.players).toEqual([users[1]!.id, users[2]!.id, users[3]!.id]);
    // dealer sits out and sees no cards
    expect(v1.hand!.you).toBeNull();
    expect(v1.hand!.hand).toEqual([]);

    const done = await playHand(clients);
    const r = done.lastResult!.result;
    expect(r.kind).toBe('game');
    expect(done.scores).toHaveLength(1);
    if (r.kind === 'game' && !r.won) {
      expect(done.totals[users[2]!.id]).toBe(-2 * r.finalValue);
    }

    clients[3]!.send({ type: 'nextHand' });
    const v2 = await clients[0]!.until((v) => v.hand?.phase === 'bidding');
    expect(v2.dealer).toBe(users[1]!.id);
    expect(v2.players).toEqual([users[2]!.id, users[3]!.id, users[0]!.id]);

    // all pass → Ramsch
    const done2 = await playHand(clients, true);
    const r2 = done2.lastResult!.result;
    expect(r2.kind).toBe('ramsch');
    expect(done2.scores).toHaveLength(2);
    const losers = Object.keys(done2.scores[1]!.deltas);
    expect(losers.length).toBeGreaterThan(0);

    const rec = await api(`/api/tables/${body.id}/hands/2`, users[0]!.cookie);
    expect(rec.status).toBe(200);
    expect(rec.body.record.initial.hands).toHaveLength(3);
    expect(rec.body.record.log.length).toBeGreaterThan(30);
    expect(rec.body.record.tricks).toHaveLength(10);
    expect(rec.body.record.sittingOut).toEqual([users[1]!.id]);

    const stats = await api(`/api/users/${users[2]!.id}/stats`, users[0]!.cookie);
    expect(stats.body.summary.handsPlayed).toBe(2);
    expect(stats.body.summary.declarerGames).toBe(1);
    expect(stats.body.byGame).toEqual([{ game: 'grand', games: 1, wins: r.kind === 'game' && r.won ? 1 : 0 }]);

    // own stats: Ramsch is no game, an open table has no place or scoring mode yet
    const won = r.kind === 'game' && r.won;
    const mine = (await api('/api/me/stats', users[2]!.cookie)).body;
    expect(mine).toMatchObject({
      games: 1,
      tables: 1,
      declarer: { games: 1, wins: +won, last: [won], longestStreak: +won },
      defender: { games: 0, wins: 0 },
      kinds: { grand: { games: 1, wins: +won }, suit: { games: 0, wins: 0 } },
      places: [0, 0, 0],
      modes: [],
    });
    expect(mine.declarer.highest).toEqual(won ? { value: r.gameValue, game: 'grand' } : null);
    const defender = (await api('/api/me/stats', users[1]!.cookie)).body;
    expect(defender.defender).toEqual({ games: 1, wins: +!won });

    // a player in a running hand cannot leave; a sitting-out member can
    clients[3]!.send({ type: 'nextHand' });
    const v3 = await clients[0]!.until((v) => v.handNo === 2 && v.hand?.phase === 'bidding');
    const playing = clients.find((c) => c.user.id === v3.players[0])!;
    playing.send({ type: 'leave' });
    await playing.until(() => playing.errors.includes('leave_while_playing'));
    const out = clients.find((c) => !v3.players.includes(c.user.id))!;
    out.send({ type: 'leave' });
    await clients[0]!.until((v) => v.members.length === 3 || clients[0] === out);

    for (const c of clients) c.ws.close();
  });
});

describe('disconnects', () => {
  async function table(names: string[]) {
    const users = await Promise.all(names.map(register));
    const clients = users.map((u) => new Client(u));
    await Promise.all(clients.map((c) => c.open()));
    const { body } = await api('/api/tables', users[0]!.cookie, { name: 'T' });
    for (const c of clients) c.send({ type: 'join', tableId: body.id });
    await clients[0]!.until((v) => v.members.length === names.length && v.members.every((m) => m.online));
    clients[0]!.send({ type: 'start' });
    await clients[0]!.until((v) => v.hand !== null);
    return { users, clients, tableId: body.id as number };
  }

  it('re-deals without a disconnected player when 3 others are present', async () => {
    const { users, clients, tableId } = await table(['erik', 'fritz', 'gerd', 'hans']);
    const v = clients[0]!.view!;
    const leaver = clients.find((c) => c.user.id === v.players[1])!;
    const firstDealer = v.dealer;
    leaver.ws.close();

    const paused = await clients[0]!.until((nv) => nv.redealAt !== null);
    expect(paused.status).toBe('paused');
    expect(paused.waitingFor).toEqual([leaver.user.id]);

    const redealt = await clients[0]!.until((nv) => nv.status === 'playing' && nv.waitingFor.length === 0);
    expect(redealt.players).not.toContain(leaver.user.id);
    expect(redealt.players).toHaveLength(3);
    expect(redealt.dealer).toBe(firstDealer);
    expect(redealt.redealAt).toBeNull();
    expect(redealt.scores).toHaveLength(0);

    // the leaver returns and is dealt in again from the next hand on
    const back = new Client(leaver.user);
    await back.open();
    back.send({ type: 'join', tableId });
    await clients[0]!.until((nv) => nv.members.every((m) => m.online));
    expect(clients[0]!.view!.players).not.toContain(leaver.user.id);
    expect(users).toHaveLength(4);
    for (const c of [...clients, back]) c.ws.close();
  });

  it('waits instead of re-dealing when fewer than 3 would remain', async () => {
    const { clients } = await table(['ida', 'jan', 'kai']);
    const leaver = clients[1]!;
    leaver.ws.close();
    const v = await clients[0]!.until((nv) => nv.status === 'paused');
    expect(v.redealAt).toBeNull();
    await new Promise((r) => setTimeout(r, 500));
    expect(clients[0]!.view!.status).toBe('paused');
    expect(clients[0]!.view!.players).toContain(leaver.user.id);
    for (const c of clients) c.ws.close();
  });
});

describe('seats and invite codes', () => {
  it('stops taking members at the seat limit and finds the table by its code', async () => {
    const users = await Promise.all(['sina', 'tom', 'uwe', 'vera'].map(register));
    const clients = users.map((u) => new Client(u));
    await Promise.all(clients.map((c) => c.open()));
    const settings = {
      ramsch: true,
      kontra: true,
      bock: false,
      bockTriggers: { sixtySixty: true, kontraLost: false, value100: false },
      scoringMode: 'lossesOnly',
      seats: 3,
    };
    const { body } = await api('/api/tables', users[0]!.cookie, { name: 'Klein', settings });
    for (const c of clients.slice(0, 3)) c.send({ type: 'join', tableId: body.id });
    await clients[0]!.until((v) => v.members.length === 3);
    clients[3]!.send({ type: 'join', tableId: body.id });
    // the fourth only watches
    const watched = await clients[3]!.until((v) => v.id === body.id);
    expect(watched.members.map((m) => m.userId)).not.toContain(users[3]!.id);

    expect(watched.inviteCode).toMatch(/^[BDKA][7-9] · (KREUZ|PIK|HERZ|KARO) · \d+$/);
    const typed = watched.inviteCode.toLowerCase().replace(/ · /g, ' ');
    const found = await api(`/api/tables/code/${encodeURIComponent(typed)}`, users[3]!.cookie);
    expect(found).toEqual({ status: 200, body: { id: body.id } });
    expect((await api('/api/tables/code/X9NOPE1', users[3]!.cookie)).status).toBe(404);

    const tooMany = await api('/api/tables', users[0]!.cookie, {
      name: 'Zu groß',
      settings: { ...settings, seats: 6 },
    });
    expect(tooMany.status).toBe(400);
    for (const c of clients) c.ws.close();
  });
});

describe('archiving', () => {
  let archiveApp: Awaited<ReturnType<typeof buildApp>>;
  let mainBase: string;
  const ARCHIVE_MS = 400;
  beforeAll(async () => {
    archiveApp = await buildApp({ dbPath: ':memory:', reconnectGraceMs: 60_000, archiveAfterMs: ARCHIVE_MS });
    mainBase = base;
    base = await listenLocal(archiveApp);
  });
  afterAll(async () => {
    base = mainBase;
    await archiveApp.close();
  });
  const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
  const threeSeats = {
    ramsch: false,
    kontra: false,
    bock: false,
    bockTriggers: { sixtySixty: true, kontraLost: false, value100: false },
    scoringMode: 'lossesOnly',
    seats: 3,
  };

  async function table(names: string[], settings = threeSeats) {
    const users = await Promise.all(names.map(register));
    const clients = users.map((u) => new Client(u));
    await Promise.all(clients.map((c) => c.open()));
    const { body } = await api('/api/tables', users[0]!.cookie, { name: 'Archiv', settings });
    for (const c of clients) c.send({ type: 'join', tableId: body.id });
    await clients[0]!.until((v) => v.members.length === names.length && v.members.every((m) => m.online));
    return { users, clients, tableId: body.id as number };
  }

  it('lets the host close the table between games and keeps it read-only', async () => {
    const { users, clients, tableId } = await table(['olga', 'paul', 'quirin']);
    const [host, other] = clients as [Client, Client, Client];
    host.send({ type: 'start' });
    await host.until((v) => v.hand?.phase === 'bidding');
    host.send({ type: 'archive' });
    await host.until(() => host.errors.includes('game_running'));
    const done = await playHand(clients);
    other.send({ type: 'archive' });
    await other.until(() => other.errors.includes('host_only_archive'));
    // one player leaves before the host closes the table
    const leaver = clients[2]!;
    leaver.send({ type: 'leave' });
    await host.until((nv) => nv.members.length === 2);

    host.send({ type: 'archive' });
    const v = await other.until((nv) => nv.archived !== null);
    expect(v.archived).toEqual({ at: expect.any(Number), reason: 'manual' });
    expect(v.hand).toBeNull();
    expect(v.scores).toEqual(done.scores);

    other.send({ type: 'nextHand' });
    await other.until(() => other.errors.includes('table_archived'));
    other.send({ type: 'leave' });
    await other.until(() => other.errors.filter((e) => e === 'table_archived').length === 2);

    const active = await api('/api/tables', users[0]!.cookie);
    expect(active.body.map((t: { id: number }) => t.id)).not.toContain(tableId);
    expect((await api(`/api/tables/code/${encodeURIComponent(v.inviteCode)}`, users[0]!.cookie)).status).toBe(404);
    const archived = await api('/api/tables/archived', users[1]!.cookie);
    const deltas = done.scores[0]!.deltas;
    const entry = {
      id: tableId,
      name: 'Archiv',
      scoringMode: 'lossesOnly',
      games: 1,
      lastAt: expect.any(Number),
      left: false,
      standings: users.map((u, i) => ({
        userId: u.id,
        name: ['olga', 'paul', 'quirin'][i],
        delta: deltas[u.id] ?? 0,
      })),
    };
    expect(archived.body).toEqual({ total: 1, tables: [entry] });
    expect((await api('/api/tables/archived', leaver.user.cookie)).body).toEqual({
      total: 1,
      tables: [{ ...entry, left: true }],
    });
    expect((await api('/api/tables/archived?offset=1', users[1]!.cookie)).body).toEqual({ total: 1, tables: [] });
    expect((await api(`/api/tables/${tableId}/hands/1`, users[1]!.cookie)).status).toBe(200);

    // own stats: the closed table joins its scoring mode; a player who left early keeps the score but has no place
    const mine = (await api('/api/me/stats', users[1]!.cookie)).body;
    const myDelta = deltas[users[1]!.id] ?? 0;
    expect(mine.modes).toEqual([
      { id: 'lossesOnly', tables: [{ id: tableId, name: 'Archiv', lastAt: entry.lastAt, delta: myDelta }] },
    ]);
    const place = users.filter((u) => (deltas[u.id] ?? 0) > myDelta).length;
    expect(mine.places).toEqual([0, 1, 2].map((i) => (i === place ? 1 : 0)));
    expect(mine.games).toBe(1);
    expect(mine.years).toEqual([new Date().getUTCFullYear()]);
    const left = (await api('/api/me/stats', leaver.user.cookie)).body;
    expect(left.modes[0].tables).toHaveLength(1);
    expect(left.places).toEqual([0, 0, 0]);
    const empty = (await api('/api/me/stats?year=2000', users[1]!.cookie)).body;
    expect(empty).toMatchObject({ games: 0, tables: 0, modes: [], places: [0, 0, 0], years: mine.years });

    // anyone opening it later only views it and does not become a member
    const visitor = new Client(await register('rita'));
    await visitor.open();
    visitor.send({ type: 'join', tableId });
    const seen = await visitor.until((nv) => nv.id === tableId);
    expect(seen.archived?.reason).toBe('manual');
    expect(seen.members.map((m) => m.userId)).not.toContain(visitor.user.id);
    expect((await api('/api/tables/archived', visitor.user.cookie)).body).toEqual({ total: 0, tables: [] });
    for (const c of [...clients, visitor]) c.ws.close();
  });

  it('Seeger-Fabian books plus points, the lost-game bonus also for the member sitting out', async () => {
    const { users, clients, tableId } = await table(['anke', 'bodo', 'cleo', 'dana'], {
      ...threeSeats,
      scoringMode: 'seegerFabian',
      seats: 4,
    });
    clients[0]!.send({ type: 'start' });
    await clients[0]!.until((v) => v.hand?.phase === 'bidding');
    const done = await playHand(clients);
    const row = done.scores[0]!;
    const r = row.result;
    if (r.kind !== 'game') throw new Error('expected a game');
    const declarer = row.players[r.declarer]!;
    const out = users.map((u) => u.id).filter((id) => !row.players.includes(id));
    expect(out).toHaveLength(1);
    expect(row.deltas).toEqual(
      r.won
        ? { [declarer]: r.finalValue + 50 }
        : Object.fromEntries(users.map((u) => [u.id, u.id === declarer ? -(2 * r.finalValue + 50) : 30])),
    );

    clients[0]!.send({ type: 'archive' });
    await clients[0]!.until((v) => v.archived !== null);
    const seated = users.find((u) => u.id === row.players[0])!;
    const archived = (await api('/api/tables/archived', seated.cookie)).body;
    expect(archived.tables[0]).toMatchObject({
      id: tableId,
      scoringMode: 'seegerFabian',
      standings: users.map((u) => ({ userId: u.id, delta: row.deltas[u.id] ?? 0 })),
    });
    const mine = (await api('/api/me/stats', seated.cookie)).body;
    expect(mine.modes).toEqual([
      {
        id: 'seegerFabian',
        tables: [{ id: tableId, name: 'Archiv', lastAt: expect.any(Number), delta: row.deltas[seated.id] ?? 0 }],
      },
    ]);
    for (const c of clients) c.ws.close();
  });

  it('archives once every member was gone for the set time and drops the unfinished hand', async () => {
    const { users, clients, tableId } = await table(['sven', 'tina', 'ute']);
    clients[0]!.send({ type: 'start' });
    await clients[0]!.until((v) => v.hand !== null);

    // a spectator does not keep the table alive
    const spectator = new Client(await register('viktor'));
    await spectator.open();
    spectator.send({ type: 'join', tableId });
    await spectator.until((v) => v.id === tableId);

    for (const c of clients) c.ws.close();
    await sleep(ARCHIVE_MS / 2);
    // a member coming back resets the clock
    const back = new Client(users[1]!);
    await back.open();
    back.send({ type: 'join', tableId });
    await back.until((v) => v.id === tableId);
    await sleep(ARCHIVE_MS);
    expect(back.view!.archived).toBeNull();
    expect(back.view!.hand).not.toBeNull();

    back.ws.close();
    const v = await spectator.until((nv) => nv.archived !== null, ARCHIVE_MS * 5);
    expect(v.archived!.reason).toBe('auto');
    expect(v.hand).toBeNull();
    expect(v.scores).toEqual([]);
    // no game was finished, so the table is not in anyone's archive
    expect((await api('/api/tables/archived', users[0]!.cookie)).body).toEqual({ total: 0, tables: [] });
    spectator.ws.close();
  });
});
