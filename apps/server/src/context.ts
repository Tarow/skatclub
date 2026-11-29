import type { FastifyReply, FastifyRequest } from 'fastify';
import type { Auth, User } from './auth.ts';
import type { AuthEnv } from './config.ts';
import type { DB } from './db.ts';
import type { AuthSettings } from './settings.ts';

export interface Ctx {
  db: DB;
  env: AuthEnv;
  settings(): AuthSettings;
  /** the Better Auth instance for the current OIDC settings */
  auth(): Auth;
  /** drops the cached Better Auth instance after an auth settings change */
  authChanged(): void;
  currentUser(req: FastifyRequest): Promise<User | null>;
  /** sends 401/403 and returns null when the request may not proceed */
  requireUser(
    req: FastifyRequest,
    reply: FastifyReply,
    opts?: { allowPendingPassword?: boolean },
  ): Promise<User | null>;
  requireAdmin(req: FastifyRequest, reply: FastifyReply): Promise<User | null>;
  /** ends all sessions and sockets of a user, optionally sparing the current session */
  kickUser(userId: number, keepToken?: string): void;
  /** propagates a changed display name or deletion to loaded tables and open sockets */
  userChanged(userId: number): void;
  redirectUri(req: FastifyRequest): string;
}
