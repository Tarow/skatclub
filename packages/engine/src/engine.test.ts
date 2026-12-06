import { describe, expect, it } from 'vitest';
import {
  type Action,
  type Card,
  type HandConfig,
  type GameResult,
  type HandState,
  type Seat,
  apply,
  bockTriggered,
  BID_VALUES,
  canKontra,
  canRe,
  deal,
  DEFAULT_SETTINGS,
  fullDeck,
  handView,
  legalMoves,
  lossesOnly,
  opponentsPay,
  matadors,
  newHand,
  rng,
  rotation,
  sortHand,
  toAct,
  trickWinner,
  sumPoints,
} from './index.ts';

const CFG: HandConfig = { kontra: true, ramsch: false, jungfrau: true, durchmarsch: true, bock: 1 };

function withDeal(hands: Card[][], skat: Card[], config: HandConfig = CFG): HandState {
  const s = newHand(1, config, 0);
  const all = [...hands.flat(), ...skat];
  expect(new Set(all).size).toBe(32);
  s.initial = { hands: hands.map((h) => [...h]) as never, skat: [...skat] as never };
  s.hands = hands.map((h) => [...h]) as never;
  s.skat = [...skat];
  return s;
}

function act(s: HandState, seat: Seat, ...actions: Action[]): HandState {
  for (const a of actions) s = apply(s, seat, a, 0);
  return s;
}

/** Plays out the hand: `pick` chooses for each seat, defaulting to the first legal card. */
function playOut(s: HandState, pick?: (s: HandState, seat: Seat, legal: Card[]) => Card): HandState {
  while (s.phase === 'playing') {
    const seat = toAct(s)!;
    const legal = legalMoves(s, seat);
    s = apply(s, seat, { type: 'play', card: pick ? pick(s, seat, legal) : legal[0]! }, 0);
  }
  return s;
}

/** VH becomes declarer at `bid` with MH and HH passing. */
function vhDeclarer(s: HandState, bid = 18): HandState {
  s = act(s, 1, { type: 'bid', value: bid });
  s = act(s, 0, { type: 'hold' });
  s = act(s, 1, { type: 'pass' });
  s = act(s, 2, { type: 'pass' });
  return s;
}

const others = (taken: Card[]) => fullDeck().filter((c) => !taken.includes(c));

describe('cards & dealing', () => {
  it('deals 10/10/10 + 2 deterministically', () => {
    const a = deal(42);
    const b = deal(42);
    expect(a).toEqual(b);
    expect(a.hands.map((h) => h.length)).toEqual([10, 10, 10]);
    expect(new Set([...a.hands.flat(), ...a.skat]).size).toBe(32);
    expect(deal(43)).not.toEqual(a);
  });

  it('has 120 card points', () => {
    expect(sumPoints(fullDeck())).toBe(120);
  });

  it('generates the standard bid values', () => {
    expect(BID_VALUES.slice(0, 12)).toEqual([18, 20, 22, 23, 24, 27, 30, 33, 35, 36, 40, 44]);
  });
});

