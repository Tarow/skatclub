import { GUEST_MARK } from '@skat/api';
import { fromNodeHeaders } from 'better-auth/node';
import type { FastifyRequest } from 'fastify';
import type { Auth } from './betterAuth.ts';
import type { AuthSettings } from './settings.ts';

/** the name a signed-in user gets at a table, the same nameSql yields */
export const seatName = (u: Pick<User, 'displayName' | 'isGuest'>) =>
  u.isGuest ? `${u.displayName}${GUEST_MARK}` : u.displayName;

export interface User {
  id: number;
  username: string;
  displayName: string;
  isAdmin: boolean;
  isGuest: boolean;
  mustChangePassword: boolean;
  /** the raw session token, as stored in the session table */
  sessionToken: string;
}

/** the signed-in user of a request, or null; deleted accounts and guests after guests were switched off have none */
export async function currentUser(auth: Auth, settings: AuthSettings, req: FastifyRequest): Promise<User | null> {
  const s = await auth.api.getSession({ headers: fromNodeHeaders(req.headers) });
  if (!s || s.user.deletedAt) return null;
  // also covers a guest created in the moment guests were switched off, before the sweep could see it
  if (s.user.isAnonymous && !settings.guestsEnabled.value) return null;
  return {
    id: Number(s.user.id),
    username: s.user.username ?? '',
    displayName: s.user.name,
    isAdmin: !!s.user.isAdmin,
    isGuest: !!s.user.isAnonymous,
    mustChangePassword: !!s.user.mustChangePassword,
    sessionToken: s.session.token,
  };
}
