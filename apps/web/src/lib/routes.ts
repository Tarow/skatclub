/** what a table route shows; every one of them stays on the same table connection */
export type TableTab = 'table' | 'sheet' | 'evaluation';
export type AdminTab = 'users' | 'auth';

export type Route =
  | {
      name: 'table';
      tableId: number;
      view: TableTab;
      handNo: number | null;
      playerId: number | null;
      /** the invite code a shared link carries; guests need it to join */
      invite: string | null;
    }
  /** year: the period filter, null for all years */
  | { name: 'stats'; year: number | null }
  | { name: 'admin'; tab: AdminTab }
  | { name: 'account' | 'settings' | 'deck' | 'archive' | 'newTable' | 'lobby' };

const table = (id: number, invite?: string) =>
  `#/table/${id}${invite ? `?invite=${invite.replace(/[^A-Za-z0-9]/g, '')}` : ''}`;
const tab = (id: number, view: TableTab, handNo?: number | null) =>
  view === 'table' ? table(id) : `${table(id)}/${view}${handNo ? `/${handNo}` : ''}`;

/** Hash links of the app; build every link with these instead of writing paths by hand. */
export const links = {
  lobby: '#/',
  newTable: '#/new',
  archive: '#/archive',
  settings: '#/settings',
  deck: '#/deck',
  account: '#/account',
  stats: (year?: number | null) => (year ? `#/stats?year=${year}` : '#/stats'),
  admin: (t: AdminTab) => `#/admin/${t}`,
  table,
  scoreSheet: (id: number, handNo?: number | null) => tab(id, 'sheet', handNo),
  evaluation: (id: number) => tab(id, 'evaluation'),
  /** a table tab, e.g. to return to from a player card */
  tab,
  player: (id: number, view: Exclude<TableTab, 'table'>, playerId: number, handNo?: number | null) =>
    `${tab(id, view, handNo)}/player/${playerId}`,
};

const TABLE_RE = /^#\/table\/(\d+)(?:\/(sheet|evaluation)(?:\/(\d+))?(?:\/player\/(\d+))?)?/;
const num = (s: string | undefined) => (s ? +s : null);
const isTab = (s: string | undefined): s is 'sheet' | 'evaluation' => s === 'sheet' || s === 'evaluation';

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
      invite: new URLSearchParams(hash.split('?')[1] ?? '').get('invite'),
    };
  }
  if (/^#\/stats(?:\?|$)/.test(hash)) {
    const year = Number(new URLSearchParams(hash.split('?')[1] ?? '').get('year'));
    return { name: 'stats', year: Number.isInteger(year) && year > 0 ? year : null };
  }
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

const GUEST_SCREENS: ReadonlySet<Route['name']> = new Set(['table', 'settings', 'deck', 'lobby']);

/** guests only play at the tables they were invited to; any other screen shows their lobby */
export const guestRoute = (route: Route): Route => (GUEST_SCREENS.has(route.name) ? route : { name: 'lobby' });