describe('trick taking', () => {
  it('jacks are top trumps in grand', () => {
    expect(trickWinner(['CA', 'DJ', 'C10'], { kind: 'grand' })).toBe(1);
    expect(trickWinner(['HJ', 'DJ', 'CJ'], { kind: 'grand' })).toBe(2);
  });
  it('trump suit beats led suit', () => {
    const g = { kind: 'suit', trump: 'H' } as const;
    expect(trickWinner(['CA', 'H7', 'C10'], g)).toBe(1);
    expect(trickWinner(['C7', 'SA', 'C8'], g)).toBe(2);
    expect(trickWinner(['HA', 'SJ', 'H10'], g)).toBe(1);
  });
  it('null uses natural order without trumps', () => {
    expect(trickWinner(['CJ', 'C10', 'CQ'], { kind: 'null' })).toBe(2);
    expect(trickWinner(['C7', 'HA', 'C8'], { kind: 'null' })).toBe(2);
  });
  it('jack must be followed with trump, not its suit', () => {
    const s = withDeal(
      [
        ['CJ', 'S7', 'S8', 'S9', 'SQ', 'SK', 'S10', 'SA', 'H7', 'H8'],
        ['C7', 'C8', 'H9', 'HQ', 'HK', 'H10', 'HA', 'D7', 'D8', 'D9'],
        ['DJ', 'C9', 'CQ', 'CK', 'C10', 'CA', 'DQ', 'DK', 'D10', 'DA'],
      ],
      ['SJ', 'HJ'],
    );
    let g = vhDeclarer(s);
    g = act(g, 0, { type: 'playHand' }, { type: 'declare', game: { kind: 'grand' } });
    g = act(g, 0, { type: 'play', card: 'CJ' });
    expect(legalMoves(g, 1)).toHaveLength(10);
    g = act(g, 1, { type: 'play', card: 'C7' });
    expect(legalMoves(g, 2)).toEqual(['DJ']);
  });
});

describe('sortHand', () => {
  // the hand from the design's sorting board
  const hand: Card[] = ['D7', 'S8', 'HK', 'CA', 'SA', 'CJ', 'H9', 'HJ', 'CQ', 'S10'];

  it('sorts as Grand before the Ansage', () => {
    expect(sortHand(hand)).toEqual(['CJ', 'HJ', 'CA', 'CQ', 'HK', 'H9', 'SA', 'S10', 'S8', 'D7']);
    expect(sortHand(hand, { kind: 'grand' })).toEqual(sortHand(hand));
  });

  it('puts the trump suit after the Buben', () => {
    expect(sortHand(hand, { kind: 'suit', trump: 'S' })).toEqual([
      'CJ',
      'HJ',
      'SA',
      'S10',
      'S8',
      'HK',
      'H9',
      'CA',
      'CQ',
      'D7',
    ]);
    expect(sortHand(hand, { kind: 'suit', trump: 'H' })).toEqual([
      'CJ',
      'HJ',
      'HK',
      'H9',
      'CA',
      'CQ',
      'D7',
      'SA',
      'S10',
      'S8',
    ]);
    expect(sortHand(['SJ', 'DJ', 'D7', 'HA', 'S7', 'C8'], { kind: 'suit', trump: 'D' })).toEqual([
      'SJ',
      'DJ',
      'D7',
      'C8',
      'HA',
      'S7',
    ]);
  });

  it('sorts Buben into their suits in Null', () => {
    expect(sortHand(hand, { kind: 'null' })).toEqual(['CA', 'CQ', 'CJ', 'HK', 'HJ', 'H9', 'SA', 'S10', 'S8', 'D7']);
  });
});

describe('matadors', () => {
  const g = { kind: 'suit', trump: 'C' } as const;
  it('counts mit', () => {
    expect(matadors(['CJ', 'SJ', 'DJ', 'CA'], g)).toBe(2);
    expect(matadors(['CJ', 'SJ', 'HJ', 'DJ', 'CA', 'C10', 'CK'], g)).toBe(7);
  });
  it('counts ohne', () => {
    expect(matadors(['HJ', 'CA'], g)).toBe(-2);
    expect(matadors(['C7'], g)).toBe(-10);
    expect(matadors(['H7'], { kind: 'grand' })).toBe(-4);
  });
});

