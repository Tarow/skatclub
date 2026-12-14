import { ARCHIVE_REASONS, BOT_LEVELS, HAND_ROLES } from '@skat/api';
import { type HandResult, GAME_KEYS } from '@skat/engine';
import { DatabaseSync, type SQLInputValue } from 'node:sqlite';

/** `tables.status`: active tables are loaded at startup, archived ones are read-only */
export const TABLE_STATUS = { active: 'active', archived: 'archived' } as const;
export type TableStatus = (typeof TABLE_STATUS)[keyof typeof TABLE_STATUS];
const HAND_KINDS: readonly HandResult['kind'][] = ['passed', 'game', 'ramsch'];

/** a constant from the code as an SQL string literal; never use it for input */
export const lit = (v: string) => `'${v.replaceAll("'", "''")}'`;
const oneOf = (values: readonly string[]) => `IN (${values.map(lit).join(', ')})`;

const MIGRATIONS: string[] = [
  `
  CREATE TABLE users (
    id INTEGER PRIMARY KEY,
    username TEXT NOT NULL UNIQUE COLLATE NOCASE,
    display_name TEXT NOT NULL,
    email TEXT NOT NULL UNIQUE COLLATE NOCASE,
    email_verified INTEGER NOT NULL DEFAULT 0,
    image TEXT,
    is_admin INTEGER NOT NULL DEFAULT 0,
    is_anonymous INTEGER NOT NULL DEFAULT 0, -- guest, see guests.ts
    is_bot INTEGER NOT NULL DEFAULT 0,       -- computer player without a login, see bots.ts
    must_change_password INTEGER NOT NULL DEFAULT 0,
    password_changed_at INTEGER,
    oidc_email TEXT,
    locale TEXT,
    last_login_at INTEGER,
    deleted_at INTEGER,
    created_at TEXT NOT NULL,      -- Better Auth dates are ISO strings
    updated_at TEXT NOT NULL
  );
  CREATE TABLE session (
    id INTEGER PRIMARY KEY,
    token TEXT NOT NULL UNIQUE,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    expires_at TEXT NOT NULL,
    ip_address TEXT,
    user_agent TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );
  CREATE INDEX session_user ON session(user_id);
  CREATE TABLE account (
    id INTEGER PRIMARY KEY,
    account_id TEXT NOT NULL,
    provider_id TEXT NOT NULL,     -- credential | oidc
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    access_token TEXT,
    refresh_token TEXT,
    id_token TEXT,
    access_token_expires_at TEXT,
    refresh_token_expires_at TEXT,
    scope TEXT,
    password TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    UNIQUE (provider_id, account_id)
  );
  CREATE INDEX account_user ON account(user_id);
  CREATE TABLE verification (
    id INTEGER PRIMARY KEY,
    identifier TEXT NOT NULL,
    value TEXT NOT NULL,
    expires_at TEXT NOT NULL,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );
  CREATE INDEX verification_identifier ON verification(identifier);
  CREATE TABLE rate_limit (
    id INTEGER PRIMARY KEY,
    key TEXT NOT NULL UNIQUE,
    count INTEGER NOT NULL,
    last_request INTEGER NOT NULL
  );
  CREATE TABLE settings (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL
  );
  CREATE TABLE tables (
    id INTEGER PRIMARY KEY,
    name TEXT NOT NULL,
    host_id INTEGER NOT NULL REFERENCES users(id),
    settings_json TEXT NOT NULL,
    scoring_mode TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT ${lit(TABLE_STATUS.active)} CHECK (status ${oneOf(Object.values(TABLE_STATUS))}),
    dealer_id INTEGER,
    hand_no INTEGER NOT NULL DEFAULT 0,
    bock_remaining INTEGER NOT NULL DEFAULT 0,
    invite_code TEXT UNIQUE,
    archived_at INTEGER,
    archive_reason TEXT CHECK (archive_reason ${oneOf(ARCHIVE_REASONS)}),
    bot_level TEXT CHECK (bot_level ${oneOf(BOT_LEVELS)}), -- training table against bots; deleted once closed
    created_at INTEGER NOT NULL
  );
  CREATE TABLE table_members (
    table_id INTEGER NOT NULL REFERENCES tables(id),
    user_id INTEGER NOT NULL REFERENCES users(id),
    seat_order INTEGER NOT NULL,
    active INTEGER NOT NULL DEFAULT 1,
    joined_at INTEGER NOT NULL,
    left_at INTEGER,
    PRIMARY KEY (table_id, user_id)
  );
  CREATE TABLE hands (
    id INTEGER PRIMARY KEY,
    table_id INTEGER NOT NULL REFERENCES tables(id),
    hand_no INTEGER NOT NULL,
    seed INTEGER NOT NULL,
    dealer_id INTEGER NOT NULL REFERENCES users(id),
    vh_id INTEGER NOT NULL, mh_id INTEGER NOT NULL, hh_id INTEGER NOT NULL,
    kind TEXT NOT NULL CHECK (kind ${oneOf(HAND_KINDS)}),
    game TEXT CHECK (game ${oneOf(GAME_KEYS)}),
    declarer_id INTEGER,
    bid INTEGER,
    hand_game INTEGER,
    schneider_announced INTEGER, schwarz_announced INTEGER, ouvert INTEGER,
    matadors INTEGER,
    won INTEGER,
    declarer_points INTEGER,
    schneider INTEGER, schwarz INTEGER, overbid INTEGER,
    game_value INTEGER,
    final_value INTEGER,
    kontra_id INTEGER, re INTEGER,
    bock INTEGER NOT NULL,
    sixty_sixty INTEGER,
    bock_triggered INTEGER NOT NULL,
    scoring_mode TEXT NOT NULL,
    started_at INTEGER NOT NULL,
    ended_at INTEGER NOT NULL,
    result_json TEXT NOT NULL,
    record_json TEXT NOT NULL      -- full replayable hand: deal, bid log, skat, discards, tricks, timestamps
  );
  CREATE INDEX hands_table ON hands(table_id, hand_no);
  CREATE INDEX hands_declarer ON hands(declarer_id);
  CREATE TABLE hand_players (
    hand_id INTEGER NOT NULL REFERENCES hands(id),
    user_id INTEGER NOT NULL REFERENCES users(id),
    seat INTEGER,                  -- 0 VH, 1 MH, 2 HH, NULL = sat out
    role TEXT NOT NULL CHECK (role ${oneOf(HAND_ROLES)}),
    card_points INTEGER,
    tricks INTEGER,
    delta INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY (hand_id, user_id)
  );
  CREATE INDEX hand_players_user ON hand_players(user_id);
  CREATE INDEX table_members_user ON table_members(user_id);
  `,
];

