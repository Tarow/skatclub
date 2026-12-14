import { describe, expect, it } from 'vitest';
import { type Card, rng } from '../src/cards.ts';
import {
  type Action,
  type HandState,
  type Seat,
  apply,
  canKontra,
  canRe,
  legalMoves,
  newHand,
  toAct,
} from '../src/hand.ts';
import { type GameType, BID_VALUES } from '../src/rules.ts';
import { TEST_CONFIG } from './support/scenario.ts';
import { handView } from '../src/view.ts';

const GAMES: GameType[] = [
  { kind: 'grand' },
  { kind: 'null' },
  ...(['C', 'S', 'H', 'D'] as const).map((trump) => ({ kind: 'suit', trump }) as const),
];

/** Cards seat `seat` may legitimately know of while the hand runs. */
function visibleTo(s: HandState, seat: Seat): Set<Card> {
  const v = new Set<Card>(s.hands[seat]);
  for (const t of [...s.trick, ...(s.tricks.at(-1)?.cards ?? [])]) v.add(t.card);
  if (s.announcements.ouvert && s.phase === 'playing') for (const c of s.hands[s.declarer!]) v.add(c);
  if (seat === s.declarer && s.phase === 'declaring' && s.skatTaken) for (const c of s.initial.skat) v.add(c);
  return v;
}

/** Hidden cards (other hands, Skat) must never appear anywhere in a running hand's view. */
function expectNoLeak(s: HandState) {
  if (s.phase === 'done') return;
  const secret = [...s.hands.flat(), ...s.skat, ...(s.discarded ?? [])];
  for (const seat of [0, 1, 2] as const) {
    const json = JSON.stringify(handView(s, seat));
    const seen = visibleTo(s, seat);
    for (const c of secret)
      if (!seen.has(c)) expect(json, `seat ${seat} sees ${c} in ${s.phase}`).not.toMatch(new RegExp(`"${c}"`));
  }
}

function randomHand(seed: number): HandState {
  const r = rng(seed * 7919);
  const pick = <T>(xs: readonly T[]) => xs[Math.floor(r() * xs.length)]!;
  let s = newHand(seed, { ...TEST_CONFIG, ramsch: seed % 2 === 0, kontraInNull: seed % 3 === 0 }, 0);
  const step = (seat: Seat, a: Action) => {
    s = apply(s, seat, a, 0);
    expectNoLeak(s);
  };
  while (s.phase === 'bidding') {
    const b = s.bidding;
    const opts: Action[] = [{ type: 'pass' }];
    if (b.awaiting === 'bidder') {
      const next = BID_VALUES.find((v) => v > b.value)!;
      if (next < 40) opts.push({ type: 'bid', value: next });
    } else opts.push({ type: 'hold' });
    step(toAct(s)!, pick(opts));
  }
  if (s.phase === 'skat') {
    const d = s.declarer!;
    const hand = r() < 0.4;
    step(d, hand ? { type: 'playHand' } : { type: 'takeSkat' });
    const game = s.bid > 23 ? pick(GAMES.filter((g) => g.kind !== 'null')) : pick(GAMES);
    const ann = hand
      ? pick([{}, { schneider: true }, { schwarz: true }, { ouvert: true }])
      : game.kind === 'null'
        ? pick([{}, { ouvert: true }])
        : {};
    const discard = hand ? undefined : s.hands[d].slice(-2);
    step(d, { type: 'declare', game, discard, ...ann });
  }
  while (s.phase === 'playing') {
    for (const seat of [0, 1, 2] as const) {
      if (canKontra(s, seat) && r() < 0.2) step(seat, { type: 'kontra' });
      if (canRe(s, seat) && r() < 0.5) step(seat, { type: 're' });
    }
    const seat = toAct(s)!;
    step(seat, { type: 'play', card: pick(legalMoves(s, seat)) });
  }
  return s;
}

describe('fuzz: random legal hands', () => {
  it('keep their invariants and never leak hidden cards', () => {
    for (let seed = 1; seed <= 300; seed++) {
      const s = randomHand(seed);
      expect(s.phase).toBe('done');
      const res = s.result!;
      if (res.kind === 'game') {
        if (res.tricksPlayed === 10) expect(res.declarerPoints + res.defenderPoints).toBe(120);
        expect(res.gameValue).toBeGreaterThanOrEqual(res.overbid ? res.bid : 0);
        if (!res.overbid && res.game.kind !== 'null') expect(res.gameValue).toBe(res.baseValue * res.multiplier);
        if (res.won) expect(res.gameValue).toBeGreaterThanOrEqual(res.bid);
        expect(res.finalValue).toBe(res.gameValue * (res.kontra !== null ? 2 : 1) * (res.re ? 2 : 1) * res.bock);
      } else if (res.kind === 'ramsch') {
        expect(res.points.reduce((a, b) => a + b)).toBe(120);
      }
      expect(handView(s, 0).reveal).not.toBeNull();
    }
  });
});
