import { DELETED_MARK } from '@skat/engine';
import { randomBytes, randomInt, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import type { DB } from './db.ts';

const scryptAsync = promisify(scrypt) as (pw: string, salt: Buffer, len: number) => Promise<Buffer>;
export const SESSION_MS = 30 * 24 * 3600 * 1000;
const KEY_LEN = 64;
const DUMMY_SALT = randomBytes(16);
export const SESSION_COOKIE = 'skat_session';
export const USERNAME_RE = /^[\p{L}\p{N}_.-]+$/u;

/** SQL for the name shown in games and stats; deleted accounts keep their history under a marked name */
export const nameSql = (alias: string) =>
  `CASE WHEN ${alias}.deleted_at IS NULL THEN ${alias}.display_name ELSE ${alias}.display_name || '${DELETED_MARK}' END`;

export interface User {
  id: number;
  username: string;
  displayName: string;
  isAdmin: boolean;
  mustChangePassword: boolean;
}

export async function hashPassword(pw: string): Promise<string> {
  const salt = randomBytes(16);
  const key = await scryptAsync(pw, salt, KEY_LEN);
  return `scrypt$${salt.toString('hex')}$${key.toString('hex')}`;
}

export async function verifyPassword(pw: string, stored: string | null | undefined): Promise<boolean> {
  const [, saltHex, keyHex] = (stored ?? '').split('$');
  const expected = Buffer.from(keyHex ?? '', 'hex');
  const valid = !!saltHex && expected.length === KEY_LEN;
  // unknown users and password-less accounts cost one scrypt too, so response timing reveals nothing
  const key = await scryptAsync(pw, valid ? Buffer.from(saltHex, 'hex') : DUMMY_SALT, KEY_LEN);
  return valid && timingSafeEqual(key, expected);
}

/** sets a password; a one-time password must be replaced at the next login */
export async function setPassword(db: DB, userId: number, password: string, oneTime = false) {
  db.prepare('UPDATE users SET password_hash = ?, password_changed_at = ?, must_change_password = ? WHERE id = ?').run(
    await hashPassword(password),
    oneTime ? null : Date.now(),
    oneTime ? 1 : 0,
    userId,
  );
}

export const usernameTaken = (db: DB, username: string) =>
  !!db.prepare('SELECT 1 FROM users WHERE username = ?').get(username);

export const emailTaken = (db: DB, email: string, exceptId?: number) =>
  !!db.prepare('SELECT 1 FROM users WHERE email = ? AND id IS NOT ?').get(email, exceptId ?? null);

const OTP_ALPHABET = 'abcdefghjkmnpqrstuvwxyz23456789';
export function generateOneTimePassword(): string {
  const group = () => Array.from({ length: 4 }, () => OTP_ALPHABET[randomInt(OTP_ALPHABET.length)]).join('');
  return `${group()}-${group()}-${group()}`;
}

export function createSession(db: DB, userId: number): string {
  const token = randomBytes(32).toString('hex');
  const now = Date.now();
  db.prepare('DELETE FROM sessions WHERE expires_at <= ?').run(now);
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
    await setPassword(db, row.id, password);
    deleteUserSessions(db, row.id);
  }
}
