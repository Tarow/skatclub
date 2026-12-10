import { RULE_ERROR_CODES } from '@skat/engine';

/** Every error the server can report. The web app turns each code into text in the user's language. */
export const ERROR_CODES = [
  ...RULE_ERROR_CODES,
  // table
  'table_not_found',
  'not_joined',
  'leave_while_playing',
  'not_member',
  'host_only_start',
  'game_running',
  'game_not_done',
  'host_only_abort',
  'no_game_running',
  'need_three_players',
  'host_only_archive',
  'table_archived',
  'not_playing_this_round',
  'invalid_message',
  'server_error',
  // http
  'rate_limited',
  'not_signed_in',
  'must_set_password',
  'admin_only',
  'not_found',
  'invalid_input',
  'registration_closed',
  'invalid_registration',
  'username_taken',
  'email_taken',
  'password_login_disabled',
  'wrong_credentials',
  'invalid_profile',
  'password_too_short',
  'wrong_password',
  'need_login_method',
  'invalid_new_account',
  'account_not_found',
  'cannot_demote_self',
  'env_admin',
  'last_admin',
  'env_password',
  'confirm_username',
  'cannot_delete_self',
  'setting_from_env',
  'password_login_required',
  'oidc_missing_config',
  'oidc_test_failed',
  // guests
  'guests_disabled',
  'guest_forbidden',
  'invite_required',
] as const;

export type ErrorCode = (typeof ERROR_CODES)[number];

const ERROR_CODE_SET: ReadonlySet<unknown> = new Set(ERROR_CODES);
export const isErrorCode = (v: unknown): v is ErrorCode => ERROR_CODE_SET.has(v);

/** why an OIDC redirect failed; the server puts it in `?authError=` of the hash route the web app returns to */
export const AUTH_REDIRECT_ERRORS = [
  'no_account',
  'conflict',
  'no_email',
  'taken',
  'expired',
  'denied',
  'provider',
] as const;
export type AuthRedirectError = (typeof AUTH_REDIRECT_ERRORS)[number];
const AUTH_REDIRECT_ERROR_SET: ReadonlySet<unknown> = new Set(AUTH_REDIRECT_ERRORS);
export const isAuthRedirectError = (v: unknown): v is AuthRedirectError => AUTH_REDIRECT_ERROR_SET.has(v);
export type ErrorParams = Record<string, string | number>;

export class CodedError extends Error {
  constructor(
    readonly code: ErrorCode,
    readonly params?: ErrorParams,
  ) {
    super(code);
  }
}

export const errorBody = (code: ErrorCode, params?: ErrorParams) =>
  params ? { error: code, params } : { error: code };

/** appended by the server to names of deleted accounts; the web app shows it as a translated suffix */
export const DELETED_MARK = '\uE000';
/** appended by the server to names of guests, also after they expired; shown as a translated suffix */
export const GUEST_MARK = '\uE001';
