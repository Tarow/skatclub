import { type HandResult, type HandState, GAME_KEYS } from '@skat/engine';
import { type ErrorCode, type ErrorParams, ERROR_CODES } from './errors.ts';
import { type TableSummary, LOCALES } from './protocol.ts';
import { z } from 'zod';

const timestamp = z.number();

/** what a member did in a stored hand; Ramsch and passed hands have no declarer */
export const HAND_ROLES = ['declarer', 'defender', 'ramsch', 'passed', 'out'] as const;
export type HandRole = (typeof HAND_ROLES)[number];
export const HAND_KINDS = ['game', 'ramsch', 'passed'] as const satisfies readonly HandResult['kind'][];

/** body of every 4xx response; not checked at runtime, so Fastify's own errors pass through unchanged */
export type ApiError = { error: ErrorCode; params?: ErrorParams };
export const apiError = z.custom<ApiError>();

export const account = z.object({
  id: z.number(),
  username: z.string(),
  displayName: z.string(),
  email: z.string(),
  isAdmin: z.boolean(),
  isEnvAdmin: z.boolean(),
  isGuest: z.boolean(),
  mustChangePassword: z.boolean(),
  hasPassword: z.boolean(),
  passwordChangedAt: timestamp.nullable(),
  oidc: z.object({ linked: z.boolean(), email: z.string().nullable() }),
  lastLoginAt: timestamp.nullable(),
  handsPlayed: z.number(),
  locale: z.enum(LOCALES).nullable(),
  createdAt: timestamp,
});

export const ok = z.object({ ok: z.literal(true) });
export const created = z.object({ id: z.number() });
export const accountWithPassword = z.object({ user: account, oneTimePassword: z.string() });

export const authConfig = z.object({
  registrationEnabled: z.boolean(),
  passwordLoginEnabled: z.boolean(),
  guestsEnabled: z.boolean(),
  oidc: z.object({ enabled: z.boolean(), providerName: z.string() }),
});

/** where an admin setting's value comes from: the environment wins over the database, which wins over the default */
export const SETTING_SOURCES = ['env', 'db', 'default'] as const;
export type SettingSource = (typeof SETTING_SOURCES)[number];
export interface Setting<T> {
  value: T;
  source: SettingSource;
}
const setting = <T extends z.ZodType>(value: T) => z.object({ value, source: z.enum(SETTING_SOURCES) });
export const adminAuth = z.object({
  registrationEnabled: setting(z.boolean()),
  passwordLoginEnabled: setting(z.boolean()),
  oidcEnabled: setting(z.boolean()),
  oidcProviderName: setting(z.string()),
  oidcIssuerUrl: setting(z.string()),
  oidcClientId: setting(z.string()),
  oidcClientSecret: setting(z.string()),
  oidcAutoCreate: setting(z.boolean()),
  guestsEnabled: setting(z.boolean()),
  oidcActive: z.boolean(),
  oidcTestedAt: timestamp.nullable(),
  oidcAdminClaim: z.string().nullable(),
  redirectUri: z.string(),
});

export const oidcTestResult = z.discriminatedUnion('ok', [
  z.object({ ok: z.literal(true), issuer: z.string(), testedAt: timestamp }),
  z.object({ ok: z.literal(false), error: z.enum(ERROR_CODES), params: z.custom<ErrorParams>().optional() }),
]);

export const tableList = z.array(z.custom<TableSummary>());

/** one page of the closed tables the viewer played at least one game at, newest last game first */
export const archivedList = z.object({
  /** all such tables, not just this page */
  total: z.number(),
  tables: z.array(
    z.object({
      id: z.number(),
      name: z.string(),
      /** completed games on the Liste */
      games: z.number(),
      /** when the last game ended */
      lastAt: timestamp,
      /** the viewer left before the table closed; their total is the one at that time */
      left: z.boolean(),
      /** everyone who played there, in seat order, with their final score delta */
      standings: z.array(z.object({ userId: z.number(), name: z.string(), delta: z.number() })),
    }),
  ),
});

/** the stored, replayable record of a finished hand */
export type HandRecord = HandState & { players: number[]; sittingOut: number[]; dealerId: number };
export const hand = z.object({ record: z.custom<HandRecord>(), result: z.custom<HandResult>() });

export const stats = z.object({
  /** username is the display name; handle is the sign-in name, which guests do not have */
  user: z.object({ id: z.number(), username: z.string(), handle: z.string().nullable(), createdAt: timestamp }),
  summary: z.object({
    handsPlayed: z.number(),
    declarerGames: z.number(),
    declarerWins: z.number(),
    defenderGames: z.number(),
    defenderWins: z.number(),
    ramschHands: z.number(),
    ramschLosses: z.number(),
    kontraGiven: z.number(),
    totalDelta: z.number(),
    worstHand: z.number(),
    avgDeclarerPoints: z.number().nullable(),
    avgBid: z.number().nullable(),
    tables: z.number(),
  }),
  byGame: z.array(z.object({ game: z.enum(GAME_KEYS), games: z.number(), wins: z.number() })),
  recent: z.array(
    z.object({
      tableName: z.string(),
      tableId: z.number(),
      handNo: z.number(),
      kind: z.enum(HAND_KINDS),
      game: z.enum(GAME_KEYS).nullable(),
      role: z.enum(HAND_ROLES),
      won: z.boolean().nullable(),
      value: z.number().nullable(),
      delta: z.number(),
      endedAt: timestamp,
    }),
  ),
  /** newest first */
  lastSolo: z.array(z.boolean()),
  versus: z.array(z.object({ userId: z.number(), name: z.string(), games: z.number(), wins: z.number() })),
  /** oldest of the last eight tables first */
  perTable: z.array(z.object({ tableId: z.number(), tableName: z.string(), delta: z.number(), lastAt: timestamp })),
});

export type Account = z.output<typeof account>;
export type Ok = z.output<typeof ok>;
export type Created = z.output<typeof created>;
export type TableList = z.output<typeof tableList>;
export type ArchivedList = z.output<typeof archivedList>;
export type ArchivedTable = ArchivedList['tables'][number];
export type AccountWithPassword = z.output<typeof accountWithPassword>;
export type AuthConfig = z.output<typeof authConfig>;
export type AdminAuth = z.output<typeof adminAuth>;
export type OidcTestResult = z.output<typeof oidcTestResult>;
export type Hand = z.output<typeof hand>;
export type Stats = z.output<typeof stats>;
