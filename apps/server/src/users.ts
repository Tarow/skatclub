import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { DELETED_MARK, LOCALES, type LocaleId, errorBody } from '@skat/engine';
import {
  SESSION_COOKIE,
  USERNAME_RE,
  emailTaken,
  generateOneTimePassword,
  hashPassword,
  setPassword,
  usernameTaken,
  verifyPassword,
} from './auth.ts';
import { isEnvAdmin } from './config.ts';
import type { Ctx } from './context.ts';
import { uniqueViolation } from './db.ts';
import { type SettingsPatch, SettingsError, oidcActive, updateAuthSettings } from './settings.ts';

export const username = z.string().trim().min(2).max(24).regex(USERNAME_RE);
export const newPassword = z.string().min(8).max(200);
// DELETED_MARK in a name would make it show as a deleted account
export const nameText = z
  .string()
  .trim()
  .min(1)
  .max(40)
  .refine((s) => !s.includes(DELETED_MARK));
const displayName = nameText;
export const email = z.string().trim().toLowerCase().max(254).pipe(z.email());

interface UserRow {
  id: number;
  username: string;
  display_name: string;
  email: string;
  password_hash: string | null;
  password_changed_at: number | null;
  must_change_password: number;
  is_admin: number;
  oidc_sub: string | null;
  oidc_email: string | null;
  last_login_at: number | null;
  locale: LocaleId | null;
  created_at: number;
}

