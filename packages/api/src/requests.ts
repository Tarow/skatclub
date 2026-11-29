import {
  type Card,
  type ClientMessage,
  type ScoringModeId,
  type TableSettings,
  DELETED_MARK,
  isCard,
  LOCALES,
  SCORING_MODES,
  SUITS,
} from '@skat/engine';
import { z } from 'zod';

export const USERNAME_RE = /^[\p{L}\p{N}_.-]+$/u;

export const username = z.string().trim().min(2).max(24).regex(USERNAME_RE);
export const newPassword = z.string().min(8).max(200);
// DELETED_MARK in a name would make it show as a deleted account
export const nameText = z
  .string()
  .trim()
  .min(1)
  .max(40)
  .refine((s) => !s.includes(DELETED_MARK));
export const email = z.string().trim().toLowerCase().max(254).pipe(z.email());
const locale = z.enum(LOCALES);

export const idParams = z.object({ id: z.coerce.number().int() });
export const handParams = z.object({ id: z.coerce.number().int(), no: z.coerce.number().int() });

export const registration = z.object({ username, email, password: newPassword, locale: locale.optional() });
export const credentials = z.object({
  username: z.string().trim().min(1).max(24),
  password: z.string().min(1).max(200),
});

export const tableSettings: z.ZodType<TableSettings> = z.object({
  ramsch: z.boolean(),
  kontra: z.boolean(),
  bock: z.boolean(),
  bockTriggers: z.object({ sixtySixty: z.boolean(), kontraLost: z.boolean(), value100: z.boolean() }),
  scoringMode: z.enum(Object.keys(SCORING_MODES) as [ScoringModeId, ...ScoringModeId[]]),
});
export const createTable = z.object({ name: nameText, settings: tableSettings.optional() });

export const accountPatch = z.object({
  displayName: nameText.optional(),
  email: email.optional(),
  locale: locale.optional(),
});
export const passwordChange = z.object({ current: z.string().optional(), next: newPassword });

export const createUser = z.object({ displayName: nameText, username, email, isAdmin: z.boolean().default(false) });
export const userPatch = z.object({
  displayName: nameText.optional(),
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
  })
  .partial();

export const oidcTest = z
  .object({
    issuerUrl: z.string().trim().optional(),
    clientId: z.string().trim().optional(),
    clientSecret: z.string().optional(),
  })
  .optional();

export const oidcStart = z.object({ mode: z.enum(['login', 'link']).catch('login') });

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
  z.object({ type: z.literal('join'), tableId: z.number().int() }),
  z.object({ type: z.literal('leave') }),
  z.object({ type: z.literal('start') }),
  z.object({ type: z.literal('nextHand') }),
  z.object({ type: z.literal('abort') }),
  z.object({ type: z.literal('setActive'), active: z.boolean() }),
  z.object({ type: z.literal('action'), action }),
]);

export type Registration = z.input<typeof registration>;
export type Credentials = z.input<typeof credentials>;
export type CreateTable = z.input<typeof createTable>;
export type AccountPatch = z.input<typeof accountPatch>;
export type PasswordChange = z.input<typeof passwordChange>;
export type CreateUser = z.input<typeof createUser>;
export type UserPatch = z.input<typeof userPatch>;
export type AuthPatch = z.input<typeof authPatch>;
export type OidcTest = z.input<typeof oidcTest>;
