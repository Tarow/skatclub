export interface AuthEnv {
  publicUrl?: string;
  registrationEnabled?: boolean;
  passwordLoginEnabled?: boolean;
  adminUsername?: string;
  adminPassword?: string;
  adminEmail?: string;
  oidcEnabled?: boolean;
  oidcIssuerUrl?: string;
  oidcClientId?: string;
  oidcClientSecret?: string;
  oidcProviderName?: string;
  oidcAutoCreate?: boolean;
  oidcUsernameClaim: string;
  oidcAdminClaim?: string;
  oidcAdminValue?: string;
  oidcScopes: string;
}

export const DEFAULT_AUTH_ENV: AuthEnv = {
  oidcUsernameClaim: 'preferred_username',
  oidcScopes: 'openid profile email groups',
};

const str = (v: string | undefined) => (v?.trim() ? v.trim() : undefined);

function bool(name: string, v: string | undefined): boolean | undefined {
  const s = str(v)?.toLowerCase();
  if (s === undefined) return undefined;
  if (['1', 'true', 'yes', 'on'].includes(s)) return true;
  if (['0', 'false', 'no', 'off'].includes(s)) return false;
  throw new Error(`${name} must be true or false, got "${v}"`);
}

export function loadAuthEnv(env: Record<string, string | undefined>): AuthEnv {
  return {
    publicUrl: str(env.PUBLIC_URL)?.replace(/\/+$/, ''),
    registrationEnabled: bool('REGISTRATION_ENABLED', env.REGISTRATION_ENABLED),
    passwordLoginEnabled: bool('PASSWORD_LOGIN_ENABLED', env.PASSWORD_LOGIN_ENABLED),
    adminUsername: str(env.ADMIN_USERNAME),
    adminPassword: env.ADMIN_PASSWORD || undefined,
    adminEmail: str(env.ADMIN_EMAIL)?.toLowerCase(),
    oidcEnabled: bool('OIDC_ENABLED', env.OIDC_ENABLED),
    oidcIssuerUrl: str(env.OIDC_ISSUER_URL),
    oidcClientId: str(env.OIDC_CLIENT_ID),
    oidcClientSecret: env.OIDC_CLIENT_SECRET || undefined,
    oidcProviderName: str(env.OIDC_PROVIDER_NAME),
    oidcAutoCreate: bool('OIDC_AUTO_CREATE', env.OIDC_AUTO_CREATE),
    oidcUsernameClaim: str(env.OIDC_USERNAME_CLAIM) ?? DEFAULT_AUTH_ENV.oidcUsernameClaim,
    oidcAdminClaim: str(env.OIDC_ADMIN_CLAIM),
    oidcAdminValue: str(env.OIDC_ADMIN_VALUE),
    oidcScopes: str(env.OIDC_SCOPES) ?? DEFAULT_AUTH_ENV.oidcScopes,
  };
}

export const isEnvAdmin = (env: AuthEnv, username: string) =>
  !!env.adminUsername && username.toLowerCase() === env.adminUsername.toLowerCase();

/** TRUST_PROXY: true/false, a hop count, or comma-separated trusted addresses/CIDRs */
export type TrustProxy = boolean | string | ((addr: string, hop: number) => boolean);

export function parseTrustProxy(v: string | undefined): TrustProxy {
  const s = str(v);
  if (s === undefined) return false;
  if (/^\d+$/.test(s)) {
    const hops = Number(s);
    return (_addr, hop) => hop < hops;
  }
  if (/^(true|yes|on)$/i.test(s)) return true;
  if (/^(false|no|off)$/i.test(s)) return false;
  return s;
}
