import { DatabaseSync } from 'node:sqlite';

const MIGRATIONS: string[] = [
  `
  CREATE TABLE users (
    id INTEGER PRIMARY KEY,
    username TEXT NOT NULL UNIQUE COLLATE NOCASE,
    display_name TEXT NOT NULL,
    email TEXT NOT NULL UNIQUE COLLATE NOCASE,
    password_hash TEXT,
    password_changed_at INTEGER,
    must_change_password INTEGER NOT NULL DEFAULT 0,
    is_admin INTEGER NOT NULL DEFAULT 0,
    oidc_issuer TEXT,
    oidc_sub TEXT,
    oidc_email TEXT,
    last_login_at INTEGER,
    deleted_at INTEGER,
    created_at INTEGER NOT NULL,
    UNIQUE (oidc_issuer, oidc_sub)
  );
  CREATE TABLE settings (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL
  );
  CREATE TABLE sessions (
    token TEXT PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(id),
    created_at INTEGER NOT NULL,
    expires_at INTEGER NOT NULL
  );
  CREATE TABLE tables (
    id INTEGER PRIMARY KEY,
    name TEXT NOT NULL,
    host_id INTEGER NOT NULL REFERENCES users(id),
    settings_json TEXT NOT NULL,
    scoring_mode TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'open',
    dealer_id INTEGER,
    hand_no INTEGER NOT NULL DEFAULT 0,
    bock_remaining INTEGER NOT NULL DEFAULT 0,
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
    kind TEXT NOT NULL,            -- passed | game | ramsch
    game TEXT,                     -- C S H D grand null ramsch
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
    role TEXT NOT NULL,            -- declarer | defender | ramsch | passed | out
    card_points INTEGER,
    tricks INTEGER,
    delta INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY (hand_id, user_id)
  );
  CREATE INDEX hand_players_user ON hand_players(user_id);
  `,
  `ALTER TABLE users ADD COLUMN locale TEXT`,
];

export type DB = DatabaseSync;

export function openDb(path: string): DB {
  const db = new DatabaseSync(path);
  db.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;');
  const version = (db.prepare('PRAGMA user_version').get() as { user_version: number }).user_version;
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
  if (!(e instanceof Error) || (e as { errcode?: number }).errcode !== SQLITE_CONSTRAINT_UNIQUE) return null;
  return /UNIQUE constraint failed: (\S+)/.exec(e.message)?.[1] ?? '';
}
