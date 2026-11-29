import type { ClientMessage, ServerMessage, TableView } from '@skat/engine';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import WebSocket from 'ws';
import { buildApp } from './app.ts';
import { sessionCookie } from './testing.ts';

let app: Awaited<ReturnType<typeof buildApp>>;
let base: string;

beforeAll(async () => {
  app = await buildApp({ dbPath: ':memory:', reconnectGraceMs: 300 });
  await app.listen({ port: 0, host: '127.0.0.1' });
  const addr = app.server.address() as { port: number };
  base = `127.0.0.1:${addr.port}`;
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
    this.ws.on('message', (raw) => {
      const m = JSON.parse(String(raw)) as ServerMessage;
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
    return this.view!;
  }
}

async function api(path: string, cookie: string, body?: unknown) {
  const res = await fetch(`http://${base}${path}`, {
    method: body ? 'POST' : 'GET',
    headers: { cookie, ...(body ? { 'content-type': 'application/json' } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  return { status: res.status, body: (await res.json()) as any };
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
    expect(stats.body.recent).toHaveLength(2);
    expect(done2.scores[1]!.result.kind).toBe('ramsch');
    expect(stats.body.summary.declarerGames).toBe(1);
    expect(stats.body.byGame).toEqual([{ game: 'grand', games: 1, wins: r.kind === 'game' && r.won ? 1 : 0 }]);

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
