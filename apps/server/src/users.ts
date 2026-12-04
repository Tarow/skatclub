import {
  type Account,
  account as accountSchema,
  accountPatch,
  accountWithPassword,
  adminAuth,
  authPatch,
  createUser,
  deleteUser,
  idParams,
  ok,
  oidcTest,
  oidcTestResult,
  passwordChange,
  userPatch,
} from '@skat/api';
import { type LocaleId, errorBody } from '@skat/engine';
import { z } from 'zod';
import {
  OIDC_PROVIDER,
  discover,
  emailTaken,
  generateOneTimePassword,
  insertUser,
  passwordHash,
  setPassword,
  usernameTaken,
  verifyPassword,
} from './auth.ts';
import { isEnvAdmin } from './config.ts';
import type { Ctx } from './context.ts';
import { uniqueViolation } from './db.ts';
import { type SettingsPatch, SettingsError, oidcActive, storeSetting, updateAuthSettings } from './settings.ts';
import { type App, responds } from './zod.ts';

interface UserRow {
  id: number;
  username: string;
  display_name: string;
  email: string;
  has_password: number;
  password_changed_at: number | null;
  must_change_password: number;
  is_admin: number;
  oidc_linked: number;
  oidc_email: string | null;
  last_login_at: number | null;
  hands_played: number;
  locale: LocaleId | null;
  created_at: string;
}

const USER_SQL = `SELECT u.*,
    EXISTS (SELECT 1 FROM account a WHERE a.user_id = u.id AND a.provider_id = 'credential') AS has_password,
    EXISTS (SELECT 1 FROM account a WHERE a.user_id = u.id AND a.provider_id = '${OIDC_PROVIDER}') AS oidc_linked,
    (SELECT COUNT(*) FROM hand_players hp WHERE hp.user_id = u.id AND hp.seat IS NOT NULL) AS hands_played
  FROM users u WHERE u.deleted_at IS NULL`;

