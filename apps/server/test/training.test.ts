import type { ClientMessage, ServerMessage, TableView } from '@skat/api';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import WebSocket from 'ws';
import { buildApp } from '../src/app.ts';
import { localBrain } from '../src/game/botDriver.ts';
import { listenLocal, sessionCookie } from './support.ts';

let app: Awaited<ReturnType<typeof buildApp>>;
let base: string;

beforeAll(async () => {
  app = await buildApp({ dbPath: ':memory:', botBrain: localBrain(), botDelayMs: 0, botTrickDelayMs: 0 });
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

async function api(path: string, cookie: string, body?: unknown) {
  const res = await fetch(`http://${base}${path}`, {
    method: body ? 'POST' : 'GET',
    headers: { cookie, ...(body ? { 'content-type': 'application/json' } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  return { status: res.status, body: await res.json() };
}

class Client {
  ws!: WebSocket;
  view: TableView | null = null;
  errors: string[] = [];
  left = false;
  private waiters: (() => void)[] = [];
  constructor(public user: { id: number; cookie: string }) {}
  open() {
    this.ws = new WebSocket(`ws://${base}/ws`, { headers: { cookie: this.user.cookie } });
    this.ws.on('message', (raw: Buffer) => {
      const m = JSON.parse(raw.toString()) as ServerMessage;
      if (m.type === 'table') this.view = m.table;
      if (m.type === 'error') this.errors.push(m.code);
      if (m.type === 'left') this.left = true;
      this.waiters.splice(0).forEach((w) => w());
    });
    return new Promise((r) => this.ws.on('open', r));
  }
  send(m: ClientMessage) {
    this.ws.send(JSON.stringify(m));
  }
  async until(pred: () => boolean, ms = 10_000) {
    const end = Date.now() + ms;
    while (!pred()) {
      if (Date.now() > end) throw new Error('timeout; errors: ' + this.errors.join(','));
      await new Promise<void>((r) => {
        this.waiters.push(r);
        setTimeout(r, 50);
      });
    }
  }
}

const SETTINGS = {
  ramsch: true,
  kontra: true,
  bock: false,
  bockTriggers: { sixtySixty: true, kontraLost: false, value100: false },
  scoringMode: 'seegerFabian',
};

describe('training tables', () => {
  it('seat two bots that play with the owner, stay private, count nowhere and vanish when closed', async () => {
    const owner = await register('trainee');
    const other = await register('nosy');
    const { status, body } = await api('/api/tables', owner.cookie, {
      name: 'Übung',
      settings: SETTINGS,
      bots: 'beginner',
    });
    expect(status).toBe(200);
    const tableId = body.id as number;

    const lobby = await api('/api/tables', owner.cookie);
    expect(lobby.body).toHaveLength(1);
    expect(lobby.body[0].bots).toBe('beginner');
    expect((await api('/api/tables', other.cookie)).body).toHaveLength(0);

    const intruder = new Client(other);
    await intruder.open();
    intruder.send({ type: 'join', tableId });
    await intruder.until(() => intruder.errors.includes('table_not_found'));

    const c = new Client(owner);
    await c.open();
    c.send({ type: 'join', tableId });
    await c.until(() => c.view?.members.length === 3);
    const v = c.view!;
    expect(v.bots).toBe('beginner');
    expect(v.settings.seats).toBe(3);
    expect(v.members.filter((m) => m.bot)).toHaveLength(2);
    expect(v.members.every((m) => m.online)).toBe(true);

    // the owner always passes and plays the first legal card; the bots do the rest
    c.send({ type: 'start' });
    for (let hands = 0; hands < 3; hands++) {
      for (let guard = 0; guard < 100; guard++) {
        await c.until(() => {
          const h = c.view?.hand;
          return !!h && (h.phase === 'done' || c.view!.players[h.toAct!] === owner.id);
        });
        const h = c.view!.hand!;
        if (h.phase === 'done') break;
        const before = JSON.stringify(h);
        const playing = h.phase === 'playing';
        c.send({ type: 'action', action: playing ? { type: 'play', card: h.legal[0]! } : { type: 'pass' } });
        await c.until(() => JSON.stringify(c.view?.hand) !== before);
      }
      expect(c.view!.hand!.phase).toBe('done');
      expect(c.view!.scores).toHaveLength(hands + 1);
      if (hands < 2) {
        c.send({ type: 'nextHand' });
        await c.until(() => c.view!.hand?.phase === 'bidding');
      }
    }
    expect(c.errors).toEqual([]);

    expect((await api('/api/me/stats', owner.cookie)).body.games).toBe(0);
    expect((await api(`/api/users/${owner.id}/stats`, owner.cookie)).body.summary.handsPlayed).toBe(0);

    c.send({ type: 'leave' });
    await c.until(() => c.left);
    expect((await api('/api/tables', owner.cookie)).body).toHaveLength(0);
    expect((await api('/api/tables/archived', owner.cookie)).body.total).toBe(0);
    c.send({ type: 'join', tableId });
    await c.until(() => c.errors.includes('table_not_found'));
  });
});
