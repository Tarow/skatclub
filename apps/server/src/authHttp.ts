import { type AuthRedirectError, type ErrorCode, errorBody, isErrorCode, isRecord } from '@skat/api';
import { fromNodeHeaders } from 'better-auth/node';
import type { FastifyReply, FastifyRequest } from 'fastify';
import { type Auth, AUTH_BASE_PATH, OIDC_CALLBACK_PATH, emailTaken, usernameTaken } from './auth.ts';
import type { DB } from './db.ts';
import type { App } from './zod.ts';

/** the Better Auth endpoints the web app uses; everything else it ships stays unreachable over HTTP */
const SIGN_UP = `${AUTH_BASE_PATH}/sign-up/email`;
const SIGN_IN = `${AUTH_BASE_PATH}/sign-in/username`;
const SIGN_OUT = `${AUTH_BASE_PATH}/sign-out`;
const GUEST = `${AUTH_BASE_PATH}/sign-in/anonymous`;
const ALLOWED = new Set([
  SIGN_UP,
  SIGN_IN,
  GUEST,
  `${AUTH_BASE_PATH}/sign-in/social`,
  `${AUTH_BASE_PATH}/link-social`,
  OIDC_CALLBACK_PATH,
  SIGN_OUT,
]);

const BA_CODES = new Map<unknown, ErrorCode>([
  ['INVALID_USERNAME_OR_PASSWORD', 'wrong_credentials'],
  ['USERNAME_IS_ALREADY_TAKEN', 'username_taken'],
  ['USER_ALREADY_EXISTS', 'email_taken'],
  ['USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL', 'email_taken'],
]);

/** Better Auth's JSON errors in this app's `{ error, params }` shape, with codes the web app can translate */
function errorCode(path: string, status: number, code: unknown): ErrorCode {
  if (isErrorCode(code)) return code;
  const mapped = BA_CODES.get(code);
  if (mapped) return mapped;
  if (status === 429) return 'rate_limited';
  if (status === 401) return path === SIGN_IN ? 'wrong_credentials' : 'not_signed_in';
  if (status >= 500) return 'server_error';
  // e.g. Better Auth's origin check, which a same-origin browser request always passes
  if (status === 403) return 'invalid_input';
  if (path === SIGN_IN) return 'wrong_credentials';
  if (path === SIGN_UP) return 'invalid_registration';
  return 'invalid_input';
}

/** OAuth redirect errors as the codes the web app reads from `?authError=` */
function authErrorCode(raw: string): AuthRedirectError {
  const e = raw.trim().toLowerCase().replaceAll(' ', '_');
  if (e === 'signup_disabled') return 'no_account';
  if (e === 'account_not_linked') return 'conflict';
  if (e === 'email_not_found' || e === 'no_email' || e === 'email_not_verified') return 'no_email';
  if (e === 'account_already_linked_to_different_user') return 'taken';
  if (e === 'access_denied') return 'denied';
  if (e.includes('state') || e === 'please_restart_the_process') return 'expired';
  return 'provider';
}

/** keeps redirects same-origin relative and moves OAuth errors into the hash route the web app reads */
function rewriteLocation(location: string, origin: string): string {
  const url = new URL(location, origin);
  const [hashPath = '', hashQuery = ''] = url.hash.split('?');
  const error = url.searchParams.get('error') ?? new URLSearchParams(hashQuery).get('error');
  if (url.origin !== origin) return url.href;
  if (error === null) return url.pathname + url.search + url.hash;
  return `${url.pathname}${hashPath || '#/'}?authError=${encodeURIComponent(authErrorCode(error))}`;
}

function parseBody(body: unknown): Record<string, unknown> {
  try {
    const v: unknown = Buffer.isBuffer(body) ? JSON.parse(body.toString('utf8')) : undefined;
    return isRecord(v) ? v : {};
  } catch {
    return {};
  }
}

/** onSignedOut receives the raw token and user of a session that just signed out, so its sockets can be closed */
export function registerAuthHandler(
  app: App,
  db: DB,
  getAuth: () => Auth,
  onSignedOut: (token: string, userId: number) => void,
) {
  app.register(async (scope) => {
    // Better Auth parses bodies itself, so pass them through untouched
    scope.removeAllContentTypeParsers();
    scope.addContentTypeParser('*', { parseAs: 'buffer' }, (_req, body, done) => done(null, body));

    const handler = async (req: FastifyRequest, reply: FastifyReply) => {
      const origin = `${req.protocol}://${req.host}`;
      const url = new URL(req.url, origin);
      if (!ALLOWED.has(url.pathname)) return reply.code(404).send(errorBody('not_found'));
      const headers = fromNodeHeaders(req.headers);
      headers.set('x-skat-client-ip', req.ip);
      const body = req.method === 'GET' || !Buffer.isBuffer(req.body) ? undefined : new Uint8Array(req.body);
      const signingOut = url.pathname === SIGN_OUT ? await getAuth().api.getSession({ headers }) : null;
      const res = await getAuth().handler(new Request(url, { method: req.method, headers, body }));
      if (signingOut && res.ok) onSignedOut(signingOut.session.token, Number(signingOut.user.id));

      reply.code(res.status);
      for (const [k, v] of res.headers)
        if (!['set-cookie', 'location', 'content-length', 'content-type'].includes(k)) reply.header(k, v);
      const cookies = res.headers.getSetCookie();
      if (cookies.length) reply.header('set-cookie', cookies);
      const location = res.headers.get('location');
      if (location) reply.header('location', rewriteLocation(location, origin));

      const text = await res.text();
      let data: unknown;
      try {
        data = text ? JSON.parse(text) : undefined;
      } catch {
        return reply.type(res.headers.get('content-type') ?? 'text/plain').send(text);
      }
      if (!res.ok && !location) {
        const code = isRecord(data) ? data.code : undefined;
        // a concurrent registration took the name or address between the hook's check and the insert
        if (code === 'FAILED_TO_CREATE_USER' && url.pathname === SIGN_UP) {
          const b = parseBody(req.body);
          if (typeof b.username === 'string' && usernameTaken(db, b.username.trim()))
            return reply.code(409).send(errorBody('username_taken'));
          if (typeof b.email === 'string' && emailTaken(db, b.email.trim().toLowerCase()))
            return reply.code(409).send(errorBody('email_taken'));
        }
        return reply.send(errorBody(errorCode(url.pathname, res.status, code)));
      }
      if (isRecord(data)) {
        // the session token is only for the httpOnly cookie; scripts never need to see it
        const { token: _token, ...rest } = data;
        if (rest.redirect && typeof rest.url === 'string') rest.url = rewriteLocation(rest.url, origin);
        return reply.send(rest);
      }
      return reply.send(data ?? null);
    };

    // keyed by address and account name, so guessing one account's password does not lock out a club behind one NAT
    const loginKey = (req: FastifyRequest) => {
      const name = parseBody(req.body).username;
      return `${req.ip}|${typeof name === 'string' ? name.trim().toLowerCase() : ''}`;
    };
    const limited = (rateLimit: object) => ({ config: { rateLimit }, handler });
    scope.post(SIGN_IN, limited({ max: 10, timeWindow: '15 minutes', hook: 'preHandler', keyGenerator: loginKey }));
    scope.post(SIGN_UP, limited({ max: 20, timeWindow: '1 hour' }));
    // every guest is a new users row
    scope.post(GUEST, limited({ max: 20, timeWindow: '1 hour' }));
    scope.route({ method: ['GET', 'POST'], url: `${AUTH_BASE_PATH}/*`, handler });
  });
}
