import { type Account, type LocaleId, OIDC_PROVIDER } from '@skat/api';
import { type AuthEnv, isEnvAdmin } from '../config.ts';
import { type DB, query } from './db.ts';
import { COUNTED_HAND } from './stats.ts';
import { CREDENTIAL_PROVIDER } from './users.ts';

interface AccountRow {
  id: number;
  username: string;
  display_name: string;
  email: string;
  has_password: number;
  password_changed_at: number | null;
  must_change_password: number;
  is_admin: number;
  is_anonymous: number;
  oidc_linked: number;
  oidc_email: string | null;
  last_login_at: number | null;
  hands_played: number;
  locale: LocaleId | null;
  created_at: string;
}

const ACCOUNT_SQL = `SELECT u.*,
    EXISTS (SELECT 1 FROM account a WHERE a.user_id = u.id AND a.provider_id = :credential) AS has_password,
    EXISTS (SELECT 1 FROM account a WHERE a.user_id = u.id AND a.provider_id = :oidc) AS oidc_linked,
    (SELECT COUNT(*) FROM hand_players hp JOIN hands h ON h.id = hp.hand_id
      WHERE hp.user_id = u.id AND hp.seat IS NOT NULL AND ${COUNTED_HAND}) AS hands_played
  FROM users u WHERE u.deleted_at IS NULL AND u.is_bot = 0`;

/** Undeleted accounts as the API shows them; guests included, since they read their own. Bots are no accounts. */
export function accounts(db: DB, env: AuthEnv) {
  const providers = { credential: CREDENTIAL_PROVIDER, oidc: OIDC_PROVIDER };
  const byId = query<AccountRow>(db, `${ACCOUNT_SQL} AND u.id = :id`);
  const members = query<AccountRow>(db, `${ACCOUNT_SQL} AND u.is_anonymous = 0 ORDER BY u.display_name COLLATE NOCASE`);
  const admins = query<{ n: number }>(db, 'SELECT COUNT(*) AS n FROM users WHERE is_admin = 1 AND deleted_at IS NULL');

  const toAccount = (r: AccountRow): Account => ({
    id: r.id,
    username: r.username,
    displayName: r.display_name,
    email: r.email,
    isAdmin: !!r.is_admin,
    isEnvAdmin: isEnvAdmin(env, r.username),
    isGuest: !!r.is_anonymous,
    mustChangePassword: !!r.must_change_password,
    hasPassword: !!r.has_password,
    passwordChangedAt: r.password_changed_at,
    oidc: { linked: !!r.oidc_linked, email: r.oidc_linked ? r.oidc_email : null },
    lastLoginAt: r.last_login_at,
    handsPlayed: r.hands_played,
    locale: r.locale,
    createdAt: Date.parse(r.created_at),
  });

  return {
    get(id: number): Account | undefined {
      const r = byId.get({ ...providers, id });
      return r && toAccount(r);
    },
    /** every account an admin manages; guests come and go on their own */
    members: () => members.all(providers).map(toAccount),
    adminCount: () => admins.get()?.n ?? 0,
  };
}
export type Accounts = ReturnType<typeof accounts>;

/** runs inside the caller's transaction; returns whether the shown name changed */
export function updateProfile(db: DB, id: number, p: { email?: string; displayName?: string }) {
  if (p.email !== undefined) db.prepare('UPDATE users SET email = ? WHERE id = ?').run(p.email, id);
  if (p.displayName === undefined) return false;
  db.prepare('UPDATE users SET display_name = ? WHERE id = ?').run(p.displayName, id);
  return true;
}
