import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Events, OAuth2Server } from 'oauth2-mock-server';
import { DELETED_MARK } from '@skat/engine';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildApp } from './app.ts';
import { type AuthEnv, DEFAULT_AUTH_ENV } from './config.ts';
import { cookiesOf, sessionCookie } from './testing.ts';

type App = Awaited<ReturnType<typeof buildApp>>;

async function start(auth: Partial<AuthEnv> = {}, dbPath = ':memory:') {
  const app = await buildApp({ dbPath, auth: { ...DEFAULT_AUTH_ENV, ...auth } });
  await app.listen({ port: 0, host: '127.0.0.1' });
  const base = `http://127.0.0.1:${(app.server.address() as { port: number }).port}`;
  const call = async (method: string, path: string, cookie = '', body?: unknown) => {
    const res = await fetch(base + path, {
      method,
      redirect: 'manual',
      headers: { cookie, origin: base, ...(body !== undefined ? { 'content-type': 'application/json' } : {}) },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
    const text = await res.text();
    return {
      status: res.status,
      body: text ? JSON.parse(text) : null,
      /** the session cookie this response sets, or '' */
      cookie: sessionCookie(res),
      cookies: cookiesOf(res),
      location: res.headers.get('location') ?? '',
    };
  };
  const login = (username: string, password: string) =>
    call('POST', '/api/auth/sign-in/username', '', { username, password });
  const register = (body: object) => call('POST', '/api/auth/sign-up/email', '', body);
  return { app, base, call, login, register };
}

describe('registration and password login toggles', () => {
  it('blocks register and login when switched off by env and reports it in /api/config/auth', async () => {
    const s = await start({ registrationEnabled: false, passwordLoginEnabled: false });
    const reg = await s.register({ username: 'heinz', email: 'h@club.test', password: 'secret123' });
    expect(reg).toMatchObject({ status: 403, body: { error: 'registration_closed' } });
    const login = await s.login('heinz', 'secret123');
    expect(login).toMatchObject({ status: 403, body: { error: 'password_login_disabled' } });
    expect((await s.call('GET', '/api/config/auth')).body).toEqual({
      registrationEnabled: false,
      passwordLoginEnabled: false,
      oidc: { enabled: false, providerName: 'SSO' },
    });
    await s.app.close();
  });

  it('requires a unique email and 8 character passwords for new accounts', async () => {
    const s = await start();
    const reg = s.register;
    expect((await reg({ username: 'heinz', email: 'h@club.test', password: 'short' })).status).toBe(400);
    expect((await reg({ username: 'heinz', password: 'secret123' })).status).toBe(400);
    // fields the server sets itself can't be smuggled in
    expect((await reg({ username: 'heinz', email: 'h@club.test', password: 'secret123', isAdmin: true })).status).toBe(
      400,
    );
    const ok = await reg({ username: 'heinz', email: 'Heinz@Club.test', password: 'secret123' });
    expect(ok.status).toBe(200);
    expect(JSON.stringify(ok.body)).not.toContain(ok.cookie.split('=')[1]!.split('.')[0]);
    expect((await s.call('GET', '/api/me', ok.cookie)).body).toMatchObject({
      email: 'heinz@club.test',
      isAdmin: false,
    });
    expect((await reg({ username: 'heinz2', email: 'heinz@club.test', password: 'secret123' })).status).toBe(409);
    expect((await reg({ username: 'HEINZ', email: 'other@club.test', password: 'secret123' })).body.error).toBe(
      'username_taken',
    );
    await s.app.close();
  });
});

describe('account language', () => {
  it('stores the language from registration and lets the account change it', async () => {
    const s = await start();
    const reg = await s.register({
      username: 'mia',
      email: 'mia@club.test',
      password: 'secret123',
      locale: 'en',
    });
    expect(reg.status).toBe(200);
    expect((await s.call('GET', '/api/me', reg.cookie)).body.locale).toBe('en');
    expect((await s.call('PATCH', '/api/account', reg.cookie, { locale: 'de' })).body.locale).toBe('de');
    const bad = await s.call('PATCH', '/api/account', reg.cookie, { locale: 'fr' });
    expect(bad.status).toBe(400);
    expect(bad.body.error).toBe('invalid_profile');

    const noLocale = await s.register({
      username: 'jörg',
      email: 'joerg@club.test',
      password: 'secret123',
    });
    expect((await s.call('GET', '/api/me', noLocale.cookie)).body.locale).toBeNull();
    await s.app.close();
  });
});

describe('env admin', () => {
  let dir: string;
  beforeAll(() => {
    dir = mkdtempSync(join(tmpdir(), 'skat-auth-'));
  });
  afterAll(() => rmSync(dir, { recursive: true, force: true }));

  it('is created at boot and its password and role are synced on restart', async () => {
    const dbPath = join(dir, 'admin.db');
    let s = await start({ adminUsername: 'chef', adminPassword: 'first-pass' }, dbPath);
    const first = await s.login('chef', 'first-pass');
    expect(first.status).toBe(200);
    expect((await s.call('GET', '/api/me', first.cookie)).body).toMatchObject({ isAdmin: true, isEnvAdmin: true });
    await s.app.close();

    s = await start({ adminUsername: 'chef', adminPassword: 'second-pass' }, dbPath);
    expect((await s.login('chef', 'first-pass')).status).toBe(401);
    expect((await s.login('chef', 'second-pass')).status).toBe(200);
    await s.app.close();
  });
});

describe('admin user management', () => {
  let s: Awaited<ReturnType<typeof start>>;
  let admin: string;
  beforeAll(async () => {
    s = await start({ adminUsername: 'chef', adminPassword: 'admin-pass', registrationEnabled: false });
    admin = (await s.login('chef', 'admin-pass')).cookie;
  });
  afterAll(() => s.app.close());

  it('creates an invited user whose one-time password forces a password change', async () => {
    const created = await s.call('POST', '/api/admin/users', admin, {
      displayName: 'Uschi',
      username: 'uschi_k',
      email: 'uschi_k@club.test',
    });
    expect(created.status).toBe(200);
    expect(created.body.user).toMatchObject({ username: 'uschi_k', mustChangePassword: true, isAdmin: false });
    expect(
      (await s.call('POST', '/api/admin/users', admin, { displayName: 'X', username: 'USCHI_K', email: 'x@club.test' }))
        .status,
    ).toBe(409);

    const uschi = (await s.login('uschi_k', created.body.oneTimePassword)).cookie;
    expect((await s.call('GET', '/api/me', uschi)).body.mustChangePassword).toBe(true);
    expect((await s.call('GET', '/api/tables', uschi)).status).toBe(403);
    expect((await s.call('POST', '/api/account/password', uschi, { next: 'meins-123' })).status).toBe(200);
    expect((await s.call('GET', '/api/tables', uschi)).status).toBe(200);
    expect(
      (await s.call('POST', '/api/account/password', uschi, { current: 'wrong', next: 'x-12345678' })).status,
    ).toBe(403);

    const list = (await s.call('GET', '/api/admin/users', admin)).body as { username: string; lastLoginAt: number }[];
    expect(list.find((u) => u.username === 'uschi_k')!.lastLoginAt).toBeGreaterThan(0);
  });

  it('rejects non-admins', async () => {
    const created = await s.call('POST', '/api/admin/users', admin, {
      displayName: 'Bernd',
      username: 'bernd',
      email: 'bernd@club.test',
    });
    const bernd = (await s.login('bernd', created.body.oneTimePassword)).cookie;
    await s.call('POST', '/api/account/password', bernd, { next: 'bernd-123' });
    expect((await s.call('GET', '/api/admin/users', bernd)).status).toBe(403);
    expect((await s.call('GET', '/api/admin/auth', bernd)).status).toBe(403);
  });

  it('protects self, the env admin and the last admin', async () => {
    const users = (await s.call('GET', '/api/admin/users', admin)).body as { id: number; username: string }[];
    const chef = users.find((u) => u.username === 'chef')!;
    expect((await s.call('PATCH', `/api/admin/users/${chef.id}`, admin, { isAdmin: false })).status).toBe(409);
    expect((await s.call('DELETE', `/api/admin/users/${chef.id}`, admin, { confirm: 'chef' })).status).toBe(409);
    expect((await s.call('POST', `/api/admin/users/${chef.id}/reset-password`, admin)).status).toBe(409);
  });

  it('promotes, resets and soft-deletes users while keeping their history name', async () => {
    const created = await s.call('POST', '/api/admin/users', admin, {
      displayName: 'Heinz',
      username: 'heinz_w',
      email: 'heinz_w@club.test',
    });
    const id = created.body.user.id as number;
    let heinz = (await s.login('heinz_w', created.body.oneTimePassword)).cookie;
    await s.call('POST', '/api/account/password', heinz, { next: 'heinz-123' });
    const table = await s.call('POST', '/api/tables', heinz, { name: 'Heinz’ Tisch' });
    expect(table.status).toBe(200);
    // names can't pose as deleted accounts
    expect((await s.call('POST', '/api/tables', heinz, { name: `Tisch${DELETED_MARK}` })).status).toBe(400);
    expect((await s.call('PATCH', '/api/account', heinz, { displayName: `Heinz${DELETED_MARK}` })).status).toBe(400);

    const patch = (body: object) => s.call('PATCH', `/api/admin/users/${id}`, admin, body);
    expect((await patch({ email: 'uschi_k@club.test' })).status).toBe(409);
    expect((await patch({ email: 'heinz.w@web.test' })).body.email).toBe('heinz.w@web.test');
    expect((await s.call('PATCH', `/api/admin/users/${id}`, admin, { isAdmin: true })).body.isAdmin).toBe(true);
    expect((await s.call('PATCH', `/api/admin/users/${id}`, admin, { isAdmin: false })).body.isAdmin).toBe(false);

    const reset = await s.call('POST', `/api/admin/users/${id}/reset-password`, admin);
    expect((await s.call('GET', '/api/me', heinz)).status).toBe(401);
    heinz = (await s.login('heinz_w', reset.body.oneTimePassword)).cookie;
    expect((await s.call('GET', '/api/me', heinz)).body.mustChangePassword).toBe(true);

    expect((await s.call('DELETE', `/api/admin/users/${id}`, admin, { confirm: 'falsch' })).status).toBe(400);
    expect((await s.call('DELETE', `/api/admin/users/${id}`, admin, { confirm: 'heinz_w' })).status).toBe(200);
    expect((await s.call('GET', '/api/me', heinz)).status).toBe(401);
    expect((await s.login('heinz_w', reset.body.oneTimePassword)).status).toBe(401);
    const tables = (await s.call('GET', '/api/tables', admin)).body as { hostName: string }[];
    expect(tables.map((t) => t.hostName)).toContain(`Heinz${DELETED_MARK}`);
    const users = (await s.call('GET', '/api/admin/users', admin)).body as { id: number }[];
    expect(users.some((u) => u.id === id)).toBe(false);
    // the username is free again
    expect(
      (
        await s.call('POST', '/api/admin/users', admin, {
          displayName: 'H2',
          username: 'heinz_w',
          email: 'heinz_w@club.test',
        })
      ).status,
    ).toBe(200);
  });

  it('stores UI settings but refuses env-controlled ones', async () => {
    expect((await s.call('PUT', '/api/admin/auth', admin, { registrationEnabled: true })).status).toBe(409);
    const r = await s.call('PUT', '/api/admin/auth', admin, {
      oidcProviderName: 'Authelia',
      oidcClientSecret: 'geheim',
    });
    expect(r.status).toBe(200);
    expect(r.body.oidcProviderName).toEqual({ value: 'Authelia', source: 'db' });
    expect(r.body.registrationEnabled).toEqual({ value: false, source: 'env' });
    expect(r.body.oidcClientSecret).toEqual({ value: '••••••••', source: 'db' });
    expect(JSON.stringify(r.body)).not.toContain('geheim');
    // password login can't be switched off before OIDC works
    expect((await s.call('PUT', '/api/admin/auth', admin, { passwordLoginEnabled: false })).status).toBe(409);
  });
});

describe('OIDC', () => {
  const idp = new OAuth2Server();
  let claims: Record<string, unknown> = {};
  let s: Awaited<ReturnType<typeof start>>;
  let admin: string;

  beforeAll(async () => {
    await idp.issuer.keys.generate('RS256');
    await idp.start(0, '127.0.0.1');
    idp.service.on(Events.BeforeTokenSigning, (token) => Object.assign(token.payload, claims));
    idp.service.on(Events.BeforeUserinfo, (res) => {
      res.body = { sub: claims.sub, groups: claims.groups };
    });
    s = await start({
      adminUsername: 'chef',
      adminPassword: 'admin-pass',
      oidcIssuerUrl: idp.issuer.url!,
      oidcClientId: 'skatclub',
      oidcClientSecret: 'secret',
      oidcProviderName: 'Keycloak',
      oidcAdminClaim: 'groups',
      oidcAdminValue: 'skatclub_admin',
    });
    admin = (await s.login('chef', 'admin-pass')).cookie;
  });
  afterAll(async () => {
    await s.app.close();
    await idp.stop();
  });

  /** runs the browser redirect dance and returns the app's final redirect */
  async function oidcFlow(
    user: Record<string, unknown>,
    cookie = '',
    mode: 'login' | 'link' = 'login',
    app: Awaited<ReturnType<typeof start>> = s,
  ) {
    claims = user;
    const startRes = await app.call(
      'POST',
      mode === 'link' ? '/api/auth/link-social' : '/api/auth/sign-in/social',
      cookie,
      mode === 'link'
        ? { provider: 'oidc', callbackURL: '/#/account?linked=1', errorCallbackURL: '/#/account' }
        : { provider: 'oidc', callbackURL: '/#/', errorCallbackURL: '/#/' },
    );
    expect(startRes.status).toBe(200);
    const authorizeUrl = new URL(startRes.body.url as string);
    const authorize = await fetch(authorizeUrl, { redirect: 'manual' });
    const callback = new URL(authorize.headers.get('location')!);
    const jar = [cookie, ...startRes.cookies].filter(Boolean).join('; ');
    return {
      ...(await app.call('GET', callback.pathname + callback.search, jar)),
      clientId: authorizeUrl.searchParams.get('client_id'),
    };
  }

  it('exposes the provider in the public config', async () => {
    expect((await s.call('GET', '/api/config/auth')).body.oidc).toEqual({ enabled: true, providerName: 'Keycloak' });
  });

  it('rejects unknown users while auto-create is off, creates them once it is on', async () => {
    const anna = {
      sub: 'anna-1',
      preferred_username: 'anna_s',
      name: 'Anna',
      email: 'anna@club.test',
      email_verified: true,
    };
    const denied = await oidcFlow(anna);
    expect(denied.location).toBe('/#/?authError=no_account');
    expect(denied.cookie).toBe('');

    // env leaves auto-create unset, so the admin may switch it on in the UI
    expect((await s.call('PUT', '/api/admin/auth', admin, { oidcAutoCreate: true })).status).toBe(200);
    expect((await oidcFlow({ sub: 'nomail-1', preferred_username: 'nomail' })).location).toBe('/#/?authError=no_email');
    expect((await oidcFlow({ sub: 'unv-1', email: 'unverified@club.test', email_verified: false })).location).toBe(
      '/#/?authError=no_email',
    );
    const ok = await oidcFlow(anna);
    expect(ok.location).toBe('/#/');
    const me = (await s.call('GET', '/api/me', ok.cookie)).body;
    expect(me).toMatchObject({ username: 'anna_s', displayName: 'Anna', email: 'anna@club.test', hasPassword: false });
    expect(me.oidc).toEqual({ linked: true, email: 'anna@club.test' });
    // an account without a password can't drop its only login method
    expect((await s.call('DELETE', '/api/account/oidc', ok.cookie)).status).toBe(409);
    // a second provider user with the same preferred name gets a free variant
    const anna2 = await oidcFlow({ ...anna, sub: 'anna-2', email: 'anna2@club.test', name: undefined });
    expect((await s.call('GET', '/api/me', anna2.cookie)).body).toMatchObject({ username: 'anna_s_2' });
    await s.call('PUT', '/api/admin/auth', admin, { oidcAutoCreate: false });
  });

  it('syncs the admin role from the groups claim on every login', async () => {
    let r = await oidcFlow({ sub: 'anna-1', groups: ['skatclub_admin'] });
    expect((await s.call('GET', '/api/me', r.cookie)).body.isAdmin).toBe(true);
    r = await oidcFlow({ sub: 'anna-1', groups: ['other'] });
    expect((await s.call('GET', '/api/me', r.cookie)).body.isAdmin).toBe(false);
  });

  it('never links by email: existing accounts link explicitly, then sign in by subject only', async () => {
    const created = await s.call('POST', '/api/admin/users', admin, {
      displayName: 'Mia',
      username: 'mia_b',
      email: 'Mia.B@Club.test',
    });
    const miaId = created.body.user.id as number;
    // neither a matching username nor a verified matching email links anything
    expect((await oidcFlow({ sub: 'mia-1', preferred_username: 'mia_b' })).location).toBe('/#/?authError=no_email');
    const byEmail = await oidcFlow({ sub: 'mia-1', email: 'mia.b@club.test', email_verified: true });
    expect(byEmail.location).toBe('/#/?authError=conflict');
    expect(byEmail.cookie).toBe('');

    // Mia signs in with her invitation and links the provider herself
    const mia = (await s.login('mia_b', created.body.oneTimePassword)).cookie;
    const linked = await oidcFlow({ sub: 'mia-1', email: 'mia@provider.test' }, mia, 'link');
    expect(linked.location).toBe('/#/account?linked=1');

    // her first provider login answers the invitation: the unused one-time password is dropped
    const first = await oidcFlow({ sub: 'mia-1', email: 'mia@provider.test', email_verified: true });
    expect(first.location).toBe('/#/');
    expect((await s.call('GET', '/api/me', first.cookie)).body).toMatchObject({
      id: miaId,
      mustChangePassword: false,
      hasPassword: false,
    });
    expect((await s.login('mia_b', created.body.oneTimePassword)).status).toBe(401);

    // the provider-side address changes: still the same account through the subject
    const later = await oidcFlow({ sub: 'mia-1', email: 'mia@new.test', email_verified: true });
    const me = (await s.call('GET', '/api/me', later.cookie)).body;
    expect(me).toMatchObject({ id: miaId, email: 'mia.b@club.test', oidc: { linked: true, email: 'mia@new.test' } });

    // changing the app-side email doesn't break the link either
    expect((await s.call('PATCH', '/api/account', later.cookie, { email: 'mia@club.test' })).status).toBe(200);
    expect((await s.call('GET', '/api/me', (await oidcFlow({ sub: 'mia-1' })).cookie)).body.id).toBe(miaId);
  });

  it('lets users link and unlink themselves', async () => {
    const chefLink = await oidcFlow({ sub: 'chef-1', email: 'other@club.test' }, admin, 'link');
    expect(chefLink.location).toBe('/#/account?linked=1');
    expect((await s.call('GET', '/api/me', admin)).body.oidc.linked).toBe(true);
    // the env admin stays admin even without the group
    const chefLogin = await oidcFlow({ sub: 'chef-1' });
    expect((await s.call('GET', '/api/me', chefLogin.cookie)).body).toMatchObject({ username: 'chef', isAdmin: true });

    const taken = await oidcFlow({ sub: 'mia-1' }, admin, 'link');
    expect(taken.location).toBe('/#/account?authError=taken');
    expect((await s.call('DELETE', '/api/account/oidc', admin)).status).toBe(200);
    expect((await s.call('GET', '/api/me', admin)).body.oidc).toEqual({ linked: false, email: null });
    // linking needs a session
    expect((await s.call('POST', '/api/auth/link-social', '', { provider: 'oidc', callbackURL: '/' })).status).toBe(
      401,
    );
  });

  it('applies provider settings changed in the admin UI without a restart', async () => {
    const ui = await start({ adminUsername: 'chef', adminPassword: 'admin-pass' });
    const chef = (await ui.login('chef', 'admin-pass')).cookie;
    const put = (body: object) => ui.call('PUT', '/api/admin/auth', chef, body);
    expect((await ui.call('GET', '/api/config/auth')).body.oidc.enabled).toBe(false);
    expect(
      (await put({ oidcEnabled: true, oidcIssuerUrl: idp.issuer.url!, oidcClientId: 'first', oidcAutoCreate: true }))
        .status,
    ).toBe(200);
    const user = { sub: 'ui-1', email: 'ui@club.test', email_verified: true };
    let r = await oidcFlow(user, '', 'login', ui);
    expect(r).toMatchObject({ clientId: 'first', location: '/#/' });
    expect((await put({ oidcClientId: 'second' })).status).toBe(200);
    r = await oidcFlow(user, '', 'login', ui);
    expect(r).toMatchObject({ clientId: 'second', location: '/#/' });
    await ui.app.close();
  });

  it('keeps Better Auth endpoints the app does not use unreachable', async () => {
    for (const path of [
      '/api/auth/update-user',
      '/api/auth/get-session',
      '/api/auth/sign-in/email',
      '/api/auth/unlink-account',
    ])
      expect((await s.call('POST', path, admin, {})).status).toBe(404);
  });

  it('tests the provider connection', async () => {
    expect((await s.call('POST', '/api/admin/auth/test', admin, {})).body).toMatchObject({ ok: true });
    const bad = await s.call('POST', '/api/admin/auth/test', admin, { issuerUrl: 'http://127.0.0.1:1/nope' });
    expect(bad.body.ok).toBe(false);
  });
});

describe('sessions', () => {
  it('only accept the signed cookie, not the raw token stored in the database', async () => {
    const s = await start();
    const reg = await s.register({ username: 'heinz', email: 'h@club.test', password: 'secret123' });
    expect((await s.call('GET', '/api/me', reg.cookie)).status).toBe(200);
    const [name, value] = reg.cookie.split('=') as [string, string];
    const token = decodeURIComponent(value).split('.')[0]!;
    expect((await s.call('GET', '/api/me', `${name}=${token}`)).status).toBe(401);
    expect((await s.call('GET', '/api/me', `${name}=${token}.forged`)).status).toBe(401);
    await s.app.close();
  });
});

export type { App };
