import { CodedError } from '@skat/engine';
import type { AuthEnv } from './config.ts';
import type { DB } from './db.ts';

type Source = 'env' | 'db' | 'default';
export interface Setting<T> {
  value: T;
  source: Source;
}

const DEFAULTS = {
  registrationEnabled: true,
  passwordLoginEnabled: true,
  oidcEnabled: false,
  oidcProviderName: 'SSO',
  oidcIssuerUrl: '',
  oidcClientId: '',
  oidcClientSecret: '',
  oidcAutoCreate: false,
};
export type SettingKey = keyof typeof DEFAULTS;
const SETTING_KEYS = Object.keys(DEFAULTS) as SettingKey[];
export type AuthSettings = { [K in SettingKey]: Setting<(typeof DEFAULTS)[K]> };
export type SettingsPatch = Partial<{ [K in SettingKey]: (typeof DEFAULTS)[K] }>;

function envValue(env: AuthEnv, key: SettingKey): string | boolean | undefined {
  // OIDC configured through env counts as switched on unless OIDC_ENABLED says otherwise
  if (key === 'oidcEnabled') return env.oidcEnabled ?? (env.oidcIssuerUrl ? true : undefined);
  return env[key];
}

export function resolveAuthSettings(db: DB, env: AuthEnv): AuthSettings {
  const stored = new Map(
    (db.prepare('SELECT key, value FROM settings').all() as { key: string; value: string }[]).map((r) => [
      r.key,
      JSON.parse(r.value),
    ]),
  );
  const out = {} as Record<SettingKey, Setting<unknown>>;
  for (const key of SETTING_KEYS) {
    const e = envValue(env, key);
    if (e !== undefined) out[key] = { value: e, source: 'env' };
    else if (stored.has(key)) out[key] = { value: stored.get(key), source: 'db' };
    else out[key] = { value: DEFAULTS[key], source: 'default' };
  }
  return out as AuthSettings;
}

export function oidcActive(s: AuthSettings) {
  return s.oidcEnabled.value && !!s.oidcIssuerUrl.value && !!s.oidcClientId.value;
}

export class SettingsError extends CodedError {}

export function updateAuthSettings(db: DB, env: AuthEnv, patch: SettingsPatch): AuthSettings {
  const current = resolveAuthSettings(db, env);
  for (const key of Object.keys(patch) as SettingKey[])
    if (current[key].source === 'env') throw new SettingsError('setting_from_env');

  const next = structuredClone(current) as Record<SettingKey, Setting<unknown>>;
  for (const [key, value] of Object.entries(patch) as [SettingKey, unknown][]) next[key] = { value, source: 'db' };
  if (current.passwordLoginEnabled.value && !next.passwordLoginEnabled.value) {
    const oidcAdmin = db
      .prepare(
        `SELECT 1 FROM users u WHERE u.is_admin = 1 AND u.deleted_at IS NULL AND EXISTS (SELECT 1 FROM account a WHERE a.user_id = u.id AND a.provider_id = 'oidc')`,
      )
      .get();
    if (!oidcActive(next as AuthSettings) || !oidcAdmin) throw new SettingsError('password_login_required');
  }

  for (const [key, value] of Object.entries(patch)) storeSetting(db, key, value);
  return resolveAuthSettings(db, env);
}

export function storeSetting(db: DB, key: string, value: unknown) {
  db.prepare(
    'INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value',
  ).run(key, JSON.stringify(value));
}
