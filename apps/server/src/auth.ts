import { randomBytes, randomInt, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import type { DB } from './db.ts';

const scryptAsync = promisify(scrypt) as (pw: string, salt: Buffer, len: number) => Promise<Buffer>;
const SESSION_MS = 30 * 24 * 3600 * 1000;
export const SESSION_COOKIE = 'skat_session';
export const USERNAME_RE = /^[\p{L}\p{N}_.-]+$/u;

/** SQL for the name shown in games and stats; deleted accounts keep their history under a marked name */
export const nameSql = (alias: string) =>
  `CASE WHEN ${alias}.deleted_at IS NULL THEN ${alias}.display_name ELSE ${alias}.display_name || ' (gelöscht)' END`;

export interface User {
  id: number;
  username: string;
  displayName: string;
  isAdmin: boolean;
  mustChangePassword: boolean;
}

export async function hashPassword(pw: string): Promise<string> {
  const salt = randomBytes(16);
  const key = await scryptAsync(pw, salt, 64);
  return `scrypt$${salt.toString('hex')}$${key.toString('hex')}`;
}

export async function verifyPassword(pw: string, stored: string | null): Promise<boolean> {
  const [, saltHex, keyHex] = (stored ?? '').split('$');
  if (!saltHex || !keyHex) return false;
  const key = await scryptAsync(pw, Buffer.from(saltHex, 'hex'), 64);
  return timingSafeEqual(key, Buffer.from(keyHex, 'hex'));
}

const OTP_ALPHABET = 'abcdefghjkmnpqrstuvwxyz23456789';
export function generateOneTimePassword(): string {
  const group = () => Array.from({ length: 4 }, () => OTP_ALPHABET[randomInt(OTP_ALPHABET.length)]).join('');
  return `${group()}-${group()}-${group()}`;
}

export function createSession(db: DB, userId: number): string {
  const token = randomBytes(32).toString('hex');
  const now = Date.now();
  db.prepare('INSERT INTO sessions (token, user_id, created_at, expires_at) VALUES (?, ?, ?, ?)').run(
    token,
    userId,
    now,
    now + SESSION_MS,
  );
  db.prepare('UPDATE users SET last_login_at = ? WHERE id = ?').run(now, userId);
  return token;
}

interface UserRow {
  id: number;
  username: string;
  display_name: string;
  is_admin: number;
  must_change_password: number;
}
const toUser = (r: UserRow): User => ({
  id: r.id,
  username: r.username,
  displayName: r.display_name,
  isAdmin: !!r.is_admin,
  mustChangePassword: !!r.must_change_password,
});

export function userForSession(db: DB, token: string | undefined): User | null {
  if (!token) return null;
  const row = db
    .prepare(
      `SELECT u.id, u.username, u.display_name, u.is_admin, u.must_change_password
       FROM sessions s JOIN users u ON u.id = s.user_id
       WHERE s.token = ? AND s.expires_at > ? AND u.deleted_at IS NULL`,
    )
    .get(token, Date.now()) as UserRow | undefined;
  return row ? toUser(row) : null;
}

export function deleteSession(db: DB, token: string) {
  db.prepare('DELETE FROM sessions WHERE token = ?').run(token);
}

export function deleteUserSessions(db: DB, userId: number, keepToken?: string) {
  db.prepare('DELETE FROM sessions WHERE user_id = ? AND token IS NOT ?').run(userId, keepToken ?? null);
}

/** Creates the env admin if missing; otherwise forces the admin role and the env password. */
export async function ensureEnvAdmin(db: DB, username: string, password: string, email?: string) {
  if (!USERNAME_RE.test(username) || username.length > 24) throw new Error(`ADMIN_USERNAME "${username}" is invalid`);
  const row = db
    .prepare('SELECT id, password_hash FROM users WHERE username = ? AND deleted_at IS NULL')
    .get(username) as { id: number; password_hash: string | null } | undefined;
  const now = Date.now();
  if (email) {
    const owner = db.prepare('SELECT id FROM users WHERE email = ?').get(email) as { id: number } | undefined;
    if (owner && owner.id !== row?.id) throw new Error(`ADMIN_EMAIL "${email}" already belongs to another account`);
  }
  if (!row) {
    db.prepare(
      `INSERT INTO users (username, display_name, email, password_hash, password_changed_at, is_admin, created_at)
       VALUES (?, ?, ?, ?, ?, 1, ?)`,
    ).run(username, username, email ?? `${username.toLowerCase()}@localhost`, await hashPassword(password), now, now);
    return;
  }
  db.prepare('UPDATE users SET is_admin = 1 WHERE id = ?').run(row.id);
  if (email) db.prepare('UPDATE users SET email = ? WHERE id = ?').run(email, row.id);
  if (!(await verifyPassword(password, row.password_hash))) {
    db.prepare(
      'UPDATE users SET password_hash = ?, password_changed_at = ?, must_change_password = 0 WHERE id = ?',
    ).run(await hashPassword(password), now, row.id);
    deleteUserSessions(db, row.id);
  }
}
