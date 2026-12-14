import { randomInt } from 'node:crypto';
import { USERNAME_MAX, USERNAME_RE } from '@skat/api';
import { hashPassword, verifyPassword } from 'better-auth/crypto';
import { type DB, query, tx } from '../db/db.ts';
import { CREDENTIAL_PROVIDER, deleteUserSessions, insertUser, iso } from '../db/users.ts';

export { verifyPassword };

const OTP_ALPHABET = 'abcdefghjkmnpqrstuvwxyz23456789';
export function generateOneTimePassword(): string {
  const group = () => Array.from({ length: 4 }, () => OTP_ALPHABET[randomInt(OTP_ALPHABET.length)]).join('');
  return `${group()}-${group()}-${group()}`;
}

/** Creates the env admin if missing; otherwise forces the admin role and the env password. */
export async function ensureEnvAdmin(db: DB, username: string, password: string, email?: string) {
  if (!USERNAME_RE.test(username) || username.length > USERNAME_MAX)
    throw new Error(`ADMIN_USERNAME "${username}" is invalid`);
  const row = query<{ id: number }>(db, 'SELECT id FROM users WHERE username = ? AND deleted_at IS NULL').get(username);
  if (email) {
    const owner = query<{ id: number }>(db, 'SELECT id FROM users WHERE email = ?').get(email);
    if (owner && owner.id !== row?.id) throw new Error(`ADMIN_EMAIL "${email}" already belongs to another account`);
  }
  if (!row) {
    const id = insertUser(db, {
      username,
      displayName: username,
      email: email ?? `${username.toLowerCase()}@localhost`,
      isAdmin: true,
    });
    await setPassword(db, id, password);
    return;
  }
  db.prepare('UPDATE users SET is_admin = 1 WHERE id = ?').run(row.id);
  if (email) db.prepare('UPDATE users SET email = ? WHERE id = ?').run(email, row.id);
  const hash = passwordHash(db, row.id);
  if (!hash || !(await verifyPassword({ hash, password }))) {
    await setPassword(db, row.id, password);
    deleteUserSessions(db, row.id);
  }
}

export const passwordHash = (db: DB, userId: number) =>
  query<{ password: string | null }>(db, 'SELECT password FROM account WHERE user_id = ? AND provider_id = ?').get(
    userId,
    CREDENTIAL_PROVIDER,
  )?.password ?? null;

/** sets a password; a one-time password must be replaced at the next login */
export async function setPassword(db: DB, userId: number, password: string, oneTime = false) {
  const hash = await hashPassword(password);
  const now = iso();
  tx(db, () => {
    const updated = db
      .prepare('UPDATE account SET password = ?, updated_at = ? WHERE user_id = ? AND provider_id = ?')
      .run(hash, now, userId, CREDENTIAL_PROVIDER);
    if (!updated.changes)
      db.prepare(
        `INSERT INTO account (account_id, provider_id, user_id, password, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?)`,
      ).run(String(userId), CREDENTIAL_PROVIDER, userId, hash, now, now);
    db.prepare('UPDATE users SET password_changed_at = ?, must_change_password = ? WHERE id = ?').run(
      oneTime ? null : Date.now(),
      oneTime ? 1 : 0,
      userId,
    );
  });
}
