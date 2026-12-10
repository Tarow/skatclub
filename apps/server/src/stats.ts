import type { Stats } from '@skat/api';
import { nameSql } from './auth.ts';
import { type DB, query } from './db.ts';

type Row<K extends keyof Stats> = Stats[K] extends (infer R)[] ? R : Stats[K];
/** SQLite has no booleans: `won` comes back as 0/1/NULL */
type WithIntWon<T> = Omit<T, 'won'> & { won: number | null };

const toBool = (n: number | null) => (n === null ? null : n !== 0);

/** recent hands and solo games shown on a player's page */
const RECENT_HANDS = 12;
const LAST_SOLOS = 10;
const VERSUS_PLAYERS = 6;
const PER_TABLE = 8;

/** A player's statistics as seen by `viewerId`; `versus` is about the viewer's games against that player. */
export function statsFor(db: DB, id: number, viewerId: number): Stats | null {
  const user = query<Stats['user']>(
    db,
    `SELECT u.id, ${nameSql('u')} AS username, CASE WHEN u.is_anonymous = 0 THEN u.username END AS handle,
            CAST(unixepoch(u.created_at, 'subsec') * 1000 AS INTEGER) AS createdAt
       FROM users u WHERE u.id = ?`,
  ).get(id);
  if (!user) return null;
  const p = { id, viewer: viewerId };
  // node:sqlite rejects named parameters a statement does not use
  const q = <T>(sql: string) => {
    const st = query<T>(db, sql);
    const args = Object.fromEntries(Object.entries(p).filter(([k]) => sql.includes(`:${k}`)));
    return { get: () => st.get(args), all: () => st.all(args) };
  };
  const summary = q<Stats['summary']>(
    `SELECT
         COUNT(*) FILTER (WHERE hp.seat IS NOT NULL) AS handsPlayed,
         COUNT(*) FILTER (WHERE hp.role = 'declarer') AS declarerGames,
         COUNT(*) FILTER (WHERE hp.role = 'declarer' AND h.won = 1) AS declarerWins,
         COUNT(*) FILTER (WHERE hp.role = 'defender') AS defenderGames,
         COUNT(*) FILTER (WHERE hp.role = 'defender' AND h.won = 0) AS defenderWins,
         COUNT(*) FILTER (WHERE hp.role = 'ramsch') AS ramschHands,
         COUNT(*) FILTER (WHERE hp.role = 'ramsch' AND hp.delta < 0) AS ramschLosses,
         COUNT(*) FILTER (WHERE h.kontra_id = hp.user_id) AS kontraGiven,
         COALESCE(SUM(hp.delta), 0) AS totalDelta,
         COALESCE(MIN(hp.delta), 0) AS worstHand,
         ROUND(AVG(hp.card_points) FILTER (WHERE hp.role = 'declarer' AND h.game != 'null'), 1) AS avgDeclarerPoints,
         ROUND(AVG(h.bid) FILTER (WHERE hp.role = 'declarer')) AS avgBid,
         COUNT(DISTINCT h.table_id) AS tables
       FROM hand_players hp JOIN hands h ON h.id = hp.hand_id WHERE hp.user_id = :id`,
  ).get();
  // an aggregate without GROUP BY always yields one row
  if (!summary) throw new Error('stats summary returned no row');
  const byGame = q<Row<'byGame'>>(
    `SELECT h.game, COUNT(*) AS games, SUM(h.won) AS wins
       FROM hand_players hp JOIN hands h ON h.id = hp.hand_id
       WHERE hp.user_id = :id AND hp.role = 'declarer' GROUP BY h.game ORDER BY games DESC`,
  ).all();
  const recent = q<WithIntWon<Row<'recent'>>>(
    `SELECT t.name AS tableName, h.table_id AS tableId, h.hand_no AS handNo, h.kind, h.game, hp.role,
              h.won, h.final_value AS value, hp.delta, h.ended_at AS endedAt
       FROM hand_players hp JOIN hands h ON h.id = hp.hand_id JOIN tables t ON t.id = h.table_id
       WHERE hp.user_id = :id AND hp.seat IS NOT NULL ORDER BY h.ended_at DESC LIMIT ${RECENT_HANDS}`,
  )
    .all()
    .map((r) => ({ ...r, won: toBool(r.won) }));
  const lastSolo = q<{ won: number }>(
    `SELECT h.won FROM hand_players hp JOIN hands h ON h.id = hp.hand_id
       WHERE hp.user_id = :id AND hp.role = 'declarer' AND h.kind = 'game'
       ORDER BY h.ended_at DESC LIMIT ${LAST_SOLOS}`,
  )
    .all()
    .map((r) => r.won !== 0);
  // how the viewer fares as a defender when this player is the declarer, and (own stats) against everyone
  const versus = q<Row<'versus'>>(
    `SELECT h.declarer_id AS userId, ${nameSql('u')} AS name, COUNT(*) AS games,
              COUNT(*) FILTER (WHERE h.won = 0) AS wins
       FROM hand_players hp JOIN hands h ON h.id = hp.hand_id JOIN users u ON u.id = h.declarer_id
       WHERE hp.user_id = :viewer AND hp.role = 'defender'
         AND (:viewer = :id OR h.declarer_id = :id)
       GROUP BY h.declarer_id ORDER BY games DESC LIMIT ${VERSUS_PLAYERS}`,
  ).all();
  const perTable = q<Row<'perTable'>>(
    `SELECT h.table_id AS tableId, t.name AS tableName, COALESCE(SUM(hp.delta), 0) AS delta, MAX(h.ended_at) AS lastAt
       FROM hand_players hp JOIN hands h ON h.id = hp.hand_id JOIN tables t ON t.id = h.table_id
       WHERE hp.user_id = :id GROUP BY h.table_id ORDER BY lastAt DESC`,
  ).all();
  return {
    user,
    summary,
    byGame,
    recent,
    lastSolo,
    versus,
    perTable: perTable.slice(0, PER_TABLE).reverse(),
  };
}
