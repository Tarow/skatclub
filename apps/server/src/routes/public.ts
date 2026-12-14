import { authConfig } from '@skat/api';
import { oidcActive } from '../auth/settings.ts';
import type { Ctx } from '../context.ts';
import { type App, responds } from '../http/zod.ts';

/** What anyone may ask before signing in. */
export function registerPublicRoutes(app: App, ctx: Ctx) {
  app.get('/api/health', async () => {
    ctx.db.prepare('SELECT 1').get();
    return { ok: true };
  });

  app.get('/api/config/auth', { schema: { response: responds(authConfig) } }, async () => {
    const s = ctx.settings();
    return {
      registrationEnabled: s.registrationEnabled.value && s.passwordLoginEnabled.value,
      passwordLoginEnabled: s.passwordLoginEnabled.value,
      guestsEnabled: s.guestsEnabled.value,
      oidc: { enabled: oidcActive(s), providerName: s.oidcProviderName.value },
    };
  });
}
