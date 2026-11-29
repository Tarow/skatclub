import type { ErrorParams, LocaleId } from '@skat/engine';
import { m } from '../paraglide/messages.js';
import { errorText, reviveNames } from './errors';
import { relTime } from './i18n.svelte';

export interface Account {
  id: number;
  username: string;
  displayName: string;
  email: string;
  isAdmin: boolean;
  isEnvAdmin: boolean;
  mustChangePassword: boolean;
  hasPassword: boolean;
  passwordChangedAt: number | null;
  oidc: { linked: boolean; email: string | null };
  lastLoginAt: number | null;
  locale: LocaleId | null;
  createdAt: number;
}

/** the signed-in user, as /api/me returns it */
export type Me = Account;

export interface AuthConfig {
  registrationEnabled: boolean;
  passwordLoginEnabled: boolean;
  oidc: { enabled: boolean; providerName: string };
}

export interface Setting<T> {
  value: T;
  source: 'env' | 'db' | 'default';
}

export interface AdminAuth {
  registrationEnabled: Setting<boolean>;
  passwordLoginEnabled: Setting<boolean>;
  oidcEnabled: Setting<boolean>;
  oidcProviderName: Setting<string>;
  oidcIssuerUrl: Setting<string>;
  oidcClientId: Setting<string>;
  oidcClientSecret: Setting<string>;
  oidcAutoCreate: Setting<boolean>;
  oidcActive: boolean;
  oidcTestedAt: number | null;
  oidcAdminClaim: string | null;
  redirectUri: string;
}

export class ApiError extends Error {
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
export const describeError = (e: unknown) =>
  e instanceof ApiError ? e.text : e instanceof Error ? e.message : String(e);

export async function api<T>(path: string, body?: unknown, method?: 'PATCH' | 'PUT' | 'DELETE'): Promise<T> {
  const res = await fetch(path, {
    method: method ?? (body === undefined ? 'GET' : 'POST'),
    headers: body === undefined ? {} : { 'content-type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await res.text();
  let data: { error?: string; params?: ErrorParams } = {};
  try {
    data = text ? JSON.parse(text, reviveNames) : {};
  } catch {
    /* non-JSON error page */
  }
  if (!res.ok) throw new ApiError(data.error, res.status, data.params);
  return data as T;
}

const AUTH_ERRORS: Record<string, () => string> = {
  no_account: () => m.auth_error_no_account(),
  conflict: () => m.auth_error_conflict(),
  no_email: () => m.auth_error_no_email(),
  taken: () => m.auth_error_taken(),
  expired: () => m.auth_error_expired(),
  denied: () => m.auth_error_denied(),
  disabled: () => m.auth_error_disabled(),
  session: () => m.auth_error_session(),
  provider: () => m.auth_error_provider(),
};

/** reads and strips ?authError=… and ?linked=1 from the hash; authError is a code for authErrorText */
export function takeHashFlags(): { authError: string | null; linked: boolean } {
  const [path, query] = location.hash.split('?');
  if (!query) return { authError: null, linked: false };
  const q = new URLSearchParams(query);
  history.replaceState(null, '', path || '#/');
  return { authError: q.get('authError'), linked: q.get('linked') === '1' };
}

export const authErrorText = (code: string) =>
  (Object.hasOwn(AUTH_ERRORS, code) ? AUTH_ERRORS[code]! : m.auth_error_unknown)();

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
