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

export async function api<T>(path: string, body?: unknown, method?: 'PATCH' | 'PUT' | 'DELETE'): Promise<T> {
  const res = await fetch(path, {
    method: method ?? (body === undefined ? 'GET' : 'POST'),
    headers: body === undefined ? {} : { 'content-type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error ?? `Fehler ${res.status}`);
  return data as T;
}

export const AUTH_ERRORS: Record<string, string> = {
  no_account: 'Für dieses Konto gibt es hier noch keinen Zugang. Frag den Admin deiner Runde.',
  conflict: 'Diese E-Mail-Adresse gehört zu einem Konto, das schon mit einem anderen Anbieter-Konto verknüpft ist.',
  no_email: 'Dein Anbieter-Konto hat keine bestätigte E-Mail-Adresse.',
  taken: 'Dieses Anbieter-Konto ist schon mit einem anderen Konto verknüpft.',
  expired: 'Die Anmeldung hat zu lange gedauert. Versuch es noch einmal.',
  denied: 'Die Anmeldung wurde beim Anbieter abgebrochen.',
  disabled: 'Die Anmeldung über den Anbieter ist ausgeschaltet.',
  session: 'Bitte melde dich zuerst an.',
  provider: 'Der Anbieter ist gerade nicht erreichbar.',
};

/** reads and strips ?authError=… and ?linked=1 from the hash */
export function takeHashFlags(): { authError: string | null; linked: boolean } {
  const [path, query] = location.hash.split('?');
  if (!query) return { authError: null, linked: false };
  const q = new URLSearchParams(query);
  history.replaceState(null, '', path || '#/');
  const code = q.get('authError');
  return {
    authError: code ? (AUTH_ERRORS[code] ?? 'Anmeldung fehlgeschlagen') : null,
    linked: q.get('linked') === '1',
  };
}

const rtf = new Intl.RelativeTimeFormat('de-DE', { numeric: 'auto' });
/** "gerade eben", "heute", "gestern", "vor 3 Monaten", "noch nie" */
export function ago(ts: number | null | undefined): string {
  if (!ts) return 'noch nie';
  const s = (Date.now() - ts) / 1000;
  if (s < 120) return 'gerade eben';
  const start = new Date();
  start.setHours(0, 0, 0, 0);
  if (ts >= start.getTime()) return 'heute';
  const days = Math.ceil((start.getTime() - ts) / 86_400_000);
  if (days < 7) return rtf.format(-days, 'day');
  if (days < 60) return rtf.format(-Math.round(days / 7), 'week');
  if (days < 365) return rtf.format(-Math.round(days / 30), 'month');
  return rtf.format(-Math.round(days / 365), 'year');
}