export function registerUserRoutes(app: App, ctx: Ctx) {
  const { db, env } = ctx;
  const row = (id: number) => db.prepare(`${USER_SQL} AND u.id = ?`).get(id) as UserRow | undefined;
  const envAdmin = (r: UserRow) => isEnvAdmin(env, r.username);
  const USERNAME_TAKEN = errorBody('username_taken');
  const EMAIL_TAKEN = errorBody('email_taken');
  const adminCount = () =>
    (db.prepare('SELECT COUNT(*) AS n FROM users WHERE is_admin = 1 AND deleted_at IS NULL').get() as { n: number }).n;

  const account = (r: UserRow): Account => ({
    id: r.id,
    username: r.username,
    displayName: r.display_name,
    email: r.email,
    isAdmin: !!r.is_admin,
    isEnvAdmin: envAdmin(r),
    mustChangePassword: !!r.must_change_password,
    hasPassword: !!r.has_password,
    passwordChangedAt: r.password_changed_at,
    oidc: { linked: !!r.oidc_linked, email: r.oidc_linked ? r.oidc_email : null },
    lastLoginAt: r.last_login_at,
    handsPlayed: r.hands_played,
    locale: r.locale,
    createdAt: Date.parse(r.created_at),
  });

  app.get('/api/me', { schema: { response: responds(accountSchema) } }, async (req, reply) => {
    const u = await ctx.requireUser(req, reply, { allowPendingPassword: true });
    if (!u) return reply;
    return account(row(u.id)!);
  });

  const accountRoute = {
    config: { invalid: { code: 'invalid_profile' } },
    schema: { body: accountPatch, response: responds(accountSchema) },
  } as const;
  app.patch('/api/account', accountRoute, async (req, reply) => {
    const u = await ctx.requireUser(req, reply);
    if (!u) return reply;
    if (req.body.email !== undefined) {
      if (emailTaken(db, req.body.email, u.id)) return reply.code(409).send(EMAIL_TAKEN);
      db.prepare('UPDATE users SET email = ? WHERE id = ?').run(req.body.email, u.id);
    }
    if (req.body.displayName !== undefined) {
      db.prepare('UPDATE users SET display_name = ? WHERE id = ?').run(req.body.displayName, u.id);
      ctx.userChanged(u.id);
    }
    if (req.body.locale !== undefined)
      db.prepare('UPDATE users SET locale = ? WHERE id = ?').run(req.body.locale, u.id);
    return account(row(u.id)!);
  });

  const passwordRoute = {
    config: { invalid: { code: 'password_too_short' } },
    schema: { body: passwordChange, response: responds(accountSchema) },
  } as const;
  app.post('/api/account/password', passwordRoute, async (req, reply) => {
    const u = await ctx.requireUser(req, reply, { allowPendingPassword: true });
    if (!u) return reply;
    const r = row(u.id)!;
    const hash = passwordHash(db, u.id);
    if (hash && !r.must_change_password && !(await verifyPassword({ hash, password: req.body.current ?? '' })))
      return reply.code(403).send(errorBody('wrong_password'));
    await setPassword(db, u.id, req.body.next);
    ctx.kickUser(u.id, u.sessionToken);
    return account(row(u.id)!);
  });

  app.delete('/api/account/oidc', { schema: { response: responds(accountSchema) } }, async (req, reply) => {
    const u = await ctx.requireUser(req, reply);
    if (!u) return reply;
    const r = row(u.id)!;
    if (!r.has_password || !ctx.settings().passwordLoginEnabled.value)
      return reply.code(409).send(errorBody('need_login_method'));
    db.prepare('DELETE FROM account WHERE user_id = ? AND provider_id = ?').run(u.id, OIDC_PROVIDER);
    db.prepare('UPDATE users SET oidc_email = NULL WHERE id = ?').run(u.id);
    return account(row(u.id)!);
  });

  // --- admin ---

  app.get('/api/admin/users', { schema: { response: responds(z.array(accountSchema)) } }, async (req, reply) => {
    if (!(await ctx.requireAdmin(req, reply))) return reply;
    const rows = db.prepare(`${USER_SQL} ORDER BY u.display_name COLLATE NOCASE`).all() as unknown as UserRow[];
    return rows.map(account);
  });

  const createRoute = {
    config: { invalid: { code: 'invalid_new_account' } },
    schema: { body: createUser, response: responds(accountWithPassword) },
  } as const;
  app.post('/api/admin/users', createRoute, async (req, reply) => {
    if (!(await ctx.requireAdmin(req, reply))) return reply;
    if (usernameTaken(db, req.body.username)) return reply.code(409).send(USERNAME_TAKEN);
    if (emailTaken(db, req.body.email)) return reply.code(409).send(EMAIL_TAKEN);
    const oneTimePassword = generateOneTimePassword();
    let id: number;
    try {
      id = insertUser(db, {
        username: req.body.username,
        displayName: req.body.displayName,
        email: req.body.email,
        isAdmin: req.body.isAdmin,
      });
    } catch (e) {
      const col = uniqueViolation(e);
      if (col === null) throw e;
      return reply.code(409).send(col === 'users.email' ? EMAIL_TAKEN : USERNAME_TAKEN);
    }
    await setPassword(db, id, oneTimePassword, true);
    return { user: account(row(id)!), oneTimePassword };
  });

  const patchRoute = { schema: { params: idParams, body: userPatch, response: responds(accountSchema) } };
  app.patch('/api/admin/users/:id', patchRoute, async (req, reply) => {
    const me = await ctx.requireAdmin(req, reply);
    if (!me) return reply;
    const r = row(req.params.id);
    if (!r) return reply.code(404).send(errorBody('account_not_found'));
    if (req.body.isAdmin === false && r.is_admin) {
      if (r.id === me.id) return reply.code(409).send(errorBody('cannot_demote_self'));
      if (envAdmin(r)) return reply.code(409).send(errorBody('env_admin'));
      if (adminCount() <= 1) return reply.code(409).send(errorBody('last_admin'));
    }
    if (req.body.email !== undefined && emailTaken(db, req.body.email, r.id)) return reply.code(409).send(EMAIL_TAKEN);
    if (req.body.email !== undefined) db.prepare('UPDATE users SET email = ? WHERE id = ?').run(req.body.email, r.id);
    if (req.body.displayName !== undefined) {
      db.prepare('UPDATE users SET display_name = ? WHERE id = ?').run(req.body.displayName, r.id);
      ctx.userChanged(r.id);
    }
    if (req.body.isAdmin !== undefined)
      db.prepare('UPDATE users SET is_admin = ? WHERE id = ?').run(req.body.isAdmin ? 1 : 0, r.id);
    return account(row(r.id)!);
  });

  const resetRoute = { schema: { params: idParams, response: responds(accountWithPassword) } };
  app.post('/api/admin/users/:id/reset-password', resetRoute, async (req, reply) => {
    if (!(await ctx.requireAdmin(req, reply))) return reply;
    const r = row(req.params.id);
    if (!r) return reply.code(404).send(errorBody('account_not_found'));
    if (envAdmin(r)) return reply.code(409).send(errorBody('env_password'));
    const oneTimePassword = generateOneTimePassword();
    await setPassword(db, r.id, oneTimePassword, true);
    ctx.kickUser(r.id);
    return { user: account(row(r.id)!), oneTimePassword };
  });

  app.delete('/api/admin/users/:id', { schema: { params: idParams, response: responds(ok) } }, async (req, reply) => {
    const me = await ctx.requireAdmin(req, reply);
    if (!me) return reply;
    const r = row(req.params.id);
    if (!r) return reply.code(404).send(errorBody('account_not_found'));
    // validated here, not by the schema, because the error names the username to type
    const p = deleteUser.safeParse(req.body);
    if (!p.success || p.data.confirm !== r.username)
      return reply.code(400).send(errorBody('confirm_username', { username: r.username }));
    if (r.id === me.id) return reply.code(409).send(errorBody('cannot_delete_self'));
    if (envAdmin(r)) return reply.code(409).send(errorBody('env_admin'));
    // soft delete: hands and tables keep their foreign keys; the name is freed for reuse
    db.prepare(
      `UPDATE users SET username = ?, email = ?, must_change_password = 0, is_admin = 0, oidc_email = NULL, deleted_at = ?
       WHERE id = ?`,
    ).run(`deleted:${r.id}`, `deleted:${r.id}`, Date.now(), r.id);
    db.prepare('DELETE FROM account WHERE user_id = ?').run(r.id);
    ctx.kickUser(r.id);
    ctx.userChanged(r.id);
    return { ok: true as const };
  });

  const authView = (req: Parameters<Ctx['redirectUri']>[0]) => {
    const s = ctx.settings();
    const { oidcClientSecret, ...rest } = s;
    const tested = db.prepare("SELECT value FROM settings WHERE key = 'oidcTestedAt'").get() as
      { value: string } | undefined;
    return {
      ...rest,
      oidcClientSecret: { value: oidcClientSecret.value ? '••••••••' : '', source: oidcClientSecret.source },
      oidcActive: oidcActive(s),
      oidcTestedAt: tested ? (JSON.parse(tested.value) as number) : null,
      oidcAdminClaim: env.oidcAdminClaim && env.oidcAdminValue ? `${env.oidcAdminClaim} ∋ ${env.oidcAdminValue}` : null,
      redirectUri: ctx.redirectUri(req),
    };
  };

  app.get('/api/admin/auth', { schema: { response: responds(adminAuth) } }, async (req, reply) => {
    if (!(await ctx.requireAdmin(req, reply))) return reply;
    return authView(req);
  });

  app.put('/api/admin/auth', { schema: { body: authPatch, response: responds(adminAuth) } }, async (req, reply) => {
    if (!(await ctx.requireAdmin(req, reply))) return reply;
    const patch: SettingsPatch = { ...req.body };
    // the secret is write-only; an empty field means "keep the stored one"
    if (!patch.oidcClientSecret) delete patch.oidcClientSecret;
    try {
      updateAuthSettings(db, env, patch);
    } catch (e) {
      if (e instanceof SettingsError) return reply.code(409).send(errorBody(e.code, e.params));
      throw e;
    }
    ctx.authChanged();
    return authView(req);
  });

  const testRoute = { schema: { body: oidcTest, response: responds(oidcTestResult) } };
  app.post('/api/admin/auth/test', testRoute, async (req, reply) => {
    if (!(await ctx.requireAdmin(req, reply))) return reply;
    const b = req.body ?? {};
    const s = ctx.settings();
    const issuer = b.issuerUrl || s.oidcIssuerUrl.value;
    const clientId = b.clientId || s.oidcClientId.value;
    if (!issuer || !clientId) return { ok: false as const, error: 'oidc_missing_config' as const };
    try {
      const doc = await discover(issuer);
      const testedAt = Date.now();
      storeSetting(db, 'oidcTestedAt', testedAt);
      return { ok: true as const, issuer: doc.issuer, testedAt };
    } catch (e) {
      return {
        ok: false as const,
        error: 'oidc_test_failed' as const,
        params: { detail: e instanceof Error ? e.message : String(e) },
      };
    }
  });
}
