import type { FastifyReply, FastifyRequest } from 'fastify';
import type { User } from './auth.ts';
import type { AuthEnv } from './config.ts';
import type { DB } from './db.ts';
import type { AuthSettings } from './settings.ts';

export interface Ctx {
  db: DB;
  env: AuthEnv;
  settings(): AuthSettings;
  currentUser(req: FastifyRequest): User | null;
  /** sends 401/403 and returns null when the request may not proceed */
  requireUser(req: FastifyRequest, reply: FastifyReply, opts?: { allowPendingPassword?: boolean }): User | null;
  requireAdmin(req: FastifyRequest, reply: FastifyReply): User | null;
  setSession(reply: FastifyReply, userId: number): void;
  /** ends all sessions and sockets of a user, optionally sparing the current session */
  kickUser(userId: number, keepToken?: string): void;
  /** propagates a changed display name or deletion to loaded tables and open sockets */
  userChanged(userId: number): void;
  redirectUri(req: FastifyRequest): string;
}
