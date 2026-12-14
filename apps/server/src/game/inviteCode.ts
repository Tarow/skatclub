import { randomInt } from 'node:crypto';
import { type DB, uniqueViolation } from '../db/db.ts';

/** a court card, a number and a suit in German: "K7 · PIK · 42" is easy to read out at the table */
const CODE_RANKS = ['B', 'D', 'K', 'A'];
const CODE_SUITS = ['KREUZ', 'PIK', 'HERZ', 'KARO'];
const pick = <T>(xs: readonly T[]) => xs[randomInt(xs.length)]!;

/** "K7 · PIK · 42" from the stored form without separators */
export const formatInviteCode = (code: string) => {
  const m = /^([A-Z]\d)([A-Z]+)(\d+)$/.exec(code);
  return m ? `${m[1]} · ${m[2]} · ${m[3]}` : code;
};

/** typed input as stored: upper case, separators dropped */
export const normalizeInviteCode = (input: string) => input.toUpperCase().replace(/[^A-Z0-9]/g, '');

/** gives the table a fresh unique code; the number range widens if the short ones keep colliding */
export function assignInviteCode(db: DB, tableId: number): string {
  for (let i = 0; ; i++) {
    const code = `${pick(CODE_RANKS)}${7 + randomInt(3)}${pick(CODE_SUITS)}${10 + randomInt(i < 50 ? 90 : 9990)}`;
    try {
      db.prepare('UPDATE tables SET invite_code = ? WHERE id = ?').run(code, tableId);
      return code;
    } catch (e) {
      if (uniqueViolation(e) === null) throw e;
    }
  }
}
