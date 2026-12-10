import { randomInt } from 'node:crypto';
import { NodeSqliteDialect } from '@better-auth/kysely-adapter/node-sqlite-dialect';
import {
  type AuthRedirectError,
  type ErrorCode,
  DELETED_MARK,
  DISPLAY_NAME_MAX,
  GUEST_MARK,
  OIDC_PROVIDER,
  USERNAME_MAX,
  USERNAME_RE,
  isRecord,
  guestSignIn,
  registration,
} from '@skat/api';
import { betterAuth } from 'better-auth';
import { APIError, createAuthMiddleware, getSessionFromCtx } from 'better-auth/api';
import { hashPassword, verifyPassword } from 'better-auth/crypto';
import { anonymous, genericOAuth, username } from 'better-auth/plugins';
import { type AuthEnv, isEnvAdmin } from './config.ts';
import { type DB, query } from './db.ts';
import { GUEST_SESSION_MS, guestEmail, guestUsername, isGuest } from './guests.ts';
import { type AuthSettings, oidcActive } from './settings.ts';

export { verifyPassword };

const SESSION_MS = 30 * 24 * 3600 * 1000;
/** Better Auth provider id of password logins */
export const CREDENTIAL_PROVIDER = 'credential';
export const AUTH_BASE_PATH = '/api/auth';
export const OIDC_CALLBACK_PATH = `${AUTH_BASE_PATH}/callback/${OIDC_PROVIDER}`;
const CLAIMS_TTL_MS = 60_000;

/** SQL for the name shown in games and stats; deleted accounts and guests keep their history under a marked name */
export const nameSql = (alias: string) =>
  `CASE WHEN ${alias}.is_anonymous = 1 THEN ${alias}.display_name || '${GUEST_MARK}'
     WHEN ${alias}.deleted_at IS NULL THEN ${alias}.display_name ELSE ${alias}.display_name || '${DELETED_MARK}' END`;

/** the name a signed-in user gets at a table, the same nameSql yields */
export const seatName = (u: Pick<User, 'displayName' | 'isGuest'>) =>
  u.isGuest ? `${u.displayName}${GUEST_MARK}` : u.displayName;

export interface User {
  id: number;
  username: string;
  displayName: string;
  isAdmin: boolean;
  isGuest: boolean;
  mustChangePassword: boolean;
  /** the raw session token, as stored in the session table */
  sessionToken: string;
}

export interface AuthDeps {
  db: DB;
  env: AuthEnv;
  settings(): AuthSettings;
  /** provider claims of the latest OIDC logins by subject, read once by the callback hook */
  claims: Map<string, { claims: Record<string, unknown>; at: number }>;
  /** a guest signed in to an account in the same browser: the guest is done */
  guestReplaced(userId: number): void;
}

const GUEST_SIGN_IN = '/sign-in/anonymous';

const iso = (ms = Date.now()) => new Date(ms).toISOString();

const err = (status: ConstructorParameters<typeof APIError>[0], code: ErrorCode | AuthRedirectError) =>
  new APIError(status, { code, message: code });

export const usernameTaken = (db: DB, name: string) => !!db.prepare('SELECT 1 FROM users WHERE username = ?').get(name);

export const emailTaken = (db: DB, email: string, exceptId?: number) =>
  !!db.prepare('SELECT 1 FROM users WHERE email = ? AND id IS NOT ?').get(email, exceptId ?? null);

export const passwordHash = (db: DB, userId: number) =>
  query<{ password: string | null }>(db, 'SELECT password FROM account WHERE user_id = ? AND provider_id = ?').get(
    userId,
    CREDENTIAL_PROVIDER,
  )?.password ?? null;

/** sets a password; a one-time password must be replaced at the next login */
export async function setPassword(db: DB, userId: number, password: string, oneTime = false) {
  const hash = await hashPassword(password);
  const now = iso();
  const updated = db
    .prepare('UPDATE account SET password = ?, updated_at = ? WHERE user_id = ? AND provider_id = ?')
    .run(hash, now, userId, CREDENTIAL_PROVIDER);
  if (!updated.changes)
    db.prepare(
      `INSERT INTO account (account_id, provider_id, user_id, password, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?)`,
    ).run(String(userId), CREDENTIAL_PROVIDER, userId, hash, now, now);
  db.prepare('UPDATE users SET password_changed_at = ?, must_change_password = ? WHERE id = ?').run(
    oneTime ? null : Date.now(),
    oneTime ? 1 : 0,
    userId,
  );
}

