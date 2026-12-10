import {
  type Account,
  type AuthRedirectError,
  type ErrorParams,
  type Route,
  type RouteArgs,
  type Routes,
  OIDC_PROVIDER,
  isAuthRedirectError,
} from '@skat/api';
import { m } from '../paraglide/messages.js';
import { errorText, reviveNames } from './errors';
import { relTime } from './i18n.svelte';
import { links } from './routes';

export type { Account, AdminAuth, AuthConfig, Setting } from '@skat/api';

/** the signed-in user, as /api/me returns it */
export type Me = Account;

class ApiError extends Error {
  constructor(
    readonly code: string | undefined,
    readonly status: number,
    readonly params: ErrorParams = {},
  ) {
    super(errorText(code, params, status));
  }
  /** the message in the current language; use it where a language switch must update the text */
  get text() {
    return errorText(this.code, this.params, this.status);
  }
}

/** current-language text for anything a request threw */
export function describeError(e: unknown): string {
  if (e instanceof ApiError) return e.text;
  if (e instanceof Error) return e.message;
  return String(e);
}

/** calls a route of the shared contract, e.g. api('PATCH /api/admin/users/:id', { id }, patch) */
export async function api<R extends Route>(route: R, ...args: RouteArgs<R>): Promise<Routes[R]['res']> {
  const [method, template] = route.split(' ') as [string, string];
  const params = template.includes(':') ? (args.shift() as Record<string, string | number>) : {};
  const path = template.replace(/:(\w+)/g, (_, k: string) => encodeURIComponent(String(params[k])));
  const body = method === 'GET' ? undefined : JSON.stringify(args[0] ?? {});
  const res = await fetch(path, {
    method,
    headers: body === undefined ? {} : { 'content-type': 'application/json' },
    body,
  });
  const text = await res.text();
  let data: { error?: string; params?: ErrorParams } = {};
  try {
    data = text ? JSON.parse(text, reviveNames) : {};
  } catch {
    /* non-JSON error page */
  }
  if (!res.ok) throw new ApiError(data.error, res.status, data.params);
  return data;
}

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

/** "gerade eben", "heute", "gestern", "vor 3 Monaten", "noch nie" */
export function ago(ts: number | null | undefined): string {
  if (!ts) return m.time_never();
  const s = (Date.now() - ts) / 1000;
  if (s < 120) return m.time_just_now();
  const start = new Date();
  start.setHours(0, 0, 0, 0);
  if (ts >= start.getTime()) return m.time_today();
  const rtf = relTime();
  const days = Math.ceil((start.getTime() - ts) / 86_400_000);
  if (days < 7) return rtf.format(-days, 'day');
  if (days < 60) return rtf.format(-Math.round(days / 7), 'week');
  if (days < 365) return rtf.format(-Math.round(days / 30), 'month');
  return rtf.format(-Math.round(days / 365), 'year');
}