describe('bidding', () => {
  it('runs sagen/hören between MH/VH then HH', () => {
    let s = newHand(7, CFG, 0);
    s = act(s, 1, { type: 'bid', value: 18 });
    s = act(s, 0, { type: 'hold' });
    s = act(s, 1, { type: 'bid', value: 20 });
    s = act(s, 0, { type: 'pass' });
    expect(toAct(s)).toBe(2);
    expect(() => act(s, 2, { type: 'bid', value: 20 })).toThrow();
    s = act(s, 2, { type: 'bid', value: 22 });
    s = act(s, 1, { type: 'pass' });
    expect(s.declarer).toBe(2);
    expect(s.bid).toBe(22);
    expect(s.phase).toBe('skat');
  });

  it('lets Vorhand play at 18 when the others pass', () => {
    let s = newHand(7, CFG, 0);
    s = act(s, 1, { type: 'pass' });
    s = act(s, 2, { type: 'pass' });
    expect(toAct(s)).toBe(0);
    s = act(s, 0, { type: 'bid', value: 18 });
    expect(s.declarer).toBe(0);
  });

  it('re-deals when all pass and Ramsch is off', () => {
    let s = newHand(7, CFG, 0);
    s = act(s, 1, { type: 'pass' });
    s = act(s, 2, { type: 'pass' });
    s = act(s, 0, { type: 'pass' });
    expect(s.phase).toBe('done');
    expect(s.result).toEqual({ kind: 'passed' });
  });

  it('rejects out-of-turn actions', () => {
    const s = newHand(7, CFG, 0);
    expect(() => act(s, 0, { type: 'bid', value: 18 })).toThrow(expect.objectContaining({ code: 'not_your_turn' }));
    expect(() => act(s, 1, { type: 'bid', value: 19 })).toThrow(expect.objectContaining({ code: 'invalid_bid' }));
  });
});

