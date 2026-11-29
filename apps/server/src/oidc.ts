import type { FastifyInstance } from 'fastify';
import * as client from 'openid-client';
import { z } from 'zod';
import { USERNAME_RE } from './auth.ts';
import type { Ctx } from './context.ts';
import { oidcActive } from './settings.ts';

const PENDING_MS = 10 * 60 * 1000;

interface Pending {
  nonce: string;
  verifier: string;
  mode: 'login' | 'link';
  userId?: number;
  expires: number;
}

class OidcError extends Error {
  constructor(public code: string) {
    super(code);
  }
}

export function discover(issuer: string, clientId: string, secret?: string) {
  const url = new URL(issuer);
  return client.discovery(
    url,
    clientId,
    undefined,
    secret ? client.ClientSecretBasic(secret) : client.None(),
    url.protocol === 'http:' ? { execute: [client.allowInsecureRequests] } : undefined,
  );
}

function sanitizeUsername(raw: string) {
  const s = [...raw.normalize('NFC')].filter((ch) => USERNAME_RE.test(ch)).join('').slice(0, 20);
  return s.length >= 2 ? s : 'spieler';
}

function claimContains(v: unknown, wanted: string) {
  if (Array.isArray(v)) return v.includes(wanted);
  return v === wanted;
}

