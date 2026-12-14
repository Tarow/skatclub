import type { BotLevel, TableSummary } from '@skat/api';
import { type TableSettings, PLAYERS } from '@skat/engine';
import { botIds } from '../db/bots.ts';
import { type DB, TABLE_STATUS, query, tx } from '../db/db.ts';
import { shownName } from '../db/users.ts';
import { assignInviteCode, normalizeInviteCode } from './inviteCode.ts';
import { type DealSource, type TableRow, Table, randomDeals } from './table.ts';

/** The active tables, kept in memory, and the way to an archived one. */
export class TableManager {
  tables = new Map<number, Table>();

  constructor(
    private db: DB,
    private nextDeal: DealSource = randomDeals,
  ) {
    const rows = query<TableRow>(db, 'SELECT * FROM tables WHERE status = ?').all(TABLE_STATUS.active);
    for (const r of rows) this.tables.set(r.id, new Table(db, r, nextDeal));
  }

  /** With `bots`, a training table: the host and two bots, nobody else. */
  create(hostId: number, hostName: string, name: string, settings: TableSettings, bots?: BotLevel): Table {
    if (bots) settings = { ...settings, seats: PLAYERS };
    const t = tx(this.db, () => {
      const res = this.db
        .prepare(
          'INSERT INTO tables (name, host_id, settings_json, scoring_mode, bot_level, created_at) VALUES (?, ?, ?, ?, ?, ?)',
        )
        .run(name, hostId, JSON.stringify(settings), settings.scoringMode, bots ?? null, Date.now());
      assignInviteCode(this.db, Number(res.lastInsertRowid));
      const row = query<TableRow>(this.db, 'SELECT * FROM tables WHERE id = ?').get(res.lastInsertRowid);
      if (!row) throw new Error('table row missing right after insert');
      const table = new Table(this.db, row, this.nextDeal);
      table.join(hostId, hostName);
      if (bots) for (const id of botIds(this.db)) table.join(id, shownName(this.db, id) ?? '?', true);
      return table;
    });
    this.tables.set(t.id, t);
    return t;
  }

  /** an active table, or a fresh read-only copy of an archived one */
  open(id: number): Table | undefined {
    const t = this.tables.get(id);
    if (t) return t;
    const row = query<TableRow>(this.db, 'SELECT * FROM tables WHERE id = ? AND status = ?').get(
      id,
      TABLE_STATUS.archived,
    );
    return row && new Table(this.db, row, this.nextDeal);
  }

  byCode(input: string) {
    const code = normalizeInviteCode(input);
    return [...this.tables.values()].find((t) => !t.archived && !t.bots && t.inviteCode === code);
  }

  /** the lobby as `viewerId` sees it: training tables are private to their owner */
  list(viewerId: number): TableSummary[] {
    return [...this.tables.values()]
      .filter((t) => !t.archived && (!t.bots || t.isMember(viewerId)))
      .map((t) => t.summary());
  }

  drop(t: Table) {
    this.tables.delete(t.id);
  }

  /** re-reads a user's shown name into loaded tables after a rename or deletion */
  refreshName(userId: number): Table[] {
    const name = shownName(this.db, userId);
    if (name === undefined) return [];
    const changed: Table[] = [];
    for (const t of this.tables.values())
      for (const m of t.members)
        if (m.userId === userId && m.name !== name) {
          m.name = name;
          changed.push(t);
        }
    return changed;
  }
}
