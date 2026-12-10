import { describe, expect, it } from 'vitest';
import { guestRoute, links, parseRoute } from './routes';

describe('parseRoute', () => {
  it('reads every table view, with game and player', () => {
    expect(parseRoute(links.table(7))).toEqual({
      name: 'table',
      tableId: 7,
      view: 'table',
      handNo: null,
      playerId: null,
      invite: null,
    });
    expect(links.table(7, 'K7 · PIK · 42')).toBe('#/table/7?invite=K7PIK42');
    expect(parseRoute(links.table(7, 'K7 · PIK · 42'))).toMatchObject({ view: 'table', invite: 'K7PIK42' });
    expect(parseRoute(links.liste(7))).toMatchObject({ view: 'liste', handNo: null });
    expect(parseRoute(links.liste(7, 3))).toMatchObject({ view: 'liste', handNo: 3 });
    expect(parseRoute(links.auswertung(7))).toMatchObject({ view: 'auswertung' });
    expect(parseRoute(links.player(7, 'liste', 12, 3))).toMatchObject({ view: 'liste', handNo: 3, playerId: 12 });
    expect(parseRoute(links.player(7, 'auswertung', 12))).toMatchObject({ view: 'auswertung', playerId: 12 });
  });

  it('builds the way back from a player card to the tab it was opened on', () => {
    expect(links.tab(7, 'table')).toBe(links.table(7));
    expect(links.tab(7, 'liste', 3)).toBe(links.liste(7, 3));
    expect(links.tab(7, 'auswertung', null)).toBe(links.auswertung(7));
  });

  it('reads the app screens', () => {
    expect(parseRoute(links.stats())).toEqual({ name: 'stats', userId: null });
    expect(parseRoute(links.stats(4))).toEqual({ name: 'stats', userId: 4 });
    expect(parseRoute(links.admin('auth'))).toEqual({ name: 'admin', tab: 'auth' });
    expect(parseRoute(links.admin('users'))).toEqual({ name: 'admin', tab: 'users' });
    expect(parseRoute('#/admin')).toEqual({ name: 'admin', tab: 'users' });
    expect(parseRoute(links.account)).toEqual({ name: 'account' });
    expect(parseRoute(links.settings)).toEqual({ name: 'settings' });
    expect(parseRoute(links.deck)).toEqual({ name: 'deck' });
    expect(parseRoute(links.archive)).toEqual({ name: 'archive' });
    expect(parseRoute(links.newTable)).toEqual({ name: 'newTable' });
  });

  it('keeps guests on the screens they may use', () => {
    expect(guestRoute(parseRoute(links.table(7)))).toMatchObject({ name: 'table', tableId: 7 });
    expect(guestRoute(parseRoute(links.settings))).toEqual({ name: 'settings' });
    for (const to of [links.stats(), links.account, links.archive, links.newTable, links.admin('users')])
      expect(guestRoute(parseRoute(to))).toEqual({ name: 'lobby' });
  });

  it('keeps the screen when the hash carries flags', () => {
    expect(parseRoute(`${links.account}?linked=1`)).toEqual({ name: 'account' });
  });

  it('falls back to the lobby', () => {
    expect(parseRoute(links.lobby)).toEqual({ name: 'lobby' });
    expect(parseRoute('')).toEqual({ name: 'lobby' });
    expect(parseRoute('#/nowhere')).toEqual({ name: 'lobby' });
  });
});
