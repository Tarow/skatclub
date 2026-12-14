import { describe, expect, it } from 'vitest';
import { type Card, type GameType, type Seat, deal, legalCards, rng, trickWinner } from '@skat/engine';
import { CARDS, POINTS, cardsOf, legalMask, maskOf, modelOf, winnerOf } from '../src/model.ts';
import { type Goal, type Position, Solver, advance, toMove } from '../src/solver.ts';

const GAMES: GameType[] = [
  { kind: 'grand' },
  { kind: 'null' },
  { kind: 'ramsch' },
  ...(['C', 'S', 'H', 'D'] as const).map((trump) => ({ kind: 'suit', trump }) as const),
];

describe('model', () => {
  it('agrees with the engine on legal cards and trick winners', () => {
    const r = rng(5);
    for (let i = 0; i < 3000; i++) {
      const g = GAMES[i % GAMES.length]!;
      const m = modelOf(g);
      const d = deal(i);
      const hand = d.hands[0];
      const trick = [d.hands[1][Math.floor(r() * 10)]!, d.hands[2][Math.floor(r() * 10)]!].slice(0, i % 3);
      const legal = cardsOf(legalMask(m, maskOf(hand), trick.length ? CARDS.indexOf(trick[0]!) : -1));
      expect(new Set(legal)).toEqual(new Set(legalCards(hand, trick, g)));
      const full: Card[] = [d.hands[0][i % 10]!, d.hands[1][(i * 3) % 10]!, d.hands[2][(i * 7) % 10]!];
      expect(
        winnerOf(
          m,
          full.map((c) => CARDS.indexOf(c)),
        ),
      ).toBe(trickWinner(full, g));
    }
  });
});

/** Plain minimax over every legal card: the reference the pruned search must match. */
function bruteForce(g: GameType, goal: Goal, p: Position): number {
  const m = modelOf(g);
  const seat = toMove(p);
  const legal = legalMask(m, p.hands[seat], p.trick.length ? p.trick[0]! : -1);
  if ((p.hands[0] | p.hands[1] | p.hands[2]) === 0) return 0;
  const vals = cardsOf(legal).map((c) => {
    const { pos, gained } = advance(m, goal, p, CARDS.indexOf(c));
    return gained + bruteForce(g, goal, pos);
  });
  return goal.maximizer[seat] ? Math.max(...vals) : Math.min(...vals);
}

/** The first `tricks` cards of each hand of a deal, with a random leader. */
function endgame(seed: number, tricks: number): Position {
  const d = deal(seed);
  const leader = Math.floor(rng(seed)() * 3) as Seat;
  return { hands: d.hands.map((h) => maskOf(h.slice(0, tricks))) as Position['hands'], trick: [], leader };
}

describe('solver', () => {
  it('matches brute force on small endgames', () => {
    for (let seed = 1; seed <= 120; seed++) {
      const g = GAMES[seed % GAMES.length]!;
      const declarer = (seed % 3) as Seat;
      const goal: Goal =
        g.kind === 'null'
          ? {
              counted: [0, 1, 2].map((s) => s === declarer),
              maximizer: [0, 1, 2].map((s) => s !== declarer),
              unit: 'tricks',
              lastTrickBonus: 0,
            }
          : {
              counted: [0, 1, 2].map((s) => s === declarer),
              maximizer: [0, 1, 2].map((s) => s === declarer),
              unit: 'points',
              lastTrickBonus: g.kind === 'ramsch' ? 7 : 0,
            };
      const p = endgame(seed, 3 + (seed % 2));
      const exact = bruteForce(g, goal, p);
      const s = new Solver(modelOf(g), goal);
      expect(s.value(p, -1, 1000)).toBe(exact);
      for (const t of [exact - 1, exact, exact + 1]) expect(s.atLeast(p, t)).toBe(exact >= t);
      // a solver reused after its table holds exact entries must still give the exact value
      expect(s.value(p, -1, 1000)).toBe(exact);
    }
  });

  it('solves a full deal quickly', () => {
    // the declarer at Vorhand plays its longest suit, the usual close case
    let nodes = 0;
    const t0 = performance.now();
    const N = 40;
    for (let seed = 1; seed <= N; seed++) {
      const d = deal(seed);
      const trump = (['C', 'S', 'H', 'D'] as const).reduce((a, b) =>
        d.hands[0].filter((c) => c[0] === b).length > d.hands[0].filter((c) => c[0] === a).length ? b : a,
      );
      const goal: Goal = {
        counted: [true, false, false],
        maximizer: [true, false, false],
        unit: 'points',
        lastTrickBonus: 0,
      };
      const s = new Solver(modelOf({ kind: 'suit', trump }), goal);
      const skat = d.skat.reduce((n, c) => n + POINTS[CARDS.indexOf(c)]!, 0);
      s.atLeast({ hands: d.hands.map(maskOf) as Position['hands'], trick: [], leader: 0 }, 61 - skat);
      nodes += s.nodes;
    }
    const ms = (performance.now() - t0) / N;
    console.log(`full-deal null-window solve: ${ms.toFixed(1)} ms, ${Math.round(nodes / N)} nodes`);
    expect(ms).toBeLessThan(500);
  });
});
