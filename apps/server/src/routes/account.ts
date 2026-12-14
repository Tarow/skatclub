import { OIDC_PROVIDER, account, accountPatch, passwordChange } from '@skat/api';
import { passwordHash, setPassword, verifyPassword } from '../auth/passwords.ts';
import type { Ctx } from '../context.ts';
import { updateProfile } from '../db/accounts.ts';
import { tx } from '../db/db.ts';
import { emailTaken } from '../db/users.ts';
import { fail } from '../http/errors.ts';
import { type App, responds } from '../http/zod.ts';

/** The signed-in person's own account. */
export function registerAccountRoutes(app: App, ctx: Ctx) {
  const { db, accounts } = ctx;
  // the account can be deleted by an admin between the session check and this read
  const accountOf = (id: number) => accounts.get(id) ?? fail('account_not_found');

  app.get('/api/me', { schema: { response: responds(account) } }, async (req) => {
    const u = await ctx.requireUser(req, { allowPendingPassword: true });
    return accountOf(u.id);
  });

  const patchRoute = {
    config: { invalid: 'invalid_profile' },
    schema: { body: accountPatch, response: responds(account) },
  } as const;
  app.patch('/api/account', patchRoute, async (req) => {
    const u = await ctx.requireUser(req);
    const { body } = req;
    // a guest only picks a language
    if (u.isGuest && (body.displayName !== undefined || body.email !== undefined)) fail('guest_forbidden');
    if (body.email !== undefined && emailTaken(db, body.email, u.id)) fail('email_taken');
    const renamed = tx(db, () => {
      if (body.locale !== undefined) db.prepare('UPDATE users SET locale = ? WHERE id = ?').run(body.locale, u.id);
      return updateProfile(db, u.id, body);
    });
    if (renamed) ctx.userChanged(u.id);
    return accountOf(u.id);
  });

  const passwordRoute = {
    config: { invalid: 'password_too_short' },
    schema: { body: passwordChange, response: responds(account) },
  } as const;
  app.post('/api/account/password', passwordRoute, async (req) => {
    const u = await ctx.requireAccount(req, { allowPendingPassword: true });
    const a = accountOf(u.id);
    const hash = passwordHash(db, u.id);
    if (hash && !a.mustChangePassword && !(await verifyPassword({ hash, password: req.body.current ?? '' })))
      fail('wrong_password');
    await setPassword(db, u.id, req.body.next);
    ctx.kickUser(u.id, u.sessionToken);
    return accountOf(u.id);
  });

  app.delete('/api/account/oidc', { schema: { response: responds(account) } }, async (req) => {
    const u = await ctx.requireAccount(req);
    if (!accountOf(u.id).hasPassword || !ctx.settings().passwordLoginEnabled.value) fail('need_login_method');
    tx(db, () => {
      db.prepare('DELETE FROM account WHERE user_id = ? AND provider_id = ?').run(u.id, OIDC_PROVIDER);
      db.prepare('UPDATE users SET oidc_email = NULL WHERE id = ?').run(u.id);
    });
    return accountOf(u.id);
  });
}
