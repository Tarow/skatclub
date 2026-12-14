import { CodedError, DEFAULT_OIDC_PROVIDER_NAME, OIDC_PROVIDER, type Setting } from '@skat/api';
import type { AuthEnv } from '../config.ts';
import { type DB, query, tx } from '../db/db.ts';

const DEFAULTS = {
  registrationEnabled: true,
  passwordLoginEnabled: true,
  oidcEnabled: false,
  oidcProviderName: DEFAULT_OIDC_PROVIDER_NAME,
  oidcIssuerUrl: '',
  oidcClientId: '',
  oidcClientSecret: '',
  oidcAutoCreate: false,
  guestsEnabled: false,
};
type Defaults = typeof DEFAULTS;
type SettingKey = keyof Defaults;
const isSettingKey = (k: string): k is SettingKey => Object.hasOwn(DEFAULTS, k);
const SETTING_KEYS = Object.keys(DEFAULTS).filter(isSettingKey);
export type AuthSettings = { [K in SettingKey]: Setting<Defaults[K]> };
export type SettingsPatch = Partial<Defaults>;

/** stored next to the settings, but only written by the server: when the OIDC test last succeeded */
const OIDC_TESTED_AT = 'oidcTestedAt';

/** the same primitive type as the default, so a stray env or database value can't change a setting's type */
const sameType = <T>(v: unknown, like: T): v is T => typeof v === typeof like;

function envValue(env: AuthEnv, key: SettingKey): string | boolean | undefined {
  // OIDC configured through env counts as switched on unless OIDC_ENABLED says otherwise
  if (key === 'oidcEnabled') return env.oidcEnabled ?? (env.oidcIssuerUrl ? true : undefined);
  return env[key];
}

function parseStored(json: string): unknown {
  try {
    return JSON.parse(json);
  } catch {
    return undefined;
  }
}

function storedSettings(db: DB): Map<string, unknown> {
  const rows = query<{ key: string; value: string }>(db, 'SELECT key, value FROM settings').all();
  return new Map(rows.map((r) => [r.key, parseStored(r.value)]));
}

/** builds every setting with `f`; listing the keys here makes the compiler flag a setting added to DEFAULTS */
function settingsOf(f: <K extends SettingKey>(key: K) => Setting<Defaults[K]>): AuthSettings {
  return {
    registrationEnabled: f('registrationEnabled'),
    passwordLoginEnabled: f('passwordLoginEnabled'),
    oidcEnabled: f('oidcEnabled'),
    oidcProviderName: f('oidcProviderName'),
    oidcIssuerUrl: f('oidcIssuerUrl'),
    oidcClientId: f('oidcClientId'),
    oidcClientSecret: f('oidcClientSecret'),
    oidcAutoCreate: f('oidcAutoCreate'),
    guestsEnabled: f('guestsEnabled'),
  };
}

export function resolveAuthSettings(db: DB, env: AuthEnv): AuthSettings {
  const stored = storedSettings(db);
  const resolve = <K extends SettingKey>(key: K): Setting<Defaults[K]> => {
    const fallback = DEFAULTS[key];
    const e = envValue(env, key);
    if (sameType(e, fallback)) return { value: e, source: 'env' };
    const s = stored.get(key);
    if (sameType(s, fallback)) return { value: s, source: 'db' };
    return { value: fallback, source: 'default' };
  };
  return settingsOf(resolve);
}

export function oidcActive(s: AuthSettings) {
  return s.oidcEnabled.value && !!s.oidcIssuerUrl.value && !!s.oidcClientId.value;
}

export class SettingsError extends CodedError {}

export function updateAuthSettings(db: DB, env: AuthEnv, patch: SettingsPatch): AuthSettings {
  const current = resolveAuthSettings(db, env);
  const keys = SETTING_KEYS.filter((k) => patch[k] !== undefined);
  if (keys.some((k) => current[k].source === 'env')) throw new SettingsError('setting_from_env');

  const next = settingsOf((key) => {
    const value = patch[key];
    return value === undefined ? current[key] : { value, source: 'db' };
  });
  if (current.passwordLoginEnabled.value && !next.passwordLoginEnabled.value) {
    const oidcAdmin = db
      .prepare(
        `SELECT 1 FROM users u WHERE u.is_admin = 1 AND u.deleted_at IS NULL
           AND EXISTS (SELECT 1 FROM account a WHERE a.user_id = u.id AND a.provider_id = ?)`,
      )
      .get(OIDC_PROVIDER);
    if (!oidcActive(next) || !oidcAdmin) throw new SettingsError('password_login_required');
  }

  tx(db, () => {
    for (const key of keys) storeSetting(db, key, patch[key]);
  });
  return resolveAuthSettings(db, env);
}

function storeSetting(db: DB, key: SettingKey | typeof OIDC_TESTED_AT, value: unknown) {
  db.prepare(
    'INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value',
  ).run(key, JSON.stringify(value));
}

export const markOidcTested = (db: DB, at: number) => storeSetting(db, OIDC_TESTED_AT, at);

export function oidcTestedAt(db: DB): number | null {
  const row = query<{ value: string }>(db, 'SELECT value FROM settings WHERE key = ?').get(OIDC_TESTED_AT);
  const at = row && parseStored(row.value);
  return typeof at === 'number' ? at : null;
}