export type DB = DatabaseSync;

type Named = Record<string, SQLInputValue>;
type Params = SQLInputValue[] | [named: Named];
const isNamed = (p: Params): p is [Named] =>
  p.length === 1 && typeof p[0] === 'object' && p[0] !== null && !ArrayBuffer.isView(p[0]);

export interface Query<T> {
  get(...params: Params): T | undefined;
  all(...params: Params): T[];
}

/**
 * A prepared statement whose rows the caller describes. node:sqlite returns untyped rows, so this is the one place
 * they are cast: keep T in line with the selected columns.
 */
export function query<T>(db: DB, sql: string): Query<T> {
  const st = db.prepare(sql);
  return {
    get: (...p) => (isNamed(p) ? st.get(p[0]) : st.get(...p)) as T | undefined,
    all: (...p) => (isNamed(p) ? st.all(p[0]) : st.all(...p)) as T[],
  };
}

export function openDb(path: string): DB {
  const db = new DatabaseSync(path);
  db.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;');
  const version = query<{ user_version: number }>(db, 'PRAGMA user_version').get()?.user_version ?? 0;
  for (let v = version; v < MIGRATIONS.length; v++)
    tx(db, () => {
      db.exec(MIGRATIONS[v]!);
      db.exec(`PRAGMA user_version = ${v + 1}`);
    });
  return db;
}

export function tx<T>(db: DB, fn: () => T): T {
  db.exec('BEGIN');
  try {
    const r = fn();
    db.exec('COMMIT');
    return r;
  } catch (e) {
    db.exec('ROLLBACK');
    throw e;
  }
}

const SQLITE_CONSTRAINT_UNIQUE = 2067;

/** the column of a violated UNIQUE constraint, e.g. "users.email", or null for any other error */
export function uniqueViolation(e: unknown): string | null {
  if (!(e instanceof Error) || !('errcode' in e) || e.errcode !== SQLITE_CONSTRAINT_UNIQUE) return null;
  return /UNIQUE constraint failed: (\S+)/.exec(e.message)?.[1] ?? '';
}
