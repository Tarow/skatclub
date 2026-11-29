import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import {
  SESSION_COOKIE,
  USERNAME_RE,
  generateOneTimePassword,
  hashPassword,
  verifyPassword,
} from './auth.ts';
import type { Ctx } from './context.ts';
import { type SettingsPatch, SettingsError, oidcActive, updateAuthSettings } from './settings.ts';

export const username = z.string().trim().min(2).max(24).regex(USERNAME_RE);
export const newPassword = z.string().min(8).max(200);
const displayName = z.string().trim().min(1).max(40);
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
  created_at: number;
}

export function registerUserRoutes(app: FastifyInstance, ctx: Ctx) {
  const { db, env } = ctx;
  const row = (id: number) =>
    db.prepare('SELECT * FROM users WHERE id = ? AND deleted_at IS NULL').get(id) as UserRow | undefined;
  const isEnvAdmin = (r: UserRow) =>
    !!env.adminUsername && r.username.toLowerCase() === env.adminUsername.toLowerCase();
  const emailTaken = (address: string, exceptId?: number) =>
    !!db.prepare('SELECT 1 FROM users WHERE email = ? AND id IS NOT ?').get(address, exceptId ?? null);
  const EMAIL_TAKEN = { error: 'Diese E-Mail-Adresse gibt es schon' };
  const adminCount = () =>
    (db.prepare('SELECT COUNT(*) AS n FROM users WHERE is_admin = 1 AND deleted_at IS NULL').get() as { n: number }).n;

  const account = (r: UserRow) => ({
    id: r.id,
    username: r.username,
    displayName: r.display_name,
    email: r.email,
    isAdmin: !!r.is_admin,
    isEnvAdmin: isEnvAdmin(r),
    mustChangePassword: !!r.must_change_password,
    hasPassword: r.password_hash !== null,
    passwordChangedAt: r.password_changed_at,
    oidc: { linked: r.oidc_sub !== null, email: r.oidc_email },
    lastLoginAt: r.last_login_at,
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
    const p = z.object({ displayName: displayName.optional(), email: email.optional() }).safeParse(req.body);
    if (!p.success) return reply.code(400).send({ error: 'Ungültiger Anzeigename oder E-Mail-Adresse' });
    if (p.data.email !== undefined) {
      if (emailTaken(p.data.email, u.id)) return reply.code(409).send(EMAIL_TAKEN);
      db.prepare('UPDATE users SET email = ? WHERE id = ?').run(p.data.email, u.id);
    }
    if (p.data.displayName !== undefined) {
      db.prepare('UPDATE users SET display_name = ? WHERE id = ?').run(p.data.displayName, u.id);
      ctx.userChanged(u.id);
    }
    return account(row(u.id)!);
  });

  app.post('/api/account/password', async (req, reply) => {
    const u = ctx.requireUser(req, reply, { allowPendingPassword: true });
    if (!u) return reply;
    const p = z.object({ current: z.string().optional(), next: newPassword }).safeParse(req.body);
    if (!p.success) return reply.code(400).send({ error: 'Neues Passwort: mindestens 8 Zeichen' });
    const r = row(u.id)!;
    if (r.password_hash && !r.must_change_password && !(await verifyPassword(p.data.current ?? '', r.password_hash)))
      return reply.code(403).send({ error: 'Aktuelles Passwort stimmt nicht' });
    db.prepare(
      'UPDATE users SET password_hash = ?, password_changed_at = ?, must_change_password = 0 WHERE id = ?',
    ).run(await hashPassword(p.data.next), Date.now(), u.id);
    ctx.kickUser(u.id, req.cookies[SESSION_COOKIE]);
    return account(row(u.id)!);
  });

  app.delete('/api/account/oidc', async (req, reply) => {
    const u = ctx.requireUser(req, reply);
    if (!u) return reply;
    const r = row(u.id)!;
    if (!r.password_hash || !ctx.settings().passwordLoginEnabled.value)
      return reply.code(409).send({ error: 'Du brauchst mindestens einen Anmeldeweg. Setz erst ein Passwort.' });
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
    if (!p.success) return reply.code(400).send({ error: 'Ungültiger Anzeigename, Benutzername oder E-Mail-Adresse' });
    if (db.prepare('SELECT 1 FROM users WHERE username = ?').get(p.data.username))
      return reply.code(409).send({ error: 'Diesen Benutzernamen gibt es schon' });
    if (emailTaken(p.data.email)) return reply.code(409).send(EMAIL_TAKEN);
    const oneTimePassword = generateOneTimePassword();
    const res = db
      .prepare(
        `INSERT INTO users (username, display_name, email, password_hash, must_change_password, is_admin, created_at)
         VALUES (?, ?, ?, ?, 1, ?, ?)`,
      )
      .run(
        p.data.username,
        p.data.displayName,
        p.data.email,
        await hashPassword(oneTimePassword),
        p.data.isAdmin ? 1 : 0,
        Date.now(),
      );
    return { user: account(row(Number(res.lastInsertRowid))!), oneTimePassword };
  });

  const patchUser = z.object({ displayName: displayName.optional(), email: email.optional(), isAdmin: z.boolean().optional() });

  app.patch('/api/admin/users/:id', async (req, reply) => {
    const me = ctx.requireAdmin(req, reply);
    if (!me) return reply;
    const r = row(+(req.params as { id: string }).id);
    if (!r) return reply.code(404).send({ error: 'Konto nicht gefunden' });
    const p = patchUser.safeParse(req.body);
    if (!p.success) return reply.code(400).send({ error: 'Ungültige Eingabe' });
    if (p.data.isAdmin === false && r.is_admin) {
      if (r.id === me.id) return reply.code(409).send({ error: 'Du kannst dir die Admin-Rolle nicht selbst nehmen' });
      if (isEnvAdmin(r)) return reply.code(409).send({ error: 'Dieser Admin kommt aus der Server-Konfiguration' });
      if (adminCount() <= 1) return reply.code(409).send({ error: 'Es muss mindestens einen Admin geben' });
    }
    if (p.data.email !== undefined && emailTaken(p.data.email, r.id)) return reply.code(409).send(EMAIL_TAKEN);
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
    if (!r) return reply.code(404).send({ error: 'Konto nicht gefunden' });
    if (isEnvAdmin(r)) return reply.code(409).send({ error: 'Dieses Passwort kommt aus der Server-Konfiguration' });
    const oneTimePassword = generateOneTimePassword();
    db.prepare(
      'UPDATE users SET password_hash = ?, password_changed_at = NULL, must_change_password = 1 WHERE id = ?',
    ).run(await hashPassword(oneTimePassword), r.id);
    ctx.kickUser(r.id);
    return { user: account(row(r.id)!), oneTimePassword };
  });

  app.delete('/api/admin/users/:id', async (req, reply) => {
    const me = ctx.requireAdmin(req, reply);
    if (!me) return reply;
    const r = row(+(req.params as { id: string }).id);
    if (!r) return reply.code(404).send({ error: 'Konto nicht gefunden' });
    const p = z.object({ confirm: z.string() }).safeParse(req.body);
    if (!p.success || p.data.confirm !== r.username)
      return reply.code(400).send({ error: `Zum Bestätigen „${r.username}“ eingeben` });
    if (r.id === me.id) return reply.code(409).send({ error: 'Du kannst dein eigenes Konto nicht löschen' });
    if (isEnvAdmin(r)) return reply.code(409).send({ error: 'Dieser Admin kommt aus der Server-Konfiguration' });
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
      | { value: string }
      | undefined;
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
    if (!p.success) return reply.code(400).send({ error: 'Ungültige Eingabe' });
    const patch: SettingsPatch = { ...p.data };
    // the secret is write-only; an empty field means "keep the stored one"
    if (!patch.oidcClientSecret) delete patch.oidcClientSecret;
    try {
      updateAuthSettings(db, env, patch);
    } catch (e) {
      if (e instanceof SettingsError) return reply.code(409).send({ error: e.message });
      throw e;
    }
    return authView(req);
  });
}
