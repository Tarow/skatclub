import { randomUUID } from 'node:crypto';
import { type DB, TABLE_STATUS, lit, query, tx } from '../db/db.ts';

/** guests sign in for one evening; afterwards they are retired */
export const GUEST_SESSION_MS = 24 * 3600 * 1000;
export const GUEST_SWEEP_MS = 3600 * 1000;
// a guest's row is written before its first session, so a sweep in between must not retire it
const NEW_GUEST_GRACE_MS = 60_000;

/** never matches USERNAME_RE, so nobody can sign in with it or register it */
export const guestUsername = () => `guest:${randomUUID()}`;
export const guestEmail = () => `guest-${randomUUID()}@guest.invalid`;

export const isGuest = (db: DB, userId: number) =>
  !!query<{ g: number }>(db, 'SELECT is_anonymous AS g FROM users WHERE id = ?').get(userId)?.g;

/** guests to retire: those without a live session, or all of them once guests are switched off */
export function staleGuests(db: DB, guestsEnabled: boolean, now = Date.now()): number[] {
  return query<{ id: number }>(
    db,
    `SELECT u.id FROM users u WHERE u.is_anonymous = 1 AND u.deleted_at IS NULL
       AND (:all = 1 OR (u.created_at < :grace AND NOT EXISTS (
         SELECT 1 FROM session s WHERE s.user_id = u.id AND s.expires_at > :now)))`,
  )
    .all({
      all: guestsEnabled ? 0 : 1,
      grace: new Date(now - NEW_GUEST_GRACE_MS).toISOString(),
      now: new Date(now).toISOString(),
    })
    .map((r) => r.id);
}

/** retired guests still seated at an active table, e.g. after a restart lost which hand kept them there */
export const seatedRetiredGuests = (db: DB): number[] =>
  query<{ id: number }>(
    db,
    `SELECT DISTINCT m.user_id AS id FROM table_members m
       JOIN users u ON u.id = m.user_id JOIN tables t ON t.id = m.table_id
     WHERE u.is_anonymous = 1 AND u.deleted_at IS NOT NULL AND m.left_at IS NULL AND t.status = ${lit(TABLE_STATUS.active)}`,
  )
    .all()
    .map((r) => r.id);

/**
 * Retires a guest like a deleted account: its sessions (with address and user agent) and logins are gone,
 * the row stays for the hands that reference it, and its name keeps showing with the guest mark.
 */
export function retireGuest(db: DB, userId: number) {
  tx(db, () => {
    db.prepare('DELETE FROM session WHERE user_id = ?').run(userId);
    // e.g. a provider identity, which would otherwise stay bound to the retired row
    db.prepare('DELETE FROM account WHERE user_id = ?').run(userId);
    db.prepare('UPDATE users SET deleted_at = ? WHERE id = ? AND is_anonymous = 1 AND deleted_at IS NULL').run(
      Date.now(),
      userId,
    );
  });
}

const INVITE_FAILURES = 10;
const INVITE_WINDOW_MS = 15 * 60_000;

/**
 * Wrong invite codes per address. There are only a few thousand codes and they are all a guest needs to get in,
 * so lookups and joins with a wrong one are limited; correct codes are never counted.
 */
export function inviteLimiter() {
  const failures = new Map<string, { since: number; n: number }>();
  const current = (ip: string, now: number) => {
    const f = failures.get(ip);
    return f && now - f.since < INVITE_WINDOW_MS ? f : undefined;
  };
  return {
    blocked: (ip: string, now = Date.now()) => (current(ip, now)?.n ?? 0) >= INVITE_FAILURES,
    failed(ip: string, now = Date.now()) {
      const f = current(ip, now);
      if (f) f.n++;
      else {
        for (const [k, v] of failures) if (now - v.since >= INVITE_WINDOW_MS) failures.delete(k);
        failures.set(ip, { since: now, n: 1 });
      }
    },
  };
}
export type InviteLimiter = ReturnType<typeof inviteLimiter>;
