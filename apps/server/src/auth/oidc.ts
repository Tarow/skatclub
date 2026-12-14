import {
  DELETED_MARK,
  DISPLAY_NAME_MAX,
  GUEST_MARK,
  OIDC_PROVIDER,
  USERNAME_MAX,
  USERNAME_MIN,
  USERNAME_RE,
  isRecord,
} from '@skat/api';
import { genericOAuth } from 'better-auth/plugins';
import { isEnvAdmin } from '../config.ts';
import { query } from '../db/db.ts';
import { usernameTaken } from '../db/users.ts';
import type { AuthDeps } from './betterAuth.ts';
import type { AuthSettings } from './settings.ts';

function sanitizeUsername(raw: string) {
  const s = Array.from(raw.normalize('NFC'))
    .filter((ch) => USERNAME_RE.test(ch))
    .join('')
    // leaves room for the _N suffix that makes it unique
    .slice(0, USERNAME_MAX - 4);
  return s.length >= USERNAME_MIN ? s : 'spieler';
}

function claimContains(v: unknown, wanted: string) {
  if (Array.isArray(v)) return v.includes(wanted);
  return v === wanted;
}

/** the subject claim; a string per OIDC Core, though some providers send a number */
function subjectOf(claims: Record<string, unknown>): string | undefined {
  const { sub } = claims;
  if (typeof sub === 'string') return sub;
  return typeof sub === 'number' ? String(sub) : undefined;
}

/** payload of a JWT whose signature Better Auth has already verified */
function jwtClaims(token: string): Record<string, unknown> {
  try {
    const claims: unknown = JSON.parse(Buffer.from(token.split('.')[1] ?? '', 'base64url').toString('utf8'));
    return isRecord(claims) ? claims : {};
  } catch {
    return {};
  }
}

export async function discover(issuer: string): Promise<{ issuer: string; userinfo_endpoint?: string }> {
  const res = await fetch(`${issuer.replace(/\/+$/, '')}/.well-known/openid-configuration`, {
    signal: AbortSignal.timeout(10_000),
  });
  if (!res.ok) throw new Error(`discovery failed with HTTP ${res.status}`);
  const doc: unknown = await res.json();
  if (!isRecord(doc) || typeof doc.issuer !== 'string') throw new Error('discovery document has no issuer');
  return {
    issuer: doc.issuer,
    userinfo_endpoint: typeof doc.userinfo_endpoint === 'string' ? doc.userinfo_endpoint : undefined,
  };
}

/** an OIDC login answered an invitation or changed claims: sync the admin role and the provider email */
export function afterOidcLogin(deps: AuthDeps, userId: number) {
  const { db, env } = deps;
  const sub = query<{ account_id: string }>(
    db,
    'SELECT account_id FROM account WHERE user_id = ? AND provider_id = ?',
  ).get(userId, OIDC_PROVIDER)?.account_id;
  const entry = sub ? deps.claims.get(sub) : undefined;
  if (sub) deps.claims.delete(sub);
  if (!entry) return;
  const { claims } = entry;
  if (typeof claims.email === 'string')
    db.prepare('UPDATE users SET oidc_email = ? WHERE id = ?').run(claims.email, userId);
  if (env.oidcAdminClaim && env.oidcAdminValue) {
    const username = query<{ username: string }>(db, 'SELECT username FROM users WHERE id = ?').get(userId)?.username;
    if (username === undefined) return;
    const isAdmin = isEnvAdmin(env, username) || claimContains(claims[env.oidcAdminClaim], env.oidcAdminValue);
    db.prepare('UPDATE users SET is_admin = ? WHERE id = ?').run(isAdmin ? 1 : 0, userId);
  }
}

/** the configured OpenID Connect provider as a Better Auth plugin */
export function oidcPlugin(deps: AuthDeps, settings: AuthSettings) {
  const { db, env } = deps;
  let userinfoEndpoint: Promise<string | undefined> | undefined;
  return genericOAuth({
    config: [
      {
        providerId: OIDC_PROVIDER,
        discoveryUrl: `${settings.oidcIssuerUrl.value.replace(/\/+$/, '')}/.well-known/openid-configuration`,
        clientId: settings.oidcClientId.value,
        clientSecret: settings.oidcClientSecret.value || undefined,
        scopes: env.oidcScopes.split(/\s+/).filter(Boolean),
        pkce: true,
        disableSignUp: !settings.oidcAutoCreate.value,
        // some providers (e.g. Authelia) only release groups and profile claims via userinfo
        async getUserInfo(tokens) {
          const claims = tokens.idToken ? jwtClaims(tokens.idToken) : {};
          userinfoEndpoint ??= discover(settings.oidcIssuerUrl.value).then(
            (d) => d.userinfo_endpoint,
            () => undefined,
          );
          const endpoint = await userinfoEndpoint;
          if (endpoint && tokens.accessToken) {
            const res = await fetch(endpoint, { headers: { authorization: `Bearer ${tokens.accessToken}` } });
            const info: unknown = res.ok ? await res.json() : undefined;
            if (isRecord(info)) {
              if (info.sub === undefined || subjectOf(info) === subjectOf(claims)) Object.assign(claims, info);
            }
          }
          const sub = subjectOf(claims);
          if (sub === undefined) return null;
          deps.claims.set(sub, { claims, at: Date.now() });
          // Better Auth wants an address on every login; a linked identity is found by its subject anyway
          const linkedEmail = query<{ email: string }>(
            db,
            `SELECT u.email FROM account a JOIN users u ON u.id = a.user_id
                   WHERE a.provider_id = ? AND a.account_id = ?`,
          ).get(OIDC_PROVIDER, sub)?.email;
          return {
            ...claims,
            id: sub,
            sub,
            email: typeof claims.email === 'string' ? claims.email.trim().toLowerCase() : linkedEmail,
            emailVerified: claims.email_verified === true || claims.email_verified === 'true',
            name: typeof claims.name === 'string' ? claims.name : undefined,
          };
        },
        mapProfileToUser(profile) {
          const claimed = profile[env.oidcUsernameClaim];
          const email = typeof profile.email === 'string' ? profile.email : '';
          const base = sanitizeUsername(typeof claimed === 'string' ? claimed : email.split('@')[0]!);
          let name = base;
          for (let n = 2; usernameTaken(db, name); n++) name = `${base}_${n}`;
          const displayName =
            [profile.name, profile.given_name, name]
              .map((v) =>
                typeof v === 'string' ? v.replaceAll(DELETED_MARK, '').replaceAll(GUEST_MARK, '').trim() : '',
              )
              .find(Boolean) ?? name;
          return { username: name, name: displayName.slice(0, DISPLAY_NAME_MAX) };
        },
      },
    ],
  });
}
