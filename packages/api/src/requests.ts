import { type Card, type TableSettings, MAX_SEATS, MIN_SEATS, SCORING_MODE_IDS, SUITS, isCard } from '@skat/engine';
import { type ClientMessage, BOT_LEVELS, LOCALES } from './protocol.ts';
import { DELETED_MARK, GUEST_MARK } from './errors.ts';
import { z } from 'zod';

export const USERNAME_RE = /^[\p{L}\p{N}_.-]+$/u;

export const DISPLAY_NAME_MAX = 20;
export const USERNAME_MIN = 2;
export const USERNAME_MAX = 24;
export const PASSWORD_MIN = 8;
export const PASSWORD_MAX = 200;
export const EMAIL_MAX = 254;
export const TABLE_NAME_MAX = 40;
/** generous: a typed code may carry spaces and separators */
export const INVITE_CODE_MAX = 40;

const username = z.string().trim().min(USERNAME_MIN).max(USERNAME_MAX).regex(USERNAME_RE);
const newPassword = z.string().min(PASSWORD_MIN).max(PASSWORD_MAX);
// a mark in a name would make it show as a deleted account or a guest
const text = (max: number) =>
  z
    .string()
    .trim()
    .min(1)
    .max(max)
    .refine((s) => !s.includes(DELETED_MARK) && !s.includes(GUEST_MARK));
const displayName = text(DISPLAY_NAME_MAX);
const email = z.string().trim().toLowerCase().max(EMAIL_MAX).pipe(z.email());
const locale = z.enum(LOCALES);
const intParam = z.coerce.number().int();

export const idParams = z.object({ id: intParam });
export const codeParams = z.object({ code: z.string().max(INVITE_CODE_MAX) });
export const pageQuery = z.object({ offset: intParam.min(0).default(0) });
export const handParams = z.object({ id: intParam, no: intParam });
/** year 0 is every year; tz is the viewer's offset from UTC in minutes, so years end at their midnight */
export const myStatsQuery = z.object({
  year: intParam.min(0).max(9999).default(0),
  tz: intParam.min(-840).max(840).default(0),
});

export const registration = z.object({
  username: username.max(DISPLAY_NAME_MAX),
  email,
  password: newPassword,
  locale: locale.optional(),
});
export const guestSignIn = z.object({ name: displayName });
export const credentials = z.object({
  username: z.string().trim().min(1).max(USERNAME_MAX),
  password: z.string().min(1).max(PASSWORD_MAX),
});

/** also parses the settings stored with each table, so a damaged row fails loudly instead of misbehaving */
export const tableSettings: z.ZodType<TableSettings> = z.object({
  ramsch: z.boolean(),
  jungfrau: z.boolean().optional(),
  durchmarsch: z.boolean().optional(),
  kontra: z.boolean(),
  bock: z.boolean(),
  bockTriggers: z.object({ sixtySixty: z.boolean(), kontraLost: z.boolean(), value100: z.boolean() }),
  scoringMode: z.enum(SCORING_MODE_IDS),
  seats: z.number().int().min(MIN_SEATS).max(MAX_SEATS).optional(),
});
export const createTable = z.object({
  name: text(TABLE_NAME_MAX),
  settings: tableSettings.optional(),
  /** a training table against two computer players of this level */
  bots: z.enum(BOT_LEVELS).optional(),
});

export const accountPatch = z.object({
  displayName: displayName.optional(),
  email: email.optional(),
  locale: locale.optional(),
});
export const passwordChange = z.object({ current: z.string().optional(), next: newPassword });

export const createUser = z.object({ displayName, username, email, isAdmin: z.boolean().default(false) });
export const userPatch = z.object({
  displayName: displayName.optional(),
  email: email.optional(),
  isAdmin: z.boolean().optional(),
});
export const deleteUser = z.object({ confirm: z.string() });

export const authPatch = z
  .object({
    registrationEnabled: z.boolean(),
    passwordLoginEnabled: z.boolean(),
    oidcEnabled: z.boolean(),
    oidcProviderName: z.string().trim().min(1).max(30),
    oidcIssuerUrl: z.union([z.literal(''), z.url()]),
    oidcClientId: z.string().trim().max(200),
    oidcClientSecret: z.string().max(500),
    oidcAutoCreate: z.boolean(),
    guestsEnabled: z.boolean(),
  })
  .partial();

export const oidcTest = z
  .object({
    issuerUrl: z.string().trim().optional(),
    clientId: z.string().trim().optional(),
    clientSecret: z.string().optional(),
  })
  .optional();

const card = z.custom<Card>(isCard);
const gameType = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('suit'), trump: z.enum(SUITS) }),
  z.object({ kind: z.literal('grand') }),
  z.object({ kind: z.literal('null') }),
]);
const action = z.discriminatedUnion('type', [
  z.object({ type: z.literal('bid'), value: z.number().int() }),
  z.object({ type: z.literal('hold') }),
  z.object({ type: z.literal('pass') }),
  z.object({ type: z.literal('takeSkat') }),
  z.object({ type: z.literal('playHand') }),
  z.object({
    type: z.literal('declare'),
    game: gameType,
    discard: z.array(card).max(2).optional(),
    schneider: z.boolean().optional(),
    schwarz: z.boolean().optional(),
    ouvert: z.boolean().optional(),
  }),
  z.object({ type: z.literal('kontra') }),
  z.object({ type: z.literal('re') }),
  z.object({ type: z.literal('play'), card }),
]);
export const clientMessage: z.ZodType<ClientMessage> = z.discriminatedUnion('type', [
  z.object({ type: z.literal('join'), tableId: z.number().int(), code: z.string().max(INVITE_CODE_MAX).optional() }),
  z.object({ type: z.literal('leave') }),
  z.object({ type: z.literal('start') }),
  z.object({ type: z.literal('nextHand') }),
  z.object({ type: z.literal('abort') }),
  z.object({ type: z.literal('archive') }),
  z.object({ type: z.literal('setActive'), active: z.boolean() }),
  z.object({ type: z.literal('action'), action }),
]);

export type Registration = z.input<typeof registration>;
export type Credentials = z.input<typeof credentials>;
export type GuestSignIn = z.input<typeof guestSignIn>;
export type CreateTable = z.input<typeof createTable>;
export type AccountPatch = z.input<typeof accountPatch>;
export type PasswordChange = z.input<typeof passwordChange>;
export type CreateUser = z.input<typeof createUser>;
export type UserPatch = z.input<typeof userPatch>;
export type DeleteUser = z.input<typeof deleteUser>;
export type AuthPatch = z.input<typeof authPatch>;
export type OidcTest = z.input<typeof oidcTest>;
