import type { Action, HandResult, HandView, TableSettings } from '@skat/engine';
import type { ErrorCode, ErrorParams } from './errors.ts';

/** how strong the computer players of a training table play */
export const BOT_LEVELS = ['beginner', 'club', 'strong'] as const;
export type BotLevel = (typeof BOT_LEVELS)[number];

export interface MemberView {
  userId: number;
  name: string;
  /** a computer player; always online */
  bot: boolean;
  online: boolean;
  /** inactive members are skipped by the rotation */
  active: boolean;
}

export interface ScoreRow {
  handNo: number;
  dealer: number;
  players: number[];
  /** structured outcome, so clients can describe it in their own deck terminology */
  result: HandResult;
  bock: boolean;
  deltas: Record<number, number>;
}

export interface TableView {
  id: number;
  name: string;
  hostId: number;
  settings: TableSettings;
  /** a training table: the owner against two computer players of this level */
  bots: BotLevel | null;
  members: MemberView[];
  status: 'waiting' | 'playing' | 'paused';
  handNo: number;
  dealer: number | null;
  /** user ids in seat order: Vorhand, Mittelhand, Hinterhand */
  players: number[];
  hand: HandView | null;
  bockRemaining: number;
  currentBock: boolean;
  scores: ScoreRow[];
  totals: Record<number, number>;
  lastResult: { result: HandResult; players: number[] } | null;
  /** players of the running hand who are offline */
  waitingFor: number[];
  /** epoch ms when the running hand is re-dealt without the offline players, null if it will just wait */
  redealAt: number | null;
  /** word code to join the table, e.g. "K7 · PIK · 42" */
  inviteCode: string;
  /** set once the table is archived; it is read-only from then on */
  archived: { at: number; reason: ArchiveReason } | null;
}

/** closed by the host between games, or after every member was gone for a while */
export const ARCHIVE_REASONS = ['manual', 'auto'] as const;
export type ArchiveReason = (typeof ARCHIVE_REASONS)[number];

export interface TableSummary {
  id: number;
  name: string;
  hostId: number;
  hostName: string;
  members: number;
  /** members in seat order */
  seats: { userId: number; name: string; bot: boolean }[];
  bots: BotLevel | null;
  status: TableView['status'];
  settings: TableSettings;
  handNo: number;
  /** member who has to act in the running hand */
  turnUserId: number | null;
}

export type ClientMessage =
  /** a guest who is not a member yet needs the table's invite code */
  | { type: 'join'; tableId: number; code?: string }
  | { type: 'leave' }
  | { type: 'start' }
  | { type: 'nextHand' }
  | { type: 'abort' }
  | { type: 'archive' }
  | { type: 'setActive'; active: boolean }
  | { type: 'action'; action: Action };

export type ServerMessage =
  | { type: 'table'; table: TableView }
  | { type: 'error'; code: ErrorCode; params?: ErrorParams }
  | { type: 'left' }
  | { type: 'redealt'; offline: string[] };

/** close codes of the game socket */
export const WS_CLOSE = {
  rateLimit: 1008,
  serverError: 1011,
  /** no valid session (signed out, expired, password changed): the web app reloads into the login screen */
  unauthorized: 4001,
  forbiddenOrigin: 4003,
} as const;

/** Better Auth provider id of the configured OpenID Connect provider */
export const OIDC_PROVIDER = 'oidc';
/** what the provider is called on buttons until an admin names it */
export const DEFAULT_OIDC_PROVIDER_NAME = 'SSO';

/** languages the web app offers; an account without a stored one has none yet */
export const LOCALES = ['de', 'en'] as const;
export type LocaleId = (typeof LOCALES)[number];
