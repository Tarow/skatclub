import { type DB, query } from './db.ts';
import { iso } from './users.ts';

/**
 * The computer players. They are users so hands and seats can refer to them, but have no login: their usernames
 * contain a character registration does not allow, and they have no account rows. The required email column holds
 * the username too: without an @ it is no address any validated input can ever claim.
 */
const BOTS = [
  { username: '~bot-lotte', displayName: 'Lotte' },
  { username: '~bot-fritz', displayName: 'Fritz' },
] as const;

/** the bot users' ids, created on first use */
export function botIds(db: DB): number[] {
  const find = query<{ id: number }>(db, 'SELECT id FROM users WHERE username = ? AND is_bot = 1');
  return BOTS.map((b) => {
    const found = find.get(b.username);
    if (found) return found.id;
    const now = iso();
    const res = db
      .prepare(
        `INSERT INTO users (username, display_name, email, is_bot, created_at, updated_at) VALUES (?, ?, ?, 1, ?, ?)`,
      )
      .run(b.username, b.displayName, b.username, now, now);
    return Number(res.lastInsertRowid);
  });
}
