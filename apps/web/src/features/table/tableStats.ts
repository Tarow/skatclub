import { GAME_KEYS, type GameKey, type GameResult, bockTriggered, gameKey } from '@skat/engine';
import type { TableView } from '@skat/api';

interface PlayerAtTable {
  /** the table total as booked: higher is better in every scoring mode */
  delta: number;
  soloPlayed: number;
  soloWon: number;
  /** highest value of a game this player won as declarer */
  best: number | null;
}

/** Everything the evaluation and the player card show about one table, read from its score sheet. */
export function tableStats(t: TableView) {
  const games = t.scores.filter((r) => r.result.kind !== 'passed').length;
  // each trigger earns one Bockrunde; rounds earned while others are pending are played back to back
  const bockRounds = t.scores.filter((r) => bockTriggered(r.result, t.settings)).length;
  const ramsch = t.scores.filter((r) => r.result.kind === 'ramsch').length;

  let top: { result: GameResult; declarerId: number } | null = null;
  const byGame = new Map<GameKey, number>(GAME_KEYS.map((k) => [k, 0]));
  const players = new Map<number, PlayerAtTable>();
  const player = (id: number) => {
    let p = players.get(id);
    if (!p) players.set(id, (p = { delta: t.totals[id] ?? 0, soloPlayed: 0, soloWon: 0, best: null }));
    return p;
  };
  for (const id of t.members.map((x) => x.userId)) player(id);

  for (const row of t.scores) {
    const r = row.result;
    if (r.kind === 'ramsch') byGame.set('ramsch', byGame.get('ramsch')! + 1);
    if (r.kind !== 'game') continue;
    const key = gameKey(r.game);
    byGame.set(key, byGame.get(key)! + 1);
    const id = row.players[r.declarer]!;
    const p = player(id);
    p.soloPlayed++;
    if (r.won) {
      p.soloWon++;
      p.best = Math.max(p.best ?? 0, r.finalValue);
    }
    if (!top || r.finalValue > top.result.finalValue) top = { result: r, declarerId: id };
  }

  return { games, bockRounds, ramsch, top, players, byGame: GAME_KEYS.map((k) => ({ key: k, count: byGame.get(k)! })) };
}