describe('game value', () => {
  const declHand: Card[] = ['CJ', 'SJ', 'HJ', 'DJ', 'CA', 'C10', 'SA', 'S10', 'HA', 'H10'];
  const rest = others([...declHand, 'DA', 'D10']);
  const strong = () => withDeal([declHand, rest.slice(0, 10), rest.slice(10, 20)], ['DA', 'D10']);

  it('grand hand schwarz mit 4 = 192', () => {
    let s = vhDeclarer(strong());
    s = act(s, 0, { type: 'playHand' }, { type: 'declare', game: { kind: 'grand' } });
    s = playOut(s);
    const r = s.result!;
    expect(r.kind).toBe('game');
    if (r.kind !== 'game') return;
    expect(r.won).toBe(true);
    expect(r.declarerPoints).toBe(120);
    expect(r.matadors).toBe(4);
    expect(r.schwarz && r.schneider).toBe(true);
    expect(r.multiplier).toBe(8);
    expect(r.gameValue).toBe(192);
    expect(lossesOnly.score(r)).toEqual([]);
    expect(opponentsPay.score(r)).toEqual([
      { seat: 1, delta: -192 },
      { seat: 2, delta: -192 },
    ]);
  });

  it('Kontra, Re and Bock multiply the final value', () => {
    let s = withDeal([declHand, rest.slice(0, 10), rest.slice(10, 20)], ['DA', 'D10'], { ...CFG, bock: 2 });
    s = vhDeclarer(s);
    s = act(s, 0, { type: 'playHand' }, { type: 'declare', game: { kind: 'grand' } });
    expect(canKontra(s, 0)).toBe(false);
    expect(canKontra(s, 1)).toBe(true);
    expect(canRe(s, 0)).toBe(false);
    s = act(s, 2, { type: 'kontra' });
    expect(canKontra(s, 1)).toBe(false);
    s = act(s, 0, { type: 're' });
    s = playOut(s);
    if (s.result?.kind !== 'game') throw new Error();
    expect(s.result.finalValue).toBe(192 * 8);
  });

  it('Kontra is gone once the defender has played', () => {
    let s = vhDeclarer(strong());
    s = act(s, 0, { type: 'playHand' }, { type: 'declare', game: { kind: 'grand' } });
    s = act(s, 0, { type: 'play', card: 'CJ' });
    s = act(s, 1, { type: 'play', card: legalMoves(s, 1)[0]! });
    expect(canKontra(s, 1)).toBe(false);
    expect(canKontra(s, 2)).toBe(true);
  });

  it('Re is gone after the declarer played following Kontra', () => {
    let s = vhDeclarer(strong());
    s = act(s, 0, { type: 'playHand' }, { type: 'declare', game: { kind: 'grand' } });
    s = act(s, 1, { type: 'kontra' });
    s = act(s, 0, { type: 'play', card: 'CJ' });
    expect(canRe(s, 0)).toBe(false);
  });

  it('a lost suit game costs double in losses-only and Überreizt rounds up', () => {
    // declarer has no trumps at all in Karo: ohne 11
    const decl: Card[] = ['C7', 'C8', 'C9', 'CQ', 'S7', 'S8', 'S9', 'SQ', 'H7', 'H8'];
    const rem = others([...decl, 'H9', 'HQ']);
    let s = withDeal([decl, rem.slice(0, 10), rem.slice(10, 20)], ['H9', 'HQ']);
    s = vhDeclarer(s, 120);
    s = act(s, 0, { type: 'takeSkat' });
    s = act(s, 0, { type: 'declare', game: { kind: 'suit', trump: 'D' }, discard: ['H9', 'HQ'] });
    s = playOut(s);
    const r = s.result!;
    if (r.kind !== 'game') throw new Error();
    expect(r.won).toBe(false);
    expect(r.matadors).toBe(-11);
    // ohne 11, game, schneider(declarer ≤30) → at least 13 × 9 = 117 < 120 → überreizt to 126
    expect(r.declarerPoints).toBeLessThanOrEqual(30);
    expect(r.overbid).toBe(r.multiplier * 9 < 120);
    expect(r.gameValue % 9).toBe(0);
    expect(r.gameValue).toBeGreaterThanOrEqual(120);
    expect(lossesOnly.score(r)).toEqual([{ seat: 0, delta: -2 * r.gameValue }]);
    expect(opponentsPay.score(r)).toEqual([{ seat: 0, delta: -2 * r.gameValue }]);
  });

  it('null ends as soon as the declarer takes a trick', () => {
    const decl: Card[] = ['CA', 'C7', 'S7', 'S8', 'S9', 'H7', 'H8', 'H9', 'D7', 'D8'];
    const rem = others([...decl, 'D9', 'DQ']);
    let s = withDeal([decl, rem.slice(0, 10), rem.slice(10, 20)], ['D9', 'DQ']);
    s = vhDeclarer(s);
    s = act(s, 0, { type: 'playHand' }, { type: 'declare', game: { kind: 'null' } });
    s = act(s, 0, { type: 'play', card: 'CA' });
    s = playOut(s, (_s, _seat, legal) => legal.at(-1)!);
    const r = s.result!;
    if (r.kind !== 'game') throw new Error();
    expect(r.won).toBe(false);
    expect(r.gameValue).toBe(35);
    expect(r.tricksPlayed).toBeLessThan(10);
  });

  it('rejects Schneider announcement without Hand and Null below the bid', () => {
    let s = vhDeclarer(strong(), 36);
    s = act(s, 0, { type: 'takeSkat' });
    expect(() =>
      act(s, 0, { type: 'declare', game: { kind: 'grand' }, discard: ['DA', 'D10'], schneider: true }),
    ).toThrow();
    expect(() => act(s, 0, { type: 'declare', game: { kind: 'null' }, discard: ['DA', 'D10'] })).toThrow();
    expect(() => act(s, 0, { type: 'declare', game: { kind: 'grand' }, discard: ['DA', 'DA'] })).toThrow();
  });
});