export function registerOidcRoutes(app: FastifyInstance, ctx: Ctx) {
  const { db, env } = ctx;
  const pending = new Map<string, Pending>();
  let cache: { key: string; config: Promise<client.Configuration> } | null = null;

  const config = () => {
    const s = ctx.settings();
    if (!oidcActive(s)) throw new OidcError('disabled');
    const key = JSON.stringify([s.oidcIssuerUrl.value, s.oidcClientId.value, s.oidcClientSecret.value]);
    if (cache?.key !== key) {
      const p = discover(s.oidcIssuerUrl.value, s.oidcClientId.value, s.oidcClientSecret.value || undefined);
      const entry = { key, config: p };
      p.catch(() => {
        if (cache === entry) cache = null;
      });
      cache = entry;
    }
    return cache.config;
  };

  const start = z.object({ mode: z.enum(['login', 'link']).default('login') });

  app.get('/api/auth/oidc/start', async (req, reply) => {
    const q = start.safeParse(req.query);
    const mode = q.success ? q.data.mode : 'login';
    const fail = (code: string) => reply.redirect(`/#/${mode === 'link' ? 'account' : ''}?authError=${code}`);
    let userId: number | undefined;
    if (mode === 'link') {
      const u = ctx.currentUser(req);
      if (!u) return fail('session');
      userId = u.id;
    }
    let cfg: client.Configuration;
    try {
      cfg = await config();
    } catch (e) {
      app.log.warn(e, 'OIDC discovery failed');
      return fail(e instanceof OidcError ? e.code : 'provider');
    }
    const now = Date.now();
    for (const [k, p] of pending) if (p.expires < now) pending.delete(k);
    const state = client.randomState();
    const p: Pending = {
      nonce: client.randomNonce(),
      verifier: client.randomPKCECodeVerifier(),
      mode,
      userId,
      expires: now + PENDING_MS,
    };
    pending.set(state, p);
    const url = client.buildAuthorizationUrl(cfg, {
      redirect_uri: ctx.redirectUri(req),
      scope: env.oidcScopes,
      state,
      nonce: p.nonce,
      code_challenge: await client.calculatePKCECodeChallenge(p.verifier),
      code_challenge_method: 'S256',
    });
    return reply.redirect(url.href);
  });

  app.get('/api/auth/oidc/callback', async (req, reply) => {
    const query = req.query as Record<string, string | undefined>;
    const p = query.state ? pending.get(query.state) : undefined;
    if (query.state) pending.delete(query.state);
    const fail = (code: string) =>
      reply.redirect(`/#/${p?.mode === 'link' ? 'account' : ''}?authError=${encodeURIComponent(code)}`);
    if (!p || p.expires < Date.now()) return fail('expired');
    if (query.error) return fail('denied');

    let claims: Record<string, unknown>;
    let issuer: string;
    try {
      const cfg = await config();
      issuer = cfg.serverMetadata().issuer;
      // the token request must carry the exact redirect_uri, so rebuild the callback URL from it
      const current = new URL(ctx.redirectUri(req));
      for (const [k, v] of Object.entries(query)) if (v !== undefined) current.searchParams.set(k, v);
      const tokens = await client.authorizationCodeGrant(cfg, current, {
        pkceCodeVerifier: p.verifier,
        expectedState: query.state,
        expectedNonce: p.nonce,
        idTokenExpected: true,
      });
      claims = { ...tokens.claims() };
      // some providers (e.g. Authelia) only release groups and profile claims via userinfo
      if (cfg.serverMetadata().userinfo_endpoint) {
        try {
          Object.assign(claims, await client.fetchUserInfo(cfg, tokens.access_token, claims.sub as string));
        } catch (e) {
          app.log.warn(e, 'OIDC userinfo failed');
        }
      }
    } catch (e) {
      app.log.warn(e, 'OIDC callback failed');
      return fail(e instanceof OidcError ? e.code : 'provider');
    }

    const sub = String(claims.sub);
    const email = typeof claims.email === 'string' ? claims.email : null;
    const linked = db
      .prepare('SELECT id FROM users WHERE oidc_issuer = ? AND oidc_sub = ? AND deleted_at IS NULL')
      .get(issuer, sub) as { id: number } | undefined;
    const link = (id: number) =>
      db.prepare('UPDATE users SET oidc_issuer = ?, oidc_sub = ?, oidc_email = ? WHERE id = ?').run(issuer, sub, email, id);

    if (p.mode === 'link') {
      const owner = db.prepare('SELECT 1 FROM users WHERE id = ? AND deleted_at IS NULL').get(p.userId!);
      if (!owner) return fail('session');
      if (linked && linked.id !== p.userId) return fail('taken');
      link(p.userId!);
      return reply.redirect('/#/account?linked=1');
    }

    // Once linked, only iss+sub identify the account. The email is used a single time, to find the
    // account on the first login, and only when the provider vouches for it; later email changes on
    // either side neither break the link nor let someone else claim it.
    let id = linked?.id;
    const verifiedEmail =
      email && (claims.email_verified === true || claims.email_verified === 'true') ? email.trim().toLowerCase() : null;
    if (!id && verifiedEmail) {
      const row = db
        .prepare('SELECT id, oidc_sub FROM users WHERE email = ? AND deleted_at IS NULL')
        .get(verifiedEmail) as { id: number; oidc_sub: string | null } | undefined;
      if (row?.oidc_sub) return fail('conflict');
      if (row) {
        link(row.id);
        id = row.id;
      }
    }
    if (!id) {
      if (!ctx.settings().oidcAutoCreate.value) return fail('no_account');
      if (!verifiedEmail) return fail('no_email');
      const claimedName = claims[env.oidcUsernameClaim];
      const base = sanitizeUsername(typeof claimedName === 'string' ? claimedName : verifiedEmail.split('@')[0]!);
      const taken = db.prepare('SELECT 1 FROM users WHERE username = ?');
      let name = base;
      for (let n = 2; taken.get(name); n++) name = `${base}_${n}`;
      const displayName = [claims.name, claims.given_name, name].find((v) => typeof v === 'string' && v.trim()) as string;
      const res = db
        .prepare(
          `INSERT INTO users (username, display_name, email, oidc_issuer, oidc_sub, oidc_email, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?)`,
        )
        .run(name, displayName.trim().slice(0, 40), verifiedEmail, issuer, sub, email, Date.now());
      id = Number(res.lastInsertRowid);
    }

    if (env.oidcAdminClaim && env.oidcAdminValue) {
      const row = db.prepare('SELECT username FROM users WHERE id = ?').get(id) as { username: string };
      const isEnvAdmin = !!env.adminUsername && row.username.toLowerCase() === env.adminUsername.toLowerCase();
      const isAdmin = isEnvAdmin || claimContains(claims[env.oidcAdminClaim], env.oidcAdminValue);
      db.prepare('UPDATE users SET is_admin = ? WHERE id = ?').run(isAdmin ? 1 : 0, id);
    }
    if (email) db.prepare('UPDATE users SET oidc_email = ? WHERE id = ?').run(email, id);
    // an invitation answered through the provider: the admin-known one-time password must not stay valid
    db.prepare(
      'UPDATE users SET password_hash = NULL, password_changed_at = NULL, must_change_password = 0 WHERE id = ? AND must_change_password = 1',
    ).run(id);
    ctx.setSession(reply, id);
    return reply.redirect('/#/');
  });

  const testBody = z.object({
    issuerUrl: z.string().trim().optional(),
    clientId: z.string().trim().optional(),
    clientSecret: z.string().optional(),
  });

  app.post('/api/admin/auth/test', async (req, reply) => {
    if (!ctx.requireAdmin(req, reply)) return reply;
    const b = testBody.safeParse(req.body ?? {});
    if (!b.success) return reply.code(400).send({ error: 'Ungültige Eingabe' });
    const s = ctx.settings();
    const issuer = b.data.issuerUrl || s.oidcIssuerUrl.value;
    const clientId = b.data.clientId || s.oidcClientId.value;
    if (!issuer || !clientId) return { ok: false, error: 'Issuer-URL und Client-ID fehlen' };
    try {
      const cfg = await discover(issuer, clientId, b.data.clientSecret || s.oidcClientSecret.value || undefined);
      const testedAt = Date.now();
      db.prepare(
        'INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value',
      ).run('oidcTestedAt', JSON.stringify(testedAt));
      return { ok: true, issuer: cfg.serverMetadata().issuer, testedAt };
    } catch (e) {
      return { ok: false, error: e instanceof Error ? e.message : String(e) };
    }
  });
}
