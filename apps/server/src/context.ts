import type { FastifyRequest } from 'fastify';
import type { User } from './auth/session.ts';
import type { AuthSettings } from './auth/settings.ts';
import type { AuthEnv } from './config.ts';
import type { Accounts } from './db/accounts.ts';
import type { DB } from './db/db.ts';

/** What the route modules share; built once by buildApp. */
export interface Ctx {
  db: DB;
  env: AuthEnv;
  accounts: Accounts;
  settings(): AuthSettings;
  /** drops the cached Better Auth instance after an auth settings change */
  authChanged(): void;
  /** the signed-in user; fails with not_signed_in, or must_set_password while a one-time password is pending */
  requireUser(req: FastifyRequest, opts?: { allowPendingPassword?: boolean }): Promise<User>;
  /** requireUser for what guests may not do */
  requireAccount(req: FastifyRequest, opts?: { allowPendingPassword?: boolean }): Promise<User>;
  requireAdmin(req: FastifyRequest): Promise<User>;
  /** retires expired guests, or all of them once guests are switched off */
  sweepGuests(): void;
  /** ends all sessions and sockets of a user, optionally sparing the current session */
  kickUser(userId: number, keepToken?: string): void;
  /** propagates a changed display name or deletion to loaded tables and open sockets */
  userChanged(userId: number): void;
  redirectUri(req: FastifyRequest): string;
}
