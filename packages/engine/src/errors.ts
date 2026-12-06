/** Every way an action can break the rules; the server forwards the code and the web app translates it. */
export const RULE_ERROR_CODES = [
  'kontra_not_allowed',
  're_not_allowed',
  'not_your_turn',
  'hand_over',
  'must_hold_or_pass',
  'invalid_bid',
  'must_bid_or_pass',
  'still_bidding',
  'take_skat_or_hand',
  'declare_game',
  'invalid_game',
  'null_below_bid',
  'announcement_hand_only',
  'discard_two',
  'no_discard_in_hand',
  'play_a_card',
  'illegal_card',
] as const;

export type RuleErrorCode = (typeof RULE_ERROR_CODES)[number];

export class RuleError extends Error {
  constructor(readonly code: RuleErrorCode) {
    super(code);
  }
}
