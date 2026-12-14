import { DELETED_MARK, GUEST_MARK } from '@skat/api';
import { type DB, query } from './db.ts';

/** Better Auth provider id of password logins */
export const CREDENTIAL_PROVIDER = 'credential';

/** Better Auth stores its dates as ISO strings */
export const iso = (ms = Date.now()) => new Date(ms).toISOString();

/** SQL for the name shown in games and stats; deleted accounts and guests keep their history under a marked name */
export const nameSql = (alias: string) =>
  `CASE WHEN ${alias}.is_anonymous = 1 THEN ${alias}.display_name || '${GUEST_MARK}'
     WHEN ${alias}.deleted_at IS NULL THEN ${alias}.display_name ELSE ${alias}.display_name || '${DELETED_MARK}' END`;

/** the name shown for a user, as nameSql yields it */
export const shownName = (db: DB, userId: number) =>
  query<{ name: string }>(db, `SELECT ${nameSql('u')} AS name FROM users u WHERE u.id = ?`).get(userId)?.name;

export const usernameTaken = (db: DB, name: string) => !!db.prepare('SELECT 1 FROM users WHERE username = ?').get(name);

export const emailTaken = (db: DB, email: string, exceptId?: number) =>
  !!db.prepare('SELECT 1 FROM users WHERE email = ? AND id IS NOT ?').get(email, exceptId ?? null);

export function insertUser(
  db: DB,
  u: { username: string; displayName: string; email: string; isAdmin?: boolean; locale?: string | null },
): number {
  const now = iso();
  const res = db
    .prepare(
      `INSERT INTO users (username, display_name, email, email_verified, is_admin, locale, created_at, updated_at)
       VALUES (?, ?, ?, 0, ?, ?, ?, ?)`,
    )
    .run(u.username, u.displayName, u.email, u.isAdmin ? 1 : 0, u.locale ?? null, now, now);
  return Number(res.lastInsertRowid);
}

/** ends all sessions of a user, optionally sparing one */
export function deleteUserSessions(db: DB, userId: number, keepToken?: string) {
  db.prepare('DELETE FROM session WHERE user_id = ? AND token IS NOT ?').run(userId, keepToken ?? null);
}

/** synchronous check for open sockets: the session still exists, is unexpired and its account undeleted */
export const sessionValid = (db: DB, token: string) =>
  !!db
    .prepare(
      `SELECT 1 FROM session s JOIN users u ON u.id = s.user_id
       WHERE s.token = ? AND s.expires_at > ? AND u.deleted_at IS NULL`,
    )
    .get(token, iso());
