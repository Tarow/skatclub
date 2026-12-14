import {
  type Account,
  account,
  accountWithPassword,
  adminAuth,
  authPatch,
  createUser,
  deleteUser,
  idParams,
  ok,
  oidcTest,
  oidcTestResult,
  userPatch,
} from '@skat/api';
import type { FastifyRequest } from 'fastify';
import { z } from 'zod';
import { discover } from '../auth/oidc.ts';
import { generateOneTimePassword, setPassword } from '../auth/passwords.ts';
import { type SettingsPatch, markOidcTested, oidcActive, oidcTestedAt, updateAuthSettings } from '../auth/settings.ts';
import type { Ctx } from '../context.ts';
import { updateProfile } from '../db/accounts.ts';
import { tx, uniqueViolation } from '../db/db.ts';
import { emailTaken, insertUser, usernameTaken } from '../db/users.ts';
import { fail } from '../http/errors.ts';
import { type App, responds } from '../http/zod.ts';

/** username and email of a deleted account: unique, never valid input, and frees the real ones for reuse */
const deletedHandle = (id: number) => `deleted:${id}`;

/** shown instead of a stored client secret, which is write-only */
const SECRET_MASK = '••••••••';

/** Account management and the auth settings, for admins. */
export function registerAdminRoutes(app: App, ctx: Ctx) {
  const { db, env, accounts } = ctx;
  // admins manage accounts; guests come and go on their own
  const member = (id: number): Account => {
    const a = accounts.get(id);
    return a && !a.isGuest ? a : fail('account_not_found');
  };
  const withOneTimePassword = async (id: number) => {
    const oneTimePassword = generateOneTimePassword();
    await setPassword(db, id, oneTimePassword, true);
    return { user: member(id), oneTimePassword };
  };

  app.get('/api/admin/users', { schema: { response: responds(z.array(account)) } }, async (req) => {
    await ctx.requireAdmin(req);
    return accounts.members();
  });

  const createRoute = {
    config: { invalid: 'invalid_new_account' },
    schema: { body: createUser, response: responds(accountWithPassword) },
  } as const;
  app.post('/api/admin/users', createRoute, async (req) => {
    await ctx.requireAdmin(req);
    const { body } = req;
    if (usernameTaken(db, body.username)) fail('username_taken');
    if (emailTaken(db, body.email)) fail('email_taken');
    let id: number;
    try {
      id = insertUser(db, body);
    } catch (e) {
      const col = uniqueViolation(e);
      if (col === null) throw e;
      fail(col === 'users.email' ? 'email_taken' : 'username_taken');
    }
    return withOneTimePassword(id);
  });

  const patchRoute = { schema: { params: idParams, body: userPatch, response: responds(account) } };
  app.patch('/api/admin/users/:id', patchRoute, async (req) => {
    const me = await ctx.requireAdmin(req);
    const { body } = req;
    const a = member(req.params.id);
    if (body.isAdmin === false && a.isAdmin) {
      if (a.id === me.id) fail('cannot_demote_self');
      if (a.isEnvAdmin) fail('env_admin');
      if (accounts.adminCount() <= 1) fail('last_admin');
    }
    if (body.email !== undefined && emailTaken(db, body.email, a.id)) fail('email_taken');
    const renamed = tx(db, () => {
      if (body.isAdmin !== undefined)
        db.prepare('UPDATE users SET is_admin = ? WHERE id = ?').run(body.isAdmin ? 1 : 0, a.id);
      return updateProfile(db, a.id, body);
    });
    if (renamed) ctx.userChanged(a.id);
    return member(a.id);
  });

  const resetRoute = { schema: { params: idParams, response: responds(accountWithPassword) } };
  app.post('/api/admin/users/:id/reset-password', resetRoute, async (req) => {
    await ctx.requireAdmin(req);
    const a = member(req.params.id);
    if (a.isEnvAdmin) fail('env_password');
    const result = await withOneTimePassword(a.id);
    ctx.kickUser(a.id);
    return result;
  });

  app.delete('/api/admin/users/:id', { schema: { params: idParams, response: responds(ok) } }, async (req) => {
    const me = await ctx.requireAdmin(req);
    const a = member(req.params.id);
    // validated here, not by the schema, because the error names the username to type
    const p = deleteUser.safeParse(req.body);
    if (!p.success || p.data.confirm !== a.username) fail('confirm_username', { username: a.username });
    if (a.id === me.id) fail('cannot_delete_self');
    if (a.isEnvAdmin) fail('env_admin');
    // soft delete: hands and tables keep their foreign keys; the name is freed for reuse
    tx(db, () => {
      db.prepare(
        `UPDATE users SET username = ?, email = ?, must_change_password = 0, is_admin = 0, oidc_email = NULL, deleted_at = ?
         WHERE id = ?`,
      ).run(deletedHandle(a.id), deletedHandle(a.id), Date.now(), a.id);
      db.prepare('DELETE FROM account WHERE user_id = ?').run(a.id);
    });
    ctx.kickUser(a.id);
    ctx.userChanged(a.id);
    return { ok: true as const };
  });

  const authView = (req: FastifyRequest) => {
    const s = ctx.settings();
    const { oidcClientSecret, ...rest } = s;
    return {
      ...rest,
      oidcClientSecret: { value: oidcClientSecret.value ? SECRET_MASK : '', source: oidcClientSecret.source },
      oidcActive: oidcActive(s),
      oidcTestedAt: oidcTestedAt(db),
      oidcAdminClaim: env.oidcAdminClaim && env.oidcAdminValue ? `${env.oidcAdminClaim} ∋ ${env.oidcAdminValue}` : null,
      redirectUri: ctx.redirectUri(req),
    };
  };

  app.get('/api/admin/auth', { schema: { response: responds(adminAuth) } }, async (req) => {
    await ctx.requireAdmin(req);
    return authView(req);
  });

  app.put('/api/admin/auth', { schema: { body: authPatch, response: responds(adminAuth) } }, async (req) => {
    await ctx.requireAdmin(req);
    const patch: SettingsPatch = { ...req.body };
    // the secret is write-only; an empty field means "keep the stored one"
    if (!patch.oidcClientSecret) delete patch.oidcClientSecret;
    updateAuthSettings(db, env, patch);
    ctx.authChanged();
    ctx.sweepGuests();
    return authView(req);
  });

  const testRoute = { schema: { body: oidcTest, response: responds(oidcTestResult) } };
  app.post('/api/admin/auth/test', testRoute, async (req) => {
    await ctx.requireAdmin(req);
    const b = req.body ?? {};
    const s = ctx.settings();
    const issuer = b.issuerUrl || s.oidcIssuerUrl.value;
    const clientId = b.clientId || s.oidcClientId.value;
    if (!issuer || !clientId) return { ok: false as const, error: 'oidc_missing_config' as const };
    try {
      const doc = await discover(issuer);
      const testedAt = Date.now();
      markOidcTested(db, testedAt);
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