describe('rule edge cases', () => {
  const weak: Card[] = ['C7', 'C8', 'C9', 'S7', 'S8', 'S9', 'H7', 'H8', 'H9', 'D7'];
  const weakRest = others([...weak, 'D8', 'D9']);
  const weakDeal = () => withDeal([weak, weakRest.slice(0, 10), weakRest.slice(10, 20)], ['D8', 'D9']);

  it('HH can win the bidding after MH passes without bidding', () => {
    let s = newHand(3, CFG, 0);
    s = act(s, 1, { type: 'pass' });
    s = act(s, 2, { type: 'bid', value: 18 });
    s = act(s, 0, { type: 'hold' });
    s = act(s, 2, { type: 'bid', value: 20 });
    s = act(s, 0, { type: 'pass' });
    expect(s.declarer).toBe(2);
    expect(s.bid).toBe(20);
  });

  it('MH keeps the game when HH passes', () => {
    let s = newHand(3, CFG, 0);
    s = act(s, 1, { type: 'bid', value: 18 });
    s = act(s, 0, { type: 'pass' });
    s = act(s, 2, { type: 'pass' });
    expect(s.declarer).toBe(1);
    expect(s.bid).toBe(18);
  });

  it('announced Schneider that is missed loses and still counts the announcement', () => {
    let s = vhDeclarer(weakDeal());
    s = act(s, 0, { type: 'playHand' }, { type: 'declare', game: { kind: 'grand' }, schneider: true });
    s = playOut(s);
    const r = s.result!;
    if (r.kind !== 'game') throw new Error();
    expect(r.won).toBe(false);
    expect(r.matadors).toBe(-4);
    expect(r.multiplier).toBe(4 + 1 + 1 + 2 + +r.schwarz);
    expect(r.gameValue).toBe(24 * r.multiplier);
  });

  /** First seeded deal where VH declares `decl` as a Hand game and the outcome matches `want`. */
  function findHand(decl: Action & { type: 'declare' }, want: (r: GameResult) => boolean): GameResult {
    for (let seed = 1; seed <= 2000; seed++) {
      let s = vhDeclarer(newHand(seed, CFG, 0));
      s = act(s, 0, { type: 'playHand' }, decl);
      s = playOut(s);
      if (s.result?.kind === 'game' && want(s.result)) return s.result;
    }
    throw new Error('no matching deal');
  }

  it('announced Schneider counts the Schneider level even when not reached', () => {
    const r = findHand(
      { type: 'declare', game: { kind: 'suit', trump: 'C' }, schneider: true },
      (r) => r.declarerPoints > 30 && r.declarerPoints < 90,
    );
    expect(r.schneider).toBe(false);
    expect(r.won).toBe(false);
    expect(r.multiplier).toBe(Math.abs(r.matadors) + 1 + 1 + 2);
  });

  it('announced Schwarz counts Schneider and Schwarz levels even when not reached', () => {
    const r = findHand(
      { type: 'declare', game: { kind: 'grand' }, schwarz: true },
      (r) => r.matadors === 2 && r.declarerPoints > 30 && r.declarerPoints < 90,
    );
    expect(r.schneider || r.schwarz).toBe(false);
    expect(r.won).toBe(false);
    expect(r.multiplier).toBe(8);
    expect(r.gameValue).toBe(192);
  });

  it('Ouvert implies Schwarz and needs Hand outside Null', () => {
    let s = vhDeclarer(weakDeal());
    s = act(s, 0, { type: 'takeSkat' });
    expect(() =>
      act(s, 0, { type: 'declare', game: { kind: 'grand' }, discard: ['D8', 'D9'], ouvert: true }),
    ).toThrow();
    const n = act(s, 0, { type: 'declare', game: { kind: 'null' }, discard: ['D8', 'D9'], ouvert: true });
    expect(n.announcements).toEqual({ hand: false, schneider: false, schwarz: false, ouvert: true });

    let h = vhDeclarer(weakDeal());
    h = act(h, 0, { type: 'playHand' }, { type: 'declare', game: { kind: 'suit', trump: 'C' }, ouvert: true });
    expect(h.announcements).toEqual({ hand: true, schneider: true, schwarz: true, ouvert: true });
    expect(handView(h, 1).ouvert).toEqual(h.hands[0]);
  });

  it('values Null Ouvert at 46 and Null Ouvert Hand at 59', () => {
    let s = vhDeclarer(weakDeal(), 46);
    s = act(s, 0, { type: 'takeSkat' });
    s = act(s, 0, { type: 'declare', game: { kind: 'null' }, discard: ['D8', 'D9'], ouvert: true });
    s = playOut(s);
    if (s.result?.kind !== 'game') throw new Error();
    expect(s.result.gameValue).toBe(46);

    let h = vhDeclarer(weakDeal(), 59);
    h = act(h, 0, { type: 'playHand' }, { type: 'declare', game: { kind: 'null' }, ouvert: true });
    h = playOut(h);
    if (h.result?.kind !== 'game') throw new Error();
    expect(h.result.gameValue).toBe(59);
  });

  it('declarer in Vorhand may still give Re after leading if Kontra came before their next card', () => {
    let s = vhDeclarer(weakDeal());
    s = act(s, 0, { type: 'playHand' }, { type: 'declare', game: { kind: 'grand' } });
    s = act(s, 0, { type: 'play', card: 'C7' });
    s = act(s, 1, { type: 'kontra' });
    expect(canRe(s, 0)).toBe(true);
    expect(canRe(s, 1)).toBe(false);
  });
});

