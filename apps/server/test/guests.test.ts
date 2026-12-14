import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { GUEST_MARK, type ServerMessage, type TableView, WS_CLOSE } from '@skat/api';
import { afterAll, describe, expect, it } from 'vitest';
import WebSocket from 'ws';
import { buildApp } from '../src/app.ts';
import { type AuthEnv, DEFAULT_AUTH_ENV } from '../src/config.ts';
import { openDb } from '../src/db/db.ts';
import { listenLocal, sessionCookie } from './support.ts';

const dir = mkdtempSync(join(tmpdir(), 'skat-guests-'));
afterAll(() => rmSync(dir, { recursive: true, force: true }));
let dbNo = 0;

async function start(auth: Partial<AuthEnv> = {}) {
  const dbPath = join(dir, `${++dbNo}.db`);
  const app = await buildApp({
    dbPath,
    auth: { ...DEFAULT_AUTH_ENV, adminUsername: 'admin', adminPassword: 'admin-secret', ...auth },
  });
  const host = await listenLocal(app);
  const base = `http://${host}`;
  const call = async (method: string, path: string, cookie = '', body?: unknown) => {
    const res = await fetch(base + path, {
      method,
      headers: { cookie, origin: base, ...(body !== undefined ? { 'content-type': 'application/json' } : {}) },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
    const text = await res.text();
    return { status: res.status, body: text ? JSON.parse(text) : null, cookie: sessionCookie(res) };
  };
  const login = async (username: string, password: string, cookie = '') =>
    (await call('POST', '/api/auth/sign-in/username', cookie, { username, password })).cookie;
  const register = async (username: string) =>
    (
      await call('POST', '/api/auth/sign-up/email', '', {
        username,
        email: `${username}@club.test`,
        password: 'secret123',
      })
    ).cookie;
  const guest = async (name: string) => {
    const res = await call('POST', '/api/auth/sign-in/anonymous', '', { name });
    expect(res.status).toBe(200);
    const me = await call('GET', '/api/me', res.cookie);
    return { id: me.body.id as number, cookie: res.cookie };
  };
  const enableGuests = async () =>
    expect(
      (await call('PUT', '/api/admin/auth', await login('admin', 'admin-secret'), { guestsEnabled: true })).status,
    ).toBe(200);
  return { app, host, dbPath, call, login, register, guest, enableGuests };
}

function socket(host: string, cookie: string) {
  const ws = new WebSocket(`ws://${host}/ws`, { headers: { cookie } });
  const s = {
    ws,
    view: null as TableView | null,
    errors: [] as string[],
    closed: new Promise<number>((r) => ws.on('close', (code) => r(code))),
    opened: new Promise((r) => ws.on('open', r)),
    send: (m: object) => ws.send(JSON.stringify(m)),
    async until<T>(read: () => T | null | undefined | false, ms = 2000): Promise<T> {
      const end = Date.now() + ms;
      for (;;) {
        const v = read();
        if (v) return v;
        if (Date.now() > end) throw new Error(`timeout; errors: ${s.errors.join(',')}`);
        await new Promise((r) => setTimeout(r, 20));
      }
    },
  };
  ws.on('message', (raw: Buffer) => {
    const m = JSON.parse(raw.toString()) as ServerMessage;
    if (m.type === 'table') s.view = m.table;
    if (m.type === 'error') s.errors.push(m.code);
  });
  return s;
}

describe('guest players', () => {
  it('are off by default and can be switched on by an admin', async () => {
    const s = await start();
    expect((await s.call('GET', '/api/config/auth')).body.guestsEnabled).toBe(false);
    const refused = await s.call('POST', '/api/auth/sign-in/anonymous', '', { name: 'Max' });
    expect(refused).toMatchObject({ status: 403, body: { error: 'guests_disabled' } });
    await s.enableGuests();
    expect((await s.call('GET', '/api/config/auth')).body.guestsEnabled).toBe(true);
    await s.app.close();
  });

  it('are locked by GUESTS_ENABLED', async () => {
    const s = await start({ guestsEnabled: true });
    const admin = await s.login('admin', 'admin-secret');
    const auth = await s.call('GET', '/api/admin/auth', admin);
    expect(auth.body.guestsEnabled).toEqual({ value: true, source: 'env' });
    const put = await s.call('PUT', '/api/admin/auth', admin, { guestsEnabled: false });
    expect(put).toMatchObject({ status: 409, body: { error: 'setting_from_env' } });
    await s.app.close();
  });

  it('sign in with just a name and may only play', async () => {
    const s = await start({ guestsEnabled: true });
    for (const name of ['', ' ', 'x'.repeat(21), `Max${GUEST_MARK}`]) {
      const bad = await s.call('POST', '/api/auth/sign-in/anonymous', '', { name });
      expect(bad).toMatchObject({ status: 400, body: { error: 'invalid_input' } });
    }
    const extra = await s.call('POST', '/api/auth/sign-in/anonymous', '', { name: 'Max', isAdmin: true });
    expect(extra.status).toBe(400);

    const g = await s.guest(' Max ');
    const me = (await s.call('GET', '/api/me', g.cookie)).body;
    expect(me).toMatchObject({ displayName: 'Max', isGuest: true, isAdmin: false, hasPassword: false });
    expect(me.username).toMatch(/^guest:/);
    // the guest's session is short
    const db = openDb(s.dbPath);
    const { expires_at } = db.prepare('SELECT expires_at FROM session WHERE user_id = ?').get(g.id) as {
      expires_at: string;
    };
    db.close();
    expect(Date.parse(expires_at) - Date.now()).toBeLessThanOrEqual(24 * 3600 * 1000);

    for (const [method, path, body] of [
      ['POST', '/api/tables', { name: 'Gasttisch' }],
      ['GET', '/api/tables/archived'],
      ['GET', `/api/users/${g.id}/stats`],
      ['GET', '/api/me/stats'],
      ['PATCH', '/api/account', { displayName: 'Moritz' }],
      ['POST', '/api/account/password', { next: 'secret123' }],
    ] as const) {
      const res = await s.call(method, path, g.cookie, body);
      expect(res, `${method} ${path}`).toMatchObject({ status: 403, body: { error: 'guest_forbidden' } });
    }
    const admin = await s.login('admin', 'admin-secret');
    const users = (await s.call('GET', '/api/admin/users', admin)).body as { id: number }[];
    expect(users.map((u) => u.id)).not.toContain(g.id);
    await s.app.close();
  });

  it('join a table only with its invite code, then come back without it', async () => {
    const s = await start({ guestsEnabled: true });
    const host = await s.register('heinz');
    const other = await s.call('POST', '/api/tables', host, { name: 'Andere' });
    const t = await s.call('POST', '/api/tables', host, { name: 'Stammtisch' });
    const g = await s.guest('Max');

    const ws = socket(s.host, g.cookie);
    await ws.opened;
    ws.send({ type: 'join', tableId: t.body.id });
    await ws.until(() => ws.errors.includes('invite_required'));
    expect(ws.view).toBeNull();

    const hostWs = socket(s.host, host);
    await hostWs.opened;
    hostWs.send({ type: 'join', tableId: t.body.id });
    const code = (await hostWs.until(() => hostWs.view)).inviteCode;
    ws.send({ type: 'join', tableId: other.body.id, code });
    await ws.until(() => ws.errors.filter((e) => e === 'invite_required').length === 2);
    ws.send({ type: 'join', tableId: t.body.id, code });
    const view = await ws.until(() => ws.view?.members.length === 2 && ws.view);
    expect(view.members.map((m) => m.name)).toEqual(['heinz', `Max${GUEST_MARK}`]);

    const list = (await s.call('GET', '/api/tables', g.cookie)).body as { id: number }[];
    expect(list.map((x) => x.id)).toEqual([t.body.id]);
    expect((await s.call('GET', `/api/tables/${other.body.id}/hands/1`, g.cookie)).status).toBe(403);

    ws.ws.close();
    await ws.closed;
    const again = socket(s.host, g.cookie);
    await again.opened;
    again.send({ type: 'join', tableId: t.body.id });
    await again.until(() => again.view);
    expect(again.errors).toEqual([]);
    again.ws.close();
    hostWs.ws.close();
    await s.app.close();
  });

  it('are retired when switched off, when their session expired and when they sign in to an account', async () => {
    const s = await start();
    await s.enableGuests();
    const host = await s.register('heinz');
    const t = await s.call('POST', '/api/tables', host, { name: 'Stammtisch' });
    const hostWs = socket(s.host, host);
    await hostWs.opened;
    hostWs.send({ type: 'join', tableId: t.body.id });
    const code = (await hostWs.until(() => hostWs.view)).inviteCode;

    // expired: gives up the seat, keeps the marked name
    const expired = await s.guest('Max');
    const ws = socket(s.host, expired.cookie);
    await ws.opened;
    ws.send({ type: 'join', tableId: t.body.id, code });
    await hostWs.until(() => hostWs.view?.members.length === 2);
    const db = openDb(s.dbPath);
    db.prepare("UPDATE session SET expires_at = '2000-01-01T00:00:00.000Z' WHERE user_id = ?").run(expired.id);
    db.prepare("UPDATE users SET created_at = '2000-01-01T00:00:00.000Z' WHERE id = ?").run(expired.id);
    const admin = await s.login('admin', 'admin-secret');
    expect((await s.call('PUT', '/api/admin/auth', admin, {})).status).toBe(200);
    expect(await ws.closed).toBe(WS_CLOSE.unauthorized);
    await hostWs.until(() => hostWs.view?.members.length === 1);
    const row = db.prepare('SELECT deleted_at FROM users WHERE id = ?').get(expired.id) as { deleted_at: number };
    expect(row.deleted_at).toBeGreaterThan(0);
    expect(db.prepare('SELECT COUNT(*) AS n FROM session WHERE user_id = ?').get(expired.id)).toEqual({ n: 0 });

    // signs in to an account in the same browser
    const switching = await s.guest('Moritz');
    await s.register('moritz');
    const account = await s.login('moritz', 'secret123', switching.cookie);
    expect((await s.call('GET', '/api/me', account)).body).toMatchObject({ username: 'moritz', isGuest: false });
    expect((await s.call('GET', '/api/me', switching.cookie)).status).toBe(401);

    // switched off
    const late = await s.guest('Lena');
    expect((await s.call('PUT', '/api/admin/auth', admin, { guestsEnabled: false })).status).toBe(200);
    expect((await s.call('GET', '/api/me', late.cookie)).status).toBe(401);
    const retired = db.prepare('SELECT COUNT(*) AS n FROM users WHERE is_anonymous = 1 AND deleted_at IS NOT NULL');
    expect(retired.get()).toEqual({ n: 3 });
    db.close();
    hostWs.ws.close();
    await s.app.close();
  });

  it('may pick a language but not touch the account or link a provider identity', async () => {
    const s = await start({ guestsEnabled: true });
    const g = await s.guest('Max');
    expect((await s.call('PATCH', '/api/account', g.cookie, { locale: 'en' })).body).toMatchObject({ locale: 'en' });
    const rename = await s.call('PATCH', '/api/account', g.cookie, { locale: 'de', displayName: 'Moritz' });
    expect(rename).toMatchObject({ status: 403, body: { error: 'guest_forbidden' } });
    const link = await s.call('POST', '/api/auth/link-social', g.cookie, {
      provider: 'oidc',
      callbackURL: '/#/',
      errorCallbackURL: '/#/',
    });
    expect(link).toMatchObject({ status: 403, body: { error: 'guest_forbidden' } });
    await s.app.close();
  });

  it('cannot guess invite codes', async () => {
    const s = await start({ guestsEnabled: true });
    const host = await s.register('heinz');
    const t = await s.call('POST', '/api/tables', host, { name: 'Stammtisch' });
    const hostWs = socket(s.host, host);
    await hostWs.opened;
    hostWs.send({ type: 'join', tableId: t.body.id });
    const code = (await hostWs.until(() => hostWs.view)).inviteCode;

    const g = await s.guest('Max');
    const ws = socket(s.host, g.cookie);
    await ws.opened;
    for (let i = 0; i < 10; i++) ws.send({ type: 'join', tableId: t.body.id, code: `X${i}` });
    await ws.until(() => ws.errors.length === 10);
    ws.send({ type: 'join', tableId: t.body.id, code });
    await ws.until(() => ws.errors.length === 11);
    expect(ws.errors.at(-1)).toBe('rate_limited');
    const lookup = await s.call('GET', `/api/tables/code/${encodeURIComponent(code)}`, g.cookie);
    expect(lookup).toMatchObject({ status: 429, body: { error: 'rate_limited' } });
    ws.ws.close();
    hostWs.ws.close();
    await s.app.close();
  });

  it('give up their seat when signing out, and after the hand they were retired in', async () => {
    const s = await start();
    await s.enableGuests();
    const [host, ben, cora] = await Promise.all(['heinz', 'ben', 'cora'].map(s.register));
    const t = await s.call('POST', '/api/tables', host!, { name: 'Stammtisch' });
    const join = async (cookie: string, code?: string) => {
      const ws = socket(s.host, cookie);
      await ws.opened;
      ws.send({ type: 'join', tableId: t.body.id, code });
      await ws.until(() => ws.view);
      return ws;
    };
    const hostWs = await join(host!);
    const code = hostWs.view!.inviteCode;

    const leaver = await s.guest('Lena');
    const leaverWs = await join(leaver.cookie, code);
    await hostWs.until(() => hostWs.view?.members.length === 2);
    await s.call('POST', '/api/auth/sign-out', leaver.cookie, {});
    await leaverWs.closed;
    await hostWs.until(() => hostWs.view?.members.length === 1);

    const sockets = [hostWs, await join(ben!), await join(cora!)];
    const g = await s.guest('Max');
    const guestWs = await join(g.cookie, code);
    await hostWs.until(() => hostWs.view?.members.length === 4);
    hostWs.send({ type: 'start' });
    const playing = await hostWs.until(() => hostWs.view?.status === 'playing' && hostWs.view);
    expect(playing.players).toContain(g.id);

    const admin = await s.login('admin', 'admin-secret');
    expect((await s.call('PUT', '/api/admin/auth', admin, { guestsEnabled: false })).status).toBe(200);
    await guestWs.closed;
    // the running hand still needs the seat
    const held = await hostWs.until(() => hostWs.view?.members.find((m) => m.userId === g.id && !m.active));
    expect(held).toBeTruthy();
    hostWs.send({ type: 'abort' });
    const after = await hostWs.until(() => hostWs.view?.members.length === 3 && hostWs.view);
    expect(after.players).not.toContain(g.id);
    for (const ws of sockets) ws.ws.close();
    await s.app.close();
  });
});