export function registerUserRoutes(app: FastifyInstance, ctx: Ctx) {
  const { db, env } = ctx;
  const row = (id: number) =>
    db.prepare('SELECT * FROM users WHERE id = ? AND deleted_at IS NULL').get(id) as UserRow | undefined;
  const envAdmin = (r: UserRow) => isEnvAdmin(env, r.username);
  const USERNAME_TAKEN = errorBody('username_taken');
  const EMAIL_TAKEN = errorBody('email_taken');
  const adminCount = () =>
    (db.prepare('SELECT COUNT(*) AS n FROM users WHERE is_admin = 1 AND deleted_at IS NULL').get() as { n: number }).n;

  const account = (r: UserRow) => ({
    id: r.id,
    username: r.username,
    displayName: r.display_name,
    email: r.email,
    isAdmin: !!r.is_admin,
    isEnvAdmin: envAdmin(r),
    mustChangePassword: !!r.must_change_password,
    hasPassword: r.password_hash !== null,
    passwordChangedAt: r.password_changed_at,
    oidc: { linked: r.oidc_sub !== null, email: r.oidc_email },
    lastLoginAt: r.last_login_at,
    locale: r.locale,
    createdAt: r.created_at,
  });

  app.get('/api/me', async (req, reply) => {
    const u = ctx.requireUser(req, reply, { allowPendingPassword: true });
    if (!u) return reply;
    return account(row(u.id)!);
  });

  app.patch('/api/account', async (req, reply) => {
    const u = ctx.requireUser(req, reply);
    if (!u) return reply;
    const p = z
      .object({ displayName: displayName.optional(), email: email.optional(), locale: z.enum(LOCALES).optional() })
      .safeParse(req.body);
    if (!p.success) return reply.code(400).send(errorBody('invalid_profile'));
    if (p.data.email !== undefined) {
      if (emailTaken(db, p.data.email, u.id)) return reply.code(409).send(EMAIL_TAKEN);
      db.prepare('UPDATE users SET email = ? WHERE id = ?').run(p.data.email, u.id);
    }
    if (p.data.displayName !== undefined) {
      db.prepare('UPDATE users SET display_name = ? WHERE id = ?').run(p.data.displayName, u.id);
      ctx.userChanged(u.id);
    }
    if (p.data.locale !== undefined) db.prepare('UPDATE users SET locale = ? WHERE id = ?').run(p.data.locale, u.id);
    return account(row(u.id)!);
  });

  app.post('/api/account/password', async (req, reply) => {
    const u = ctx.requireUser(req, reply, { allowPendingPassword: true });
    if (!u) return reply;
    const p = z.object({ current: z.string().optional(), next: newPassword }).safeParse(req.body);
    if (!p.success) return reply.code(400).send(errorBody('password_too_short'));
    const r = row(u.id)!;
    if (r.password_hash && !r.must_change_password && !(await verifyPassword(p.data.current ?? '', r.password_hash)))
      return reply.code(403).send(errorBody('wrong_password'));
    await setPassword(db, u.id, p.data.next);
    ctx.kickUser(u.id, req.cookies[SESSION_COOKIE]);
    return account(row(u.id)!);
  });

  app.delete('/api/account/oidc', async (req, reply) => {
    const u = ctx.requireUser(req, reply);
    if (!u) return reply;
    const r = row(u.id)!;
    if (!r.password_hash || !ctx.settings().passwordLoginEnabled.value)
      return reply.code(409).send(errorBody('need_login_method'));
    db.prepare('UPDATE users SET oidc_issuer = NULL, oidc_sub = NULL, oidc_email = NULL WHERE id = ?').run(u.id);
    return account(row(u.id)!);
  });

  // --- admin ---

  app.get('/api/admin/users', async (req, reply) => {
    if (!ctx.requireAdmin(req, reply)) return reply;
    const rows = db
      .prepare('SELECT * FROM users WHERE deleted_at IS NULL ORDER BY display_name COLLATE NOCASE')
      .all() as unknown as UserRow[];
    return rows.map(account);
  });

  const createUser = z.object({ displayName, username, email, isAdmin: z.boolean().default(false) });

  app.post('/api/admin/users', async (req, reply) => {
    if (!ctx.requireAdmin(req, reply)) return reply;
    const p = createUser.safeParse(req.body);
    if (!p.success) return reply.code(400).send(errorBody('invalid_new_account'));
    if (usernameTaken(db, p.data.username)) return reply.code(409).send(USERNAME_TAKEN);
    if (emailTaken(db, p.data.email)) return reply.code(409).send(EMAIL_TAKEN);
    const oneTimePassword = generateOneTimePassword();
    const hash = await hashPassword(oneTimePassword);
    try {
      const res = db
        .prepare(
          `INSERT INTO users (username, display_name, email, password_hash, must_change_password, is_admin, created_at)
           VALUES (?, ?, ?, ?, 1, ?, ?)`,
        )
        .run(p.data.username, p.data.displayName, p.data.email, hash, p.data.isAdmin ? 1 : 0, Date.now());
      return { user: account(row(Number(res.lastInsertRowid))!), oneTimePassword };
    } catch (e) {
      const col = uniqueViolation(e);
      if (col === null) throw e;
      return reply.code(409).send(col === 'users.email' ? EMAIL_TAKEN : USERNAME_TAKEN);
    }
  });

  const patchUser = z.object({
    displayName: displayName.optional(),
    email: email.optional(),
    isAdmin: z.boolean().optional(),
  });

  app.patch('/api/admin/users/:id', async (req, reply) => {
    const me = ctx.requireAdmin(req, reply);
    if (!me) return reply;
    const r = row(+(req.params as { id: string }).id);
    if (!r) return reply.code(404).send(errorBody('account_not_found'));
    const p = patchUser.safeParse(req.body);
    if (!p.success) return reply.code(400).send(errorBody('invalid_input'));
    if (p.data.isAdmin === false && r.is_admin) {
      if (r.id === me.id) return reply.code(409).send(errorBody('cannot_demote_self'));
      if (envAdmin(r)) return reply.code(409).send(errorBody('env_admin'));
      if (adminCount() <= 1) return reply.code(409).send(errorBody('last_admin'));
    }
    if (p.data.email !== undefined && emailTaken(db, p.data.email, r.id)) return reply.code(409).send(EMAIL_TAKEN);
    if (p.data.email !== undefined) db.prepare('UPDATE users SET email = ? WHERE id = ?').run(p.data.email, r.id);
    if (p.data.displayName !== undefined) {
      db.prepare('UPDATE users SET display_name = ? WHERE id = ?').run(p.data.displayName, r.id);
      ctx.userChanged(r.id);
    }
    if (p.data.isAdmin !== undefined)
      db.prepare('UPDATE users SET is_admin = ? WHERE id = ?').run(p.data.isAdmin ? 1 : 0, r.id);
    return account(row(r.id)!);
  });

  app.post('/api/admin/users/:id/reset-password', async (req, reply) => {
    if (!ctx.requireAdmin(req, reply)) return reply;
    const r = row(+(req.params as { id: string }).id);
    if (!r) return reply.code(404).send(errorBody('account_not_found'));
    if (envAdmin(r)) return reply.code(409).send(errorBody('env_password'));
    const oneTimePassword = generateOneTimePassword();
    await setPassword(db, r.id, oneTimePassword, true);
    ctx.kickUser(r.id);
    return { user: account(row(r.id)!), oneTimePassword };
  });

  app.delete('/api/admin/users/:id', async (req, reply) => {
    const me = ctx.requireAdmin(req, reply);
    if (!me) return reply;
    const r = row(+(req.params as { id: string }).id);
    if (!r) return reply.code(404).send(errorBody('account_not_found'));
    const p = z.object({ confirm: z.string() }).safeParse(req.body);
    if (!p.success || p.data.confirm !== r.username)
      return reply.code(400).send(errorBody('confirm_username', { username: r.username }));
    if (r.id === me.id) return reply.code(409).send(errorBody('cannot_delete_self'));
    if (envAdmin(r)) return reply.code(409).send(errorBody('env_admin'));
    // soft delete: hands and tables keep their foreign keys; the name is freed for reuse
    db.prepare(
      `UPDATE users SET username = ?, email = ?, password_hash = NULL, must_change_password = 0, is_admin = 0,
         oidc_issuer = NULL, oidc_sub = NULL, oidc_email = NULL, deleted_at = ? WHERE id = ?`,
    ).run(`deleted:${r.id}`, `deleted:${r.id}`, Date.now(), r.id);
    ctx.kickUser(r.id);
    ctx.userChanged(r.id);
    return { ok: true };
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

  app.get('/api/admin/auth', async (req, reply) => {
    if (!ctx.requireAdmin(req, reply)) return reply;
    return authView(req);
  });

  const authPatch = z
    .object({
      registrationEnabled: z.boolean(),
      passwordLoginEnabled: z.boolean(),
      oidcEnabled: z.boolean(),
      oidcProviderName: z.string().trim().min(1).max(30),
      oidcIssuerUrl: z.union([z.literal(''), z.url()]),
      oidcClientId: z.string().trim().max(200),
      oidcClientSecret: z.string().max(500),
      oidcAutoCreate: z.boolean(),
    })
    .partial();

  app.put('/api/admin/auth', async (req, reply) => {
    if (!ctx.requireAdmin(req, reply)) return reply;
    const p = authPatch.safeParse(req.body);
    if (!p.success) return reply.code(400).send(errorBody('invalid_input'));
    const patch: SettingsPatch = { ...p.data };
    // the secret is write-only; an empty field means "keep the stored one"
    if (!patch.oidcClientSecret) delete patch.oidcClientSecret;
    try {
      updateAuthSettings(db, env, patch);
    } catch (e) {
      if (e instanceof SettingsError) return reply.code(409).send(errorBody(e.code, e.params));
      throw e;
    }
    return authView(req);
  });
}