describe('ramsch', () => {
  it('starts when all pass and scores the highest points', () => {
    let s = newHand(11, { ...CFG, ramsch: true }, 0);
    s = act(s, 1, { type: 'pass' });
    s = act(s, 2, { type: 'pass' });
    s = act(s, 0, { type: 'pass' });
    expect(s.phase).toBe('playing');
    expect(s.game).toEqual({ kind: 'ramsch' });
    expect(canKontra(s, 1)).toBe(false);
    s = playOut(s);
    const r = s.result!;
    if (r.kind !== 'ramsch') throw new Error();
    expect(r.points.reduce((a, b) => a + b)).toBe(120);
    const max = Math.max(...r.points);
    expect(r.losers.every((p) => r.points[p] === max)).toBe(true);
    expect(r.loss).toBe(max * 2 ** r.jungfrau);
  });

  it('Durchmarsch costs the others 120', () => {
    const vh: Card[] = ['CJ', 'SJ', 'HJ', 'DJ', 'CA', 'C10', 'SA', 'S10', 'HA', 'H10'];
    const rem = others([...vh, 'DA', 'D10']);
    let s = withDeal([vh, rem.slice(0, 10), rem.slice(10, 20)], ['DA', 'D10'], { ...CFG, ramsch: true, bock: 2 });
    s = act(s, 1, { type: 'pass' });
    s = act(s, 2, { type: 'pass' });
    s = act(s, 0, { type: 'pass' });
    s = playOut(s);
    const r = s.result!;
    if (r.kind !== 'ramsch') throw new Error();
    expect(r.durchmarsch).toBe(0);
    expect(lossesOnly.score(r)).toEqual([
      { seat: 1, delta: -240 },
      { seat: 2, delta: -240 },
    ]);
    expect(opponentsPay.score(r)).toEqual(lossesOnly.score(r));
  });

  it('without Durchmarsch all tricks just lose the most points', () => {
    const vh: Card[] = ['CJ', 'SJ', 'HJ', 'DJ', 'CA', 'C10', 'SA', 'S10', 'HA', 'H10'];
    const rem = others([...vh, 'DA', 'D10']);
    const cfg = { ...CFG, ramsch: true, durchmarsch: false, jungfrau: false };
    let s = withDeal([vh, rem.slice(0, 10), rem.slice(10, 20)], ['DA', 'D10'], cfg);
    s = act(s, 1, { type: 'pass' });
    s = act(s, 2, { type: 'pass' });
    s = act(s, 0, { type: 'pass' });
    s = playOut(s);
    const r = s.result!;
    if (r.kind !== 'ramsch') throw new Error();
    expect(r.durchmarsch).toBeNull();
    expect(r.jungfrau).toBe(0);
    expect(r.losers).toEqual([0]);
    expect(r.loss).toBe(120);
  });
});

