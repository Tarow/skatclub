import type { HandRole, MyStats, Stats } from '@skat/api';
import { type GameKey, type ScoringModeId, MIN_SEATS, SCORING_MODE_IDS, SUITS } from '@skat/engine';
import type { SQLInputValue } from 'node:sqlite';
import { leftEarlySql } from './archive.ts';
import { type DB, TABLE_STATUS, lit, query } from './db.ts';
import { nameSql } from './users.ts';

type Row<K extends keyof Stats> = Stats[K] extends (infer R)[] ? R : Stats[K];
type Rec = MyStats['defender'];

const role = (r: HandRole) => `hp.role = ${lit(r)}`;
const gameIs = (k: GameKey) => `h.game = ${lit(k)}`;
const SUIT_GAME = `h.game IN (${SUITS.map(lit).join(', ')})`;

/** training hands count nowhere; once closed their tables are deleted, until then they are filtered out */
export const COUNTED_HAND = 'h.table_id NOT IN (SELECT id FROM tables WHERE bot_level IS NOT NULL)';

const LAST_SOLOS = 10;
const MINUTE = 60_000;

/** statements bound to the same named parameters; node:sqlite rejects named parameters a statement does not use */
const named =
  (db: DB, p: Record<string, SQLInputValue>) =>
  <T>(sql: string) => {
    const st = query<T>(db, sql);
    const args = Object.fromEntries(Object.entries(p).filter(([k]) => sql.includes(`:${k}`)));
    return { get: () => st.get(args), all: () => st.all(args) };
  };

/** A player's numbers for the player card. */
export function statsFor(db: DB, id: number): Stats | null {
  const user = query<Stats['user']>(
    db,
    `SELECT u.id, ${nameSql('u')} AS username, CASE WHEN u.is_anonymous = 0 THEN u.username END AS handle,
            CAST(unixepoch(u.created_at, 'subsec') * 1000 AS INTEGER) AS createdAt
       FROM users u WHERE u.id = ?`,
  ).get(id);
  if (!user) return null;
  const q = named(db, { id });
  const summary = q<Stats['summary']>(
    `SELECT
         COUNT(*) FILTER (WHERE hp.seat IS NOT NULL) AS handsPlayed,
         COUNT(*) FILTER (WHERE ${role('declarer')}) AS declarerGames,
         COUNT(*) FILTER (WHERE ${role('declarer')} AND h.won = 1) AS declarerWins,
         COUNT(*) FILTER (WHERE ${role('defender')}) AS defenderGames,
         COUNT(*) FILTER (WHERE ${role('defender')} AND h.won = 0) AS defenderWins,
         COUNT(*) FILTER (WHERE ${role('ramsch')}) AS ramschHands,
         COUNT(*) FILTER (WHERE ${role('ramsch')} AND hp.delta < 0) AS ramschLosses,
         COUNT(*) FILTER (WHERE h.kontra_id = hp.user_id) AS kontraGiven,
         COALESCE(SUM(hp.delta), 0) AS totalDelta,
         COALESCE(MIN(hp.delta), 0) AS worstHand,
         ROUND(AVG(hp.card_points) FILTER (WHERE ${role('declarer')} AND NOT ${gameIs('null')}), 1) AS avgDeclarerPoints,
         ROUND(AVG(h.bid) FILTER (WHERE ${role('declarer')})) AS avgBid,
         COUNT(DISTINCT h.table_id) AS tables
       FROM hand_players hp JOIN hands h ON h.id = hp.hand_id WHERE hp.user_id = :id AND ${COUNTED_HAND}`,
  ).get();
  // an aggregate without GROUP BY always yields one row
  if (!summary) throw new Error('stats summary returned no row');
  const byGame = q<Row<'byGame'>>(
    `SELECT h.game, COUNT(*) AS games, SUM(h.won) AS wins
       FROM hand_players hp JOIN hands h ON h.id = hp.hand_id
       WHERE hp.user_id = :id AND ${role('declarer')} AND ${COUNTED_HAND} GROUP BY h.game ORDER BY games DESC`,
  ).all();
  return { user, summary, byGame };
}

