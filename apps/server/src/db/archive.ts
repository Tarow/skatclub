import type { ArchivedList, ArchivedTable } from '@skat/api';
import { type DB, TABLE_STATUS, query } from './db.ts';
import { nameSql } from './users.ts';

/** closed tables per request of the archive; it loads more while scrolling */
export const ARCHIVE_PAGE = 20;

/**
 * SQL for whether the member row `me` left its table early: someone else stayed longer. The last one to leave closed
 * the table and did not leave it early.
 */
export const leftEarlySql = (me: string) =>
  `(${me}.left_at IS NOT NULL AND EXISTS (
     SELECT 1 FROM table_members o WHERE o.table_id = ${me}.table_id AND o.user_id != ${me}.user_id
       AND (o.left_at IS NULL OR o.left_at > ${me}.left_at)))`;

/**
 * FROM/WHERE for the archived tables `t` of user `:id`, with their member row `me`: a table counts once the user
 * sat in at least one hand there. Binds `:id` and `:archived`.
 */
export const PLAYED_ARCHIVED_SQL = `FROM tables t JOIN table_members me ON me.table_id = t.id AND me.user_id = :id
  WHERE t.status = :archived AND EXISTS (
    SELECT 1 FROM hand_players hp JOIN hands h ON h.id = hp.hand_id
    WHERE h.table_id = t.id AND hp.user_id = :id AND hp.seat IS NOT NULL)`;

/** when table `t` saw its last game; archived tables are listed and counted by it */
export const LAST_AT_SQL = '(SELECT MAX(h.ended_at) FROM hands h WHERE h.table_id = t.id)';

/** archived tables the user was ever a member of, newest first */
export function archivedFor(db: DB, userId: number, offset: number): ArchivedList {
  const mine = { id: userId, archived: TABLE_STATUS.archived };
  const total = query<{ total: number }>(db, `SELECT COUNT(*) AS total ${PLAYED_ARCHIVED_SQL}`).get(mine)?.total ?? 0;
  const rows = query<Omit<ArchivedTable, 'standings' | 'left'> & { left: number }>(
    db,
    `SELECT t.id, t.name, t.scoring_mode AS scoringMode, t.hand_no AS games,
         ${LAST_AT_SQL} AS lastAt, ${leftEarlySql('me')} AS left
       ${PLAYED_ARCHIVED_SQL} ORDER BY lastAt DESC, t.id DESC LIMIT :limit OFFSET :offset`,
  ).all({ ...mine, limit: ARCHIVE_PAGE, offset });
  const standings = query<ArchivedTable['standings'][number]>(
    db,
    `SELECT hp.user_id AS userId, ${nameSql('u')} AS name, SUM(hp.delta) AS delta
     FROM hand_players hp JOIN hands h ON h.id = hp.hand_id JOIN users u ON u.id = hp.user_id
       LEFT JOIN table_members m ON m.table_id = h.table_id AND m.user_id = hp.user_id
     WHERE h.table_id = ? GROUP BY hp.user_id ORDER BY m.seat_order`,
  );
  return {
    total,
    tables: rows.map((r) => ({
      ...r,
      left: !!r.left,
      standings: standings.all(r.id),
    })),
  };
}