export function insertUser(
  db: DB,
  u: { username: string; displayName: string; email: string; isAdmin?: boolean; locale?: string | null },
): number {
  const now = iso();
  const res = db
    .prepare(
      `INSERT INTO users (username, display_name, email, email_verified, is_admin, locale, created_at, updated_at)
       VALUES (?, ?, ?, 0, ?, ?, ?, ?)`,
    )
    .run(u.username, u.displayName, u.email, u.isAdmin ? 1 : 0, u.locale ?? null, now, now);
  return Number(res.lastInsertRowid);
}

/** ends all sessions of a user, optionally sparing one */
export function deleteUserSessions(db: DB, userId: number, keepToken?: string) {
  db.prepare('DELETE FROM session WHERE user_id = ? AND token IS NOT ?').run(userId, keepToken ?? null);
}

/** synchronous check for open sockets: the session still exists, is unexpired and its account undeleted */
export const sessionValid = (db: DB, token: string) =>
  !!db
    .prepare(
      `SELECT 1 FROM session s JOIN users u ON u.id = s.user_id
       WHERE s.token = ? AND s.expires_at > ? AND u.deleted_at IS NULL`,
    )
    .get(token, iso());

const OTP_ALPHABET = 'abcdefghjkmnpqrstuvwxyz23456789';
export function generateOneTimePassword(): string {
  const group = () => Array.from({ length: 4 }, () => OTP_ALPHABET[randomInt(OTP_ALPHABET.length)]).join('');
  return `${group()}-${group()}-${group()}`;
}

/** Creates the env admin if missing; otherwise forces the admin role and the env password. */
export async function ensureEnvAdmin(db: DB, username: string, password: string, email?: string) {
  if (!USERNAME_RE.test(username) || username.length > USERNAME_MAX)
    throw new Error(`ADMIN_USERNAME "${username}" is invalid`);
  const row = query<{ id: number }>(db, 'SELECT id FROM users WHERE username = ? AND deleted_at IS NULL').get(username);
  if (email) {
    const owner = query<{ id: number }>(db, 'SELECT id FROM users WHERE email = ?').get(email);
    if (owner && owner.id !== row?.id) throw new Error(`ADMIN_EMAIL "${email}" already belongs to another account`);
  }
  if (!row) {
    const id = insertUser(db, {
      username,
      displayName: username,
      email: email ?? `${username.toLowerCase()}@localhost`,
      isAdmin: true,
    });
    await setPassword(db, id, password);
    return;
  }
  db.prepare('UPDATE users SET is_admin = 1 WHERE id = ?').run(row.id);
  if (email) db.prepare('UPDATE users SET email = ? WHERE id = ?').run(email, row.id);
  const hash = passwordHash(db, row.id);
  if (!hash || !(await verifyPassword({ hash, password }))) {
    await setPassword(db, row.id, password);
    deleteUserSessions(db, row.id);
  }
}

