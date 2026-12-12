import { DELETED_MARK, GUEST_MARK, type ErrorCode, type ErrorParams, isErrorCode, isRecord } from '@skat/api';
import { m } from '../paraglide/messages.js';

type Text = (p: ErrorParams) => string;

const TEXT: Record<ErrorCode, Text> = {
  kontra_not_allowed: () => m.error_kontra_not_allowed(),
  re_not_allowed: () => m.error_re_not_allowed(),
  not_your_turn: () => m.error_not_your_turn(),
  hand_over: () => m.error_hand_over(),
  must_hold_or_pass: () => m.error_must_hold_or_pass(),
  invalid_bid: () => m.error_invalid_bid(),
  must_bid_or_pass: () => m.error_must_bid_or_pass(),
  still_bidding: () => m.error_still_bidding(),
  take_skat_or_hand: () => m.error_take_skat_or_hand(),
  declare_game: () => m.error_declare_game(),
  invalid_game: () => m.error_invalid_game(),
  null_below_bid: () => m.error_null_below_bid(),
  announcement_hand_only: () => m.error_announcement_hand_only(),
  discard_two: () => m.error_discard_two(),
  no_discard_in_hand: () => m.error_no_discard_in_hand(),
  play_a_card: () => m.error_play_a_card(),
  illegal_card: () => m.error_illegal_card(),
  table_not_found: () => m.error_table_not_found(),
  not_joined: () => m.error_not_joined(),
  leave_while_playing: () => m.error_leave_while_playing(),
  not_member: () => m.error_not_member(),
  host_only_start: () => m.error_host_only_start(),
  game_running: () => m.error_game_running(),
  game_not_done: () => m.error_game_not_done(),
  host_only_abort: () => m.error_host_only_abort(),
  no_game_running: () => m.error_no_game_running(),
  need_three_players: () => m.error_need_three_players(),
  host_only_archive: () => m.error_host_only_archive(),
  table_archived: () => m.error_table_archived(),
  not_playing_this_round: () => m.error_not_playing_this_round(),
  invalid_message: () => m.error_invalid_message(),
  server_error: () => m.error_server_error(),
  rate_limited: () => m.error_rate_limited(),
  not_signed_in: () => m.error_not_signed_in(),
  must_set_password: () => m.error_must_set_password(),
  admin_only: () => m.error_admin_only(),
  not_found: () => m.error_not_found(),
  invalid_input: () => m.error_invalid_input(),
  registration_closed: () => m.error_registration_closed(),
  invalid_registration: () => m.error_invalid_registration(),
  username_taken: () => m.error_username_taken(),
  email_taken: () => m.error_email_taken(),
  password_login_disabled: () => m.error_password_login_disabled(),
  wrong_credentials: () => m.error_wrong_credentials(),
  invalid_profile: () => m.error_invalid_profile(),
  password_too_short: () => m.error_password_too_short(),
  wrong_password: () => m.error_wrong_password(),
  need_login_method: () => m.error_need_login_method(),
  invalid_new_account: () => m.error_invalid_new_account(),
  account_not_found: () => m.error_account_not_found(),
  cannot_demote_self: () => m.error_cannot_demote_self(),
  env_admin: () => m.error_env_admin(),
  last_admin: () => m.error_last_admin(),
  env_password: () => m.error_env_password(),
  confirm_username: (p) => m.error_confirm_username({ username: String(p.username ?? '') }),
  cannot_delete_self: () => m.error_cannot_delete_self(),
  setting_from_env: () => m.error_setting_from_env(),
  password_login_required: () => m.error_password_login_required(),
  oidc_missing_config: () => m.error_oidc_missing_config(),
  oidc_test_failed: (p) => m.error_oidc_test_failed({ detail: String(p.detail ?? '') }),
  guests_disabled: () => m.error_guests_disabled(),
  guest_forbidden: () => m.error_guest_forbidden(),
  invite_required: () => m.error_invite_required(),
};

export function errorText(code: unknown, params: ErrorParams = {}, status?: number): string {
  if (isErrorCode(code)) return TEXT[code](params);
  return status === undefined ? m.error_unknown() : m.error_unknown_status({ status });
}

const guestIds = new Set<number>();
/** whether the server marked this user as a guest in anything it sent so far */
export const isGuestUser = (id: number) => guestIds.has(id);

/**
 * JSON.parse reviver applied to everything the server sends. A deleted account's mark becomes a translated suffix.
 * A guest's mark is dropped, because guests look like members everywhere but the player card; the user id next to
 * the name (`userId` or `id` in the same object) is remembered for that card instead.
 */
export function reviveNames(this: unknown, _key: string, v: unknown) {
  if (typeof v !== 'string') return v;
  if (v.endsWith(DELETED_MARK)) return `${v.slice(0, -DELETED_MARK.length)} ${m.user_deleted_suffix()}`;
  if (!v.endsWith(GUEST_MARK)) return v;
  const id = isRecord(this) ? (this.userId ?? this.id) : undefined;
  if (typeof id === 'number') guestIds.add(id);
  return v.slice(0, -GUEST_MARK.length);
}
