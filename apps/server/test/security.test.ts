import { WS_CLOSE } from '@skat/api';
import { afterEach, describe, expect, it } from 'vitest';
import WebSocket from 'ws';
import { buildApp } from '../src/app.ts';
import { openDb } from '../src/db/db.ts';
import { SECURITY_HEADERS } from '../src/http/securityHeaders.ts';
import { listenLocal, sessionCookie } from './support.ts';

type App = Awaited<ReturnType<typeof buildApp>>;
let app: App | undefined;
let base: string;

async function start() {
  const a = await buildApp({ dbPath: ':memory:' });
  app = a;
  base = await listenLocal(a);
}
afterEach(() => app?.close());

async function post(path: string, body: unknown, cookie = '') {
  const res = await fetch(`http://${base}${path}`, {
    method: 'POST',
    headers: { cookie, origin: `http://${base}`, 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
  return { status: res.status, body: await res.json(), cookie: sessionCookie(res) };
}

const register = (username: string) =>
  post('/api/auth/sign-up/email', { username, email: `${username}@test.local`, password: 'secret123' });
const login = (username: string, password: string, cookie = '') =>
  post('/api/auth/sign-in/username', { username, password }, cookie);

function socket(cookie: string, origin?: string) {
  const ws = new WebSocket(`ws://${base}/ws`, { headers: { cookie, ...(origin ? { origin } : {}) } });
  const closed = new Promise<number>((r) => ws.on('close', (code) => r(code)));
  return { ws, closed, opened: new Promise((r) => ws.on('open', r)) };
}

describe('hardening', () => {
  it('creates the schema on a fresh database', () => {
    const db = openDb(':memory:');
    expect(db.prepare('PRAGMA user_version').get()).toEqual({ user_version: 1 });
    db.close();
  });

  it('answers the health check', async () => {
    await start();
    const res = await fetch(`http://${base}/api/health`);
    expect(await res.json()).toEqual({ ok: true });
  });

  it('sends the security headers, also on errors', async () => {
    await start();
    for (const path of ['/api/health', '/api/nope']) {
      const res = await fetch(`http://${base}${path}`);
      for (const [name, value] of Object.entries(SECURITY_HEADERS)) expect(res.headers.get(name)).toBe(value);
    }
  });

  it('rate-limits failed logins per account name', async () => {
    await start();
    await register('heinz');
    for (let i = 0; i < 10; i++) {
      const r = await login('heinz', 'wrong-password');
      expect(r.status).toBe(401);
      expect(r.body.error).toBe('wrong_credentials');
    }
    const blocked = await login('heinz', 'secret123');
    expect(blocked.status).toBe(429);
    expect(blocked.body.error).toBe('rate_limited');
    expect((await login('erna', 'wrong-password')).status).toBe(401);
  });

  it('answers concurrent registrations of one name with 409 instead of a server error', async () => {
    await start();
    const results = await Promise.all(
      [1, 2, 3].map((i) =>
        post('/api/auth/sign-up/email', { username: 'heinz', email: `h${i}@test.local`, password: 'secret123' }),
      ),
    );
    expect(results.map((r) => r.status).sort()).toEqual([200, 409, 409]);
  });

  it('closes the sockets of other sessions after a password change and of a session after logout', async () => {
    await start();
    const a = await register('heinz');
    const b = await login('heinz', 'secret123');
    const kept = socket(a.cookie);
    const other = socket(b.cookie);
    await Promise.all([kept.opened, other.opened]);

    expect((await post('/api/account/password', { current: 'secret123', next: 'secret456' }, a.cookie)).status).toBe(
      200,
    );
    expect(await other.closed).toBe(WS_CLOSE.unauthorized);
    expect(kept.ws.readyState).toBe(WebSocket.OPEN);

    await post('/api/auth/sign-out', {}, a.cookie);
    expect(await kept.closed).toBe(WS_CLOSE.unauthorized);
  });

  it('rejects sockets opened from a foreign origin', async () => {
    await start();
    const a = await register('heinz');
    expect(await socket(a.cookie, 'https://evil.example').closed).toBe(WS_CLOSE.forbiddenOrigin);
    const same = socket(a.cookie, `http://${base}`);
    await same.opened;
    same.ws.close();
  });
});