function sanitizeUsername(raw: string) {
  const s = Array.from(raw.normalize('NFC'))
    .filter((ch) => USERNAME_RE.test(ch))
    .join('')
    // leaves room for the _N suffix that makes it unique
    .slice(0, USERNAME_MAX - 4);
  return s.length >= 2 ? s : 'spieler';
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
function afterOidcLogin(deps: AuthDeps, userId: number) {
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

export function createAuth(deps: AuthDeps) {
  const { db, env } = deps;
  const settings = deps.settings();
  const now = Date.now();
  for (const [k, v] of deps.claims) if (now - v.at > CLAIMS_TTL_MS) deps.claims.delete(k);

  let userinfoEndpoint: Promise<string | undefined> | undefined;
  const oidc = oidcActive(settings)
    ? [
        genericOAuth({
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
        }),
      ]
    : [];

  return betterAuth({
    appName: 'Skatclub',
    basePath: AUTH_BASE_PATH,
    baseURL: env.publicUrl,
    secret: env.authSecret,
    // One connection shared with the game, and no Better Auth transactions: its transactions would hold the write
    // lock across awaits, and a synchronous game write meanwhile would block the event loop until SQLITE_BUSY.
    // Without them every statement commits on its own, so nothing can interleave with the game's tx().
    database: { dialect: new NodeSqliteDialect({ database: db }), type: 'sqlite', transaction: false },
    telemetry: { enabled: false },
    trustedOrigins: env.publicUrl ? [env.publicUrl] : undefined,
    emailAndPassword: {
      enabled: true,
      requireEmailVerification: false,
      minPasswordLength: 8,
      maxPasswordLength: 200,
    },
    user: {
      modelName: 'users',
      fields: {
        name: 'display_name',
        emailVerified: 'email_verified',
        createdAt: 'created_at',
        updatedAt: 'updated_at',
      },
      additionalFields: {
        locale: { type: 'string', required: false, input: true },
        isAdmin: { type: 'boolean', fieldName: 'is_admin', required: false, input: false, defaultValue: false },
        mustChangePassword: {
          type: 'boolean',
          fieldName: 'must_change_password',
          required: false,
          input: false,
          defaultValue: false,
        },
        passwordChangedAt: { type: 'number', fieldName: 'password_changed_at', required: false, input: false },
        oidcEmail: { type: 'string', fieldName: 'oidc_email', required: false, input: false },
        lastLoginAt: { type: 'number', fieldName: 'last_login_at', required: false, input: false },
        deletedAt: { type: 'number', fieldName: 'deleted_at', required: false, input: false },
      },
    },
    session: {
      expiresIn: SESSION_MS / 1000,
      // a fixed lifetime as before: no refresh writes on every request
      disableSessionRefresh: true,
      fields: {
        expiresAt: 'expires_at',
        createdAt: 'created_at',
        updatedAt: 'updated_at',
        ipAddress: 'ip_address',
        userAgent: 'user_agent',
        userId: 'user_id',
      },
    },
    account: {
      encryptOAuthTokens: true,
      accountLinking: {
        enabled: true,
        // no email is sent, so no address is ever verified locally: OIDC identities are only linked explicitly
        disableImplicitLinking: true,
        // explicit links from a signed-in session may use any provider address
        trustedProviders: [OIDC_PROVIDER],
        allowDifferentEmails: true,
      },
      fields: {
        accountId: 'account_id',
        providerId: 'provider_id',
        userId: 'user_id',
        accessToken: 'access_token',
        refreshToken: 'refresh_token',
        idToken: 'id_token',
        accessTokenExpiresAt: 'access_token_expires_at',
        refreshTokenExpiresAt: 'refresh_token_expires_at',
        createdAt: 'created_at',
        updatedAt: 'updated_at',
      },
    },
    verification: {
      fields: { expiresAt: 'expires_at', createdAt: 'created_at', updatedAt: 'updated_at' },
    },
    rateLimit: {
      enabled: true,
      storage: 'database',
      modelName: 'rate_limit',
      fields: { lastRequest: 'last_request' },
      // these three are limited by the Fastify mount instead, keyed by address (and account name for logins)
      customRules: {
        '/sign-in/username': false,
        '/sign-up/email': false,
        '/sign-in/anonymous': false,
        // the default of 3 per 10 s per address is too tight for a club signing in behind one NAT
        '/sign-in/social': { window: 60, max: 30 },
      },
    },
    advanced: {
      cookiePrefix: 'skat',
      useSecureCookies: env.publicUrl?.startsWith('https:'),
      // set by the Fastify mount from the trusted request address, so clients can't spoof it
      ipAddress: { ipAddressHeaders: ['x-skat-client-ip'] },
      database: { generateId: 'serial' },
    },
    plugins: [
      username({
        minUsernameLength: 2,
        maxUsernameLength: USERNAME_MAX,
        usernameValidator: (u) => USERNAME_RE.test(u),
        usernameNormalization: false,
        displayUsername: false,
      }),
      anonymous({
        schema: { user: { fields: { isAnonymous: 'is_anonymous' } } },
        // the before hook has validated the body
        generateName: (ctx) => ctx.body.name,
        generateRandomEmail: guestEmail,
        // hands keep referencing the guest, so it is retired instead
        disableDeleteAnonymousUser: true,
        onLinkAccount: async ({ anonymousUser }) => deps.guestReplaced(Number(anonymousUser.user.id)),
      }),
      ...oidc,
    ],
    hooks: {
      before: createAuthMiddleware(async (ctx) => {
        const s = deps.settings();
        if (ctx.path === '/sign-up/email') {
          if (!s.registrationEnabled.value || !s.passwordLoginEnabled.value)
            throw err('FORBIDDEN', 'registration_closed');
          const body: unknown = ctx.body;
          if (!isRecord(body)) throw err('BAD_REQUEST', 'invalid_registration');
          const extra = Object.keys(body).filter(
            (k) => !['username', 'email', 'password', 'locale', 'name'].includes(k),
          );
          const p = registration.safeParse(body);
          if (!p.success || extra.length) throw err('BAD_REQUEST', 'invalid_registration');
          if (usernameTaken(db, p.data.username)) throw err('CONFLICT', 'username_taken');
          if (emailTaken(db, p.data.email)) throw err('CONFLICT', 'email_taken');
          return { context: { body: { ...p.data, name: p.data.username } } };
        }
        if (ctx.path === GUEST_SIGN_IN) {
          if (!s.guestsEnabled.value) throw err('FORBIDDEN', 'guests_disabled');
          const p = guestSignIn.strict().safeParse(ctx.body);
          if (!p.success) throw err('BAD_REQUEST', 'invalid_input');
          return { context: { body: p.data } };
        }
        if (ctx.path === '/sign-in/username' && !s.passwordLoginEnabled.value)
          throw err('FORBIDDEN', 'password_login_disabled');
        if (ctx.path === '/link-social') {
          // a guest has no account to link a provider identity to
          const session = await getSessionFromCtx(ctx);
          if (session && isGuest(db, Number(session.user.id))) throw err('FORBIDDEN', 'guest_forbidden');
        }
        if (ctx.path === '/sign-in/social' || ctx.path === '/link-social') {
          const body: unknown = ctx.body;
          const provider = isRecord(body) ? body.provider : undefined;
          if (!oidcActive(s) || provider !== OIDC_PROVIDER) throw err('FORBIDDEN', 'not_found');
        }
      }),
      after: createAuthMiddleware(async (ctx) => {
        if (ctx.path === '/sign-up/email' && ctx.context.newSession) {
          const id = Number(ctx.context.newSession.user.id);
          db.prepare('UPDATE users SET password_changed_at = ? WHERE id = ?').run(Date.now(), id);
          return;
        }
        if (ctx.path !== '/callback/:id') return;
        const userId = ctx.context.newSession?.user.id ?? (await getSessionFromCtx(ctx))?.user.id;
        if (userId === undefined) return;
        const id = Number(userId);
        afterOidcLogin(deps, id);
        // an invitation answered through the provider: the admin-known one-time password must not stay valid
        const pending = query<{ m: number }>(db, 'SELECT must_change_password AS m FROM users WHERE id = ?').get(id);
        if (ctx.context.newSession && pending?.m) {
          db.prepare('DELETE FROM account WHERE user_id = ? AND provider_id = ?').run(id, CREDENTIAL_PROVIDER);
          db.prepare('UPDATE users SET must_change_password = 0, password_changed_at = NULL WHERE id = ?').run(id);
        }
      }),
    },
    databaseHooks: {
      user: {
        create: {
          before: async (user, ctx) => {
            // accounts created through the provider need an address it vouches for
            if (ctx?.path === '/callback/:id' && !user.emailVerified) throw err('FORBIDDEN', 'no_email');
            if (ctx?.path === GUEST_SIGN_IN) return { data: { ...user, username: guestUsername() } };
          },
        },
      },
      session: {
        create: {
          before: async (session) => {
            if (isGuest(db, Number(session.userId)))
              return { data: { ...session, expiresAt: new Date(Date.now() + GUEST_SESSION_MS) } };
          },
          after: async (session) => {
            db.prepare('UPDATE users SET last_login_at = ? WHERE id = ?').run(Date.now(), Number(session.userId));
          },
        },
      },
    },
  });
}

export type Auth = ReturnType<typeof createAuth>;
