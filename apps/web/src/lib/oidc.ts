import { type Account, type AuthRedirectError, OIDC_PROVIDER, isAuthRedirectError } from '@skat/api';
import { m } from '../paraglide/messages.js';
import { api } from './api';
import { links } from './routes';

const AUTH_ERRORS: Record<AuthRedirectError, () => string> = {
  no_account: () => m.auth_error_no_account(),
  conflict: () => m.auth_error_conflict(),
  no_email: () => m.auth_error_no_email(),
  taken: () => m.auth_error_taken(),
  expired: () => m.auth_error_expired(),
  denied: () => m.auth_error_denied(),
  provider: () => m.auth_error_provider(),
};

/** hands the browser to the OIDC provider; it returns to the hash route the server redirects to */
export async function startOidc(mode: 'login' | 'link') {
  const back = `/${mode === 'link' ? links.account : links.lobby}`;
  const { url } = await api(mode === 'link' ? 'POST /api/auth/link-social' : 'POST /api/auth/sign-in/social', {
    provider: OIDC_PROVIDER,
    callbackURL: mode === 'link' ? `${back}?linked=1` : back,
    errorCallbackURL: back,
  });
  location.href = url;
}

/** reads and strips ?authError=… and ?linked=1 from the hash; authError is a code for authErrorText */
export function takeHashFlags(): { authError: string | null; linked: boolean } {
  const [path, query] = location.hash.split('?');
  if (!query) return { authError: null, linked: false };
  const q = new URLSearchParams(query);
  const flags = { authError: q.get('authError'), linked: q.get('linked') === '1' };
  // other flags, like a table's invitation, stay for the screen they belong to
  q.delete('authError');
  q.delete('linked');
  const rest = q.toString();
  history.replaceState(null, '', `${path || links.lobby}${rest ? `?${rest}` : ''}`);
  return flags;
}

export const authErrorText = (code: string) => (isAuthRedirectError(code) ? AUTH_ERRORS[code] : m.auth_error_unknown)();

export function oidcLinkText(oidc: Account['oidc']): string {
  if (!oidc.linked) return m.acc_not_linked();
  return oidc.email ? m.acc_linked_email({ email: oidc.email }) : m.acc_linked();
}