/** The viewer's own numbers; `year` 0 is all years, `tz` the viewer's offset from UTC in minutes. */
export function myStatsFor(db: DB, id: number, year: number, tz: number): MyStats {
  const shift = tz * MINUTE;
  const from = year ? Date.UTC(year, 0, 1) - shift : Number.MIN_SAFE_INTEGER;
  const to = year ? Date.UTC(year + 1, 0, 1) - shift : Number.MAX_SAFE_INTEGER;
  const q = named(db, { id, from, to, shift, archived: TABLE_STATUS.archived });
  const mine = `FROM hand_players hp JOIN hands h ON h.id = hp.hand_id
    WHERE hp.user_id = :id AND h.ended_at >= :from AND h.ended_at < :to AND ${COUNTED_HAND}`;
  const years = q<{ year: number }>(
    `SELECT DISTINCT CAST(strftime('%Y', (h.ended_at + :shift) / 1000, 'unixepoch') AS INTEGER) AS year
       FROM hand_players hp JOIN hands h ON h.id = hp.hand_id
       WHERE hp.user_id = :id AND hp.seat IS NOT NULL AND ${COUNTED_HAND} ORDER BY year DESC`,
  )
    .all()
    .map((r) => r.year);

  const decl = role('declarer');
  // games and wins for each record: one COUNT for when it applies, one for when the viewer's side won as well
  const records = {
    declarer: [decl, 'h.won = 1'],
    defender: [role('defender'), 'h.won = 0'],
    suit: [`${decl} AND ${SUIT_GAME}`, 'h.won = 1'],
    grand: [`${decl} AND ${gameIs('grand')}`, 'h.won = 1'],
    null: [`${decl} AND ${gameIs('null')}`, 'h.won = 1'],
    hand: [`${decl} AND h.hand_game = 1`, 'h.won = 1'],
    kontra: ['h.kontra_id = hp.user_id', 'h.won = 0'],
    re: [`${decl} AND h.re = 1`, 'h.won = 1'],
  } as const;
  const counts = Object.entries(records).map(
    ([k, [when, won]]) =>
      `COUNT(*) FILTER (WHERE ${when}) AS ${k}_games, COUNT(*) FILTER (WHERE ${when} AND ${won}) AS ${k}_wins`,
  );
  const row = q<Record<string, number | null>>(
    `SELECT COUNT(*) FILTER (WHERE ${role('declarer')} OR ${role('defender')}) AS games,
         COUNT(DISTINCT CASE WHEN hp.seat IS NOT NULL THEN h.table_id END) AS tables,
         COUNT(*) FILTER (WHERE ${decl} AND h.overbid = 1 AND h.won = 0) AS overbid,
         ROUND(AVG(h.bid) FILTER (WHERE ${decl})) AS avgBid,
         ${counts.join(', ')}
       ${mine}`,
  ).get();
  // an aggregate without GROUP BY always yields one row
  if (!row) throw new Error('stats returned no row');
  const rec = (k: keyof typeof records): Rec => ({ games: row[`${k}_games`] ?? 0, wins: row[`${k}_wins`] ?? 0 });

  type Highest = NonNullable<MyStats['declarer']['highest']>;
  const solos = q<{ won: number } & Highest>(
    `SELECT h.won, h.game_value AS value, h.game ${mine} AND ${decl} ORDER BY h.ended_at, h.id`,
  ).all();
  let streak = 0;
  let longestStreak = 0;
  let highest: Highest | null = null;
  for (const s of solos) {
    streak = s.won ? streak + 1 : 0;
    longestStreak = Math.max(longestStreak, streak);
    if (s.won && (!highest || s.value > highest.value)) highest = { value: s.value, game: s.game };
  }

  // finished tables count in the year of their last game; the archive lists them the same way
  const tables = q<{ id: number; name: string; mode: ScoringModeId; lastAt: number; left: number }>(
    `SELECT * FROM (
       SELECT t.id, t.name, t.scoring_mode AS mode, ${leftEarlySql('me')} AS left,
              (SELECT MAX(h.ended_at) FROM hands h WHERE h.table_id = t.id) AS lastAt
         FROM tables t JOIN table_members me ON me.table_id = t.id AND me.user_id = :id
         WHERE t.status = :archived AND EXISTS (
           SELECT 1 FROM hand_players hp JOIN hands h ON h.id = hp.hand_id
           WHERE h.table_id = t.id AND hp.user_id = :id AND hp.seat IS NOT NULL))
     WHERE lastAt >= :from AND lastAt < :to ORDER BY lastAt, id`,
  ).all();
  const totals = new Map<number, { userId: number; delta: number }[]>();
  for (const r of q<{ tableId: number; userId: number; delta: number }>(
    `SELECT h.table_id AS tableId, hp.user_id AS userId, SUM(hp.delta) AS delta
         FROM hand_players hp JOIN hands h ON h.id = hp.hand_id
         WHERE h.table_id IN (SELECT table_id FROM table_members WHERE user_id = :id)
         GROUP BY h.table_id, hp.user_id`,
  ).all())
    totals.set(r.tableId, [...(totals.get(r.tableId) ?? []), r]);

  const places: number[] = Array(MIN_SEATS).fill(0);
  const modes = new Map<ScoringModeId, MyStats['modes'][number]['tables']>();
  for (const t of tables) {
    const standings = totals.get(t.id) ?? [];
    const delta = standings.find((s) => s.userId === id)?.delta ?? 0;
    if (!modes.has(t.mode)) modes.set(t.mode, []);
    modes.get(t.mode)!.push({ id: t.id, name: t.name, lastAt: t.lastAt, delta });
    // someone who left early has no place; a higher delta is better in every scoring mode, ties share a place
    if (t.left) continue;
    while (places.length < standings.length) places.push(0);
    places[standings.filter((s) => s.delta > delta).length]!++;
  }

  return {
    years,
    games: row.games ?? 0,
    tables: row.tables ?? 0,
    declarer: {
      ...rec('declarer'),
      overbid: row.overbid ?? 0,
      avgBid: row.avgBid ?? null,
      last: solos.slice(-LAST_SOLOS).map((s) => s.won === 1),
      longestStreak,
      highest,
    },
    defender: rec('defender'),
    kinds: { suit: rec('suit'), grand: rec('grand'), null: rec('null'), hand: rec('hand') },
    kontra: rec('kontra'),
    re: rec('re'),
    places,
    modes: SCORING_MODE_IDS.filter((m) => modes.has(m)).map((m) => ({ id: m, tables: modes.get(m)! })),
  };
}
