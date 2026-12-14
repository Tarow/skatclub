import { NodeSqliteDialect } from '@better-auth/kysely-adapter/node-sqlite-dialect';
import {
  type AuthRedirectError,
  type ErrorCode,
  OIDC_PROVIDER,
  PASSWORD_MAX,
  PASSWORD_MIN,
  USERNAME_MAX,
  USERNAME_MIN,
  USERNAME_RE,
  isRecord,
  guestSignIn,
  registration,
} from '@skat/api';
import { betterAuth } from 'better-auth';
import { APIError, createAuthMiddleware, getSessionFromCtx } from 'better-auth/api';
import { anonymous, username } from 'better-auth/plugins';
import type { AuthEnv } from '../config.ts';
import { type DB, query, tx } from '../db/db.ts';
import { CREDENTIAL_PROVIDER, emailTaken, usernameTaken } from '../db/users.ts';
import { RATE_LIMITS } from '../http/rateLimits.ts';
import { GUEST_SESSION_MS, guestEmail, guestUsername, isGuest } from './guests.ts';
import { afterOidcLogin, oidcPlugin } from './oidc.ts';
import { type AuthSettings, oidcActive } from './settings.ts';

const SESSION_MS = 30 * 24 * 3600 * 1000;
export const AUTH_BASE_PATH = '/api/auth';
/** the Better Auth endpoints the app uses, as Better Auth names them below AUTH_BASE_PATH */
export const AUTH_ENDPOINT = {
  signUp: '/sign-up/email',
  signIn: '/sign-in/username',
  guestSignIn: '/sign-in/anonymous',
  socialSignIn: '/sign-in/social',
  linkSocial: '/link-social',
  callback: '/callback/:id',
  signOut: '/sign-out',
} as const;
export const OIDC_CALLBACK_PATH = `${AUTH_BASE_PATH}/callback/${OIDC_PROVIDER}`;
/** set by the Fastify mount from the trusted request address, so clients can't spoof it */
export const CLIENT_IP_HEADER = 'x-skat-client-ip';
const CLAIMS_TTL_MS = 60_000;

export interface AuthDeps {
  db: DB;
  env: AuthEnv;
  settings(): AuthSettings;
  /** provider claims of the latest OIDC logins by subject, read once by the callback hook */
  claims: Map<string, { claims: Record<string, unknown>; at: number }>;
  /** a guest signed in to an account in the same browser: the guest is done */
  guestReplaced(userId: number): void;
}

const err = (status: ConstructorParameters<typeof APIError>[0], code: ErrorCode | AuthRedirectError) =>
  new APIError(status, { code, message: code });

export function createAuth(deps: AuthDeps) {
  const { db, env } = deps;
  const settings = deps.settings();
  const now = Date.now();
  for (const [k, v] of deps.claims) if (now - v.at > CLAIMS_TTL_MS) deps.claims.delete(k);

  const oidc = oidcActive(settings) ? [oidcPlugin(deps, settings)] : [];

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
      minPasswordLength: PASSWORD_MIN,
      maxPasswordLength: PASSWORD_MAX,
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
        [AUTH_ENDPOINT.signIn]: false,
        [AUTH_ENDPOINT.signUp]: false,
        [AUTH_ENDPOINT.guestSignIn]: false,
        [AUTH_ENDPOINT.socialSignIn]: RATE_LIMITS.socialSignIn,
      },
    },
    advanced: {
      cookiePrefix: 'skat',
      useSecureCookies: env.publicUrl?.startsWith('https:'),
      ipAddress: { ipAddressHeaders: [CLIENT_IP_HEADER] },
      database: { generateId: 'serial' },
    },
    plugins: [
      username({
        minUsernameLength: USERNAME_MIN,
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
        if (ctx.path === AUTH_ENDPOINT.signUp) {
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
        if (ctx.path === AUTH_ENDPOINT.guestSignIn) {
          if (!s.guestsEnabled.value) throw err('FORBIDDEN', 'guests_disabled');
          const p = guestSignIn.strict().safeParse(ctx.body);
          if (!p.success) throw err('BAD_REQUEST', 'invalid_input');
          return { context: { body: p.data } };
        }
        if (ctx.path === AUTH_ENDPOINT.signIn && !s.passwordLoginEnabled.value)
          throw err('FORBIDDEN', 'password_login_disabled');
        if (ctx.path === AUTH_ENDPOINT.linkSocial) {
          // a guest has no account to link a provider identity to
          const session = await getSessionFromCtx(ctx);
          if (session && isGuest(db, Number(session.user.id))) throw err('FORBIDDEN', 'guest_forbidden');
        }
        if (ctx.path === AUTH_ENDPOINT.socialSignIn || ctx.path === AUTH_ENDPOINT.linkSocial) {
          const body: unknown = ctx.body;
          const provider = isRecord(body) ? body.provider : undefined;
          if (!oidcActive(s) || provider !== OIDC_PROVIDER) throw err('FORBIDDEN', 'not_found');
        }
      }),
      after: createAuthMiddleware(async (ctx) => {
        if (ctx.path === AUTH_ENDPOINT.signUp && ctx.context.newSession) {
          const id = Number(ctx.context.newSession.user.id);
          db.prepare('UPDATE users SET password_changed_at = ? WHERE id = ?').run(Date.now(), id);
          return;
        }
        if (ctx.path !== AUTH_ENDPOINT.callback) return;
        const userId = ctx.context.newSession?.user.id ?? (await getSessionFromCtx(ctx))?.user.id;
        if (userId === undefined) return;
        const id = Number(userId);
        afterOidcLogin(deps, id);
        // an invitation answered through the provider: the admin-known one-time password must not stay valid
        const pending = query<{ m: number }>(db, 'SELECT must_change_password AS m FROM users WHERE id = ?').get(id);
        if (ctx.context.newSession && pending?.m)
          tx(db, () => {
            db.prepare('DELETE FROM account WHERE user_id = ? AND provider_id = ?').run(id, CREDENTIAL_PROVIDER);
            db.prepare('UPDATE users SET must_change_password = 0, password_changed_at = NULL WHERE id = ?').run(id);
          });
      }),
    },
    databaseHooks: {
      user: {
        create: {
          before: async (user, ctx) => {
            // accounts created through the provider need an address it vouches for
            if (ctx?.path === AUTH_ENDPOINT.callback && !user.emailVerified) throw err('FORBIDDEN', 'no_email');
            if (ctx?.path === AUTH_ENDPOINT.guestSignIn) return { data: { ...user, username: guestUsername() } };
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