describe('table rules', () => {
  it('rotates: dealer plays HH with 3, sits out with 4+', () => {
    expect(rotation(3, 0)).toEqual({ players: [1, 2, 0], sittingOut: [] });
    expect(rotation(4, 0)).toEqual({ players: [1, 2, 3], sittingOut: [0] });
    expect(rotation(4, 3)).toEqual({ players: [0, 1, 2], sittingOut: [3] });
    expect(rotation(5, 2)).toEqual({ players: [3, 4, 0], sittingOut: [1, 2] });
    expect(rotation(6, 5).sittingOut).toEqual([3, 4, 5]);
    expect(() => rotation(2, 0)).toThrow();
  });

  it('60:60 triggers Bock when enabled', () => {
    const r = { kind: 'game', sixtySixty: true, kontra: null, won: false, gameValue: 20 } as never;
    expect(bockTriggered(r, DEFAULT_SETTINGS)).toBe(true);
    expect(bockTriggered(r, { ...DEFAULT_SETTINGS, bock: false })).toBe(false);
    expect(
      bockTriggered(r, { ...DEFAULT_SETTINGS, bockTriggers: { ...DEFAULT_SETTINGS.bockTriggers, sixtySixty: false } }),
    ).toBe(false);
  });
});

describe('fuzz: random legal hands', () => {
  it('keeps invariants over many seeds', () => {
    for (let seed = 1; seed <= 300; seed++) {
      const r = rng(seed * 7919);
      const pickOf = <T>(xs: T[]) => xs[Math.floor(r() * xs.length)]!;
      let s = newHand(seed, { ...CFG, ramsch: seed % 2 === 0 }, 0);
      while (s.phase === 'bidding') {
        const seat = toAct(s)!;
        const b = s.bidding;
        const opts: Action[] = [{ type: 'pass' }];
        if (b.awaiting === 'bidder') {
          const next = BID_VALUES.find((v) => v > b.value)!;
          if (next < 40) opts.push({ type: 'bid', value: next });
        } else opts.push({ type: 'hold' });
        s = apply(s, seat, pickOf(opts), 0);
      }
      if (s.phase === 'skat') {
        const d = s.declarer!;
        if (r() < 0.7) {
          s = act(s, d, { type: 'takeSkat' });
          const [a, b] = s.hands[d].slice(-2);
          s = act(s, d, {
            type: 'declare',
            game: pickOf([{ kind: 'grand' }, { kind: 'suit', trump: 'H' }, { kind: 'suit', trump: 'C' }] as const),
            discard: [a!, b!],
          });
        } else {
          s = act(s, d, { type: 'playHand' }, { type: 'declare', game: { kind: 'suit', trump: 'S' } });
        }
      }
      s = playOut(s, (_s, _seat, legal) => pickOf(legal));
      expect(s.phase).toBe('done');
      const res = s.result!;
      if (res.kind === 'game') {
        expect(res.declarerPoints + res.defenderPoints).toBe(120);
        expect(res.gameValue).toBeGreaterThanOrEqual(res.overbid ? res.bid : 0);
        if (!res.overbid) expect(res.gameValue).toBe(res.baseValue * res.multiplier);
        if (res.won) expect(res.gameValue).toBeGreaterThanOrEqual(res.bid);
      } else if (res.kind === 'ramsch') {
        expect(res.points.reduce((a, b) => a + b)).toBe(120);
      }
      // view never leaks other hands mid-game
      const v = handView(s, 0);
      expect(v.reveal).not.toBeNull();
    }
  });

  it('view hides opponents cards and skat during play', () => {
    let s = vhDeclarer(newHand(5, CFG, 0));
    s = act(s, 0, { type: 'takeSkat' });
    expect(handView(s, 0).skat).toHaveLength(2);
    expect(handView(s, 1).skat).toBeNull();
    expect(handView(s, null).hand).toEqual([]);
    expect(handView(s, 1).hand).toEqual(s.hands[1]);
    expect(handView(s, 1).reveal).toBeNull();
  });
});
