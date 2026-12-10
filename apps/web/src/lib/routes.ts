/** what a table route shows; every one of them stays on the same table connection */
export type TableTab = 'table' | 'liste' | 'auswertung';
export type AdminTab = 'users' | 'auth';

export type Route =
  | { name: 'table'; tableId: number; view: TableTab; handNo: number | null; playerId: number | null }
  | { name: 'stats'; userId: number | null }
  | { name: 'admin'; tab: AdminTab }
  | { name: 'account' | 'settings' | 'deck' | 'archive' | 'newTable' | 'lobby' };

const table = (id: number) => `#/table/${id}`;
const tab = (id: number, view: TableTab, handNo?: number | null) =>
  view === 'table' ? table(id) : `${table(id)}/${view}${handNo ? `/${handNo}` : ''}`;

/** Hash links of the app; build every link with these instead of writing paths by hand. */
export const links = {
  lobby: '#/',
  newTable: '#/new',
  archive: '#/archiv',
  settings: '#/settings',
  deck: '#/deck',
  account: '#/account',
  stats: (userId?: number) => (userId === undefined ? '#/stats' : `#/stats/${userId}`),
  admin: (t: AdminTab) => `#/admin/${t}`,
  table,
  liste: (id: number, handNo?: number | null) => tab(id, 'liste', handNo),
  auswertung: (id: number) => tab(id, 'auswertung'),
  /** a table tab, e.g. to return to from a player card */
  tab,
  player: (id: number, view: Exclude<TableTab, 'table'>, playerId: number, handNo?: number | null) =>
    `${tab(id, view, handNo)}/spieler/${playerId}`,
};

const TABLE_RE = /^#\/table\/(\d+)(?:\/(liste|auswertung)(?:\/(\d+))?(?:\/spieler\/(\d+))?)?/;
const STATS_RE = /^#\/stats(?:\/(\d+))?/;
const num = (s: string | undefined) => (s ? +s : null);
const isTab = (s: string | undefined): s is 'liste' | 'auswertung' => s === 'liste' || s === 'auswertung';

/** the screen a location hash points at; anything unknown is the lobby */
export function parseRoute(hash: string): Route {
  const t = TABLE_RE.exec(hash);
  if (t) {
    return {
      name: 'table',
      tableId: Number(t[1]),
      view: isTab(t[2]) ? t[2] : 'table',
      handNo: num(t[3]),
      playerId: num(t[4]),
    };
  }
  const s = STATS_RE.exec(hash);
  if (s) return { name: 'stats', userId: num(s[1]) };
  if (hash.startsWith(links.account)) return { name: 'account' };
  if (hash.startsWith('#/admin'))
    return { name: 'admin', tab: hash.startsWith(links.admin('auth')) ? 'auth' : 'users' };
  if (hash.startsWith(links.settings)) return { name: 'settings' };
  if (hash.startsWith(links.deck)) return { name: 'deck' };
  if (hash.startsWith(links.archive)) return { name: 'archive' };
  if (hash.startsWith(links.newTable)) return { name: 'newTable' };
  return { name: 'lobby' };
}

export const go = (to: string) => {
  location.hash = to;
};
