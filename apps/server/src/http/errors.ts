import { type ErrorCode, type ErrorParams, CodedError, errorBody, isRecord } from '@skat/api';
import type { App } from './zod.ts';

/** HTTP status of each error a route can throw; codes not listed are a 400 */
const STATUS: Partial<Record<ErrorCode, number>> = {
  not_signed_in: 401,
  admin_only: 403,
  guest_forbidden: 403,
  must_set_password: 403,
  wrong_password: 403,
  not_found: 404,
  account_not_found: 404,
  table_not_found: 404,
  username_taken: 409,
  email_taken: 409,
  cannot_delete_self: 409,
  cannot_demote_self: 409,
  env_admin: 409,
  env_password: 409,
  last_admin: 409,
  need_login_method: 409,
  setting_from_env: 409,
  password_login_required: 409,
  rate_limited: 429,
};

export const statusOf = (code: ErrorCode) => STATUS[code] ?? 400;

/** ends the request with the code's status and `{ error, params }`; usable as an expression, e.g. `row ?? fail(…)` */
export function fail(code: ErrorCode, params?: ErrorParams): never {
  throw new CodedError(code, params);
}

export function registerErrorHandler(app: App) {
  app.setErrorHandler((err, req, reply) => {
    if (err instanceof CodedError) return reply.code(statusOf(err.code)).send(errorBody(err.code, err.params));
    if (isRecord(err) && err.code === 'FST_ERR_VALIDATION')
      return reply.code(400).send(errorBody(req.routeOptions.config.invalid ?? 'invalid_input'));
    // @fastify/rate-limit throws its plain response body; without an explicit status it would meet the 200 schema
    if (!(err instanceof Error))
      return reply.code(isRecord(err) && typeof err.statusCode === 'number' ? err.statusCode : 500).send(err);
    throw err;
  });
}
