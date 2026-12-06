import { expect } from 'vitest';
import { type Card, type Deal, fullDeck, rng } from '../cards.ts';
import type { RuleErrorCode } from '../errors.ts';
import {
  type Action,
  type GameResult,
  type HandConfig,
  type HandResult,
  type HandState,
  type RamschResult,
  type Seat,
  DEFAULT_VARIANTS,
  apply,
  legalMoves,
  newHand,
  newHandFromDeal,
  toAct,
} from '../hand.ts';
import { type GameKey, gameOfKey } from '../rules.ts';
import { SCORING_MODES, type ScoringModeId } from '../table.ts';

export type SeatName = 'forehand' | 'middlehand' | 'rearhand';
export const SEAT: Record<SeatName, Seat> = { forehand: 0, middlehand: 1, rearhand: 2 };
const NAME: SeatName[] = ['forehand', 'middlehand', 'rearhand'];

export const TEST_CONFIG: HandConfig = {
  ...DEFAULT_VARIANTS,
  kontra: true,
  ramsch: false,
  jungfrau: true,
  durchmarsch: true,
  bock: 1,
};

export type DealSpec = Partial<Record<SeatName | 'skat', Card[]>>;

/** Completes a partial deal: hands that aren't given are filled with the remaining cards in deck order. */
export function dealOf(spec: DealSpec): Deal {
  const given = Object.values(spec).flat();
  const rest = fullDeck().filter((c) => !given.includes(c));
  const take = (n: number, cards?: Card[]) => cards ?? rest.splice(0, n);
  const skat = take(2, spec.skat);
  const hands = NAME.map((n) => take(10, spec[n])) as Deal['hands'];
  return { hands, skat: skat as Deal['skat'] };
}

export interface DeclareOptions {
  discard?: [Card, Card];
  schneider?: boolean;
  schwarz?: boolean;
  ouvert?: boolean;
}

/** Fluent, readable hand scenarios. Each step applies one engine action; illegal steps throw. */
export class Scenario {
  constructor(public state: HandState) {}

  private act(seat: Seat, action: Action): this {
    this.state = apply(this.state, seat, action, 0);
    return this;
  }

  bid(seat: SeatName, value: number) {
    return this.act(SEAT[seat], { type: 'bid', value });
  }
  hold(seat: SeatName) {
    return this.act(SEAT[seat], { type: 'hold' });
  }
  pass(seat: SeatName) {
    return this.act(SEAT[seat], { type: 'pass' });
  }

  /** The shortest bidding sequence that makes `seat` the declarer at `value`. */
  biddingWonBy(seat: SeatName, value = 18) {
    if (seat === 'forehand') return this.bid('middlehand', value).hold('forehand').pass('middlehand').pass('rearhand');
    if (seat === 'middlehand') return this.bid('middlehand', value).pass('forehand').pass('rearhand');
    return this.pass('middlehand').bid('rearhand', value).pass('forehand');
  }

  allPass() {
    return this.pass('middlehand').pass('rearhand').pass('forehand');
  }

  private get declarer(): Seat {
    if (this.state.declarer === null) throw new Error('no declarer yet');
    return this.state.declarer;
  }

  takeSkat() {
    return this.act(this.declarer, { type: 'takeSkat' });
  }
  playHand() {
    return this.act(this.declarer, { type: 'playHand' });
  }

  declare(game: GameKey, opts: DeclareOptions = {}) {
    return this.act(this.declarer, { type: 'declare', game: gameOfKey(game), ...opts });
  }

  kontra(seat: SeatName) {
    return this.act(SEAT[seat], { type: 'kontra' });
  }
  re() {
    return this.act(this.declarer, { type: 're' });
  }

  /** Cards in play order; whoever is to act plays the next card. */
  play(...cards: Card[]) {
    for (const card of cards) this.act(toAct(this.state)!, { type: 'play', card });
    return this;
  }

  /** One string per trick, e.g. `'CJ C7 DJ'`. */
  playTricks(...tricks: string[]) {
    for (const t of tricks) this.play(...(t.split(/\s+/) as Card[]));
    return this;
  }

  /** Plays until the hand ends; `pick` chooses among the legal cards (default: the first). */
  playOut(pick: (legal: Card[], seat: Seat) => Card = (legal) => legal[0]!) {
    while (this.state.phase === 'playing') {
      const seat = toAct(this.state)!;
      this.act(seat, { type: 'play', card: pick(legalMoves(this.state, seat), seat) });
    }
    return this;
  }

  get result(): HandResult {
    if (!this.state.result) throw new Error(`hand not finished (phase ${this.state.phase})`);
    return this.state.result;
  }

  get game(): GameResult {
    const r = this.result;
    if (r.kind !== 'game') throw new Error(`expected a game result, got ${r.kind}`);
    return r;
  }

  get ramsch(): RamschResult {
    const r = this.result;
    if (r.kind !== 'ramsch') throw new Error(`expected a ramsch result, got ${r.kind}`);
    return r;
  }

  expectResult(expected: Partial<GameResult> | Partial<RamschResult>) {
    expect(this.result).toMatchObject(expected);
    return this;
  }

  /** Score deltas per seat; seats without a change are left out. */
  expectDeltas(mode: ScoringModeId, expected: Partial<Record<SeatName, number>>) {
    const actual: Partial<Record<SeatName, number>> = {};
    for (const { seat, delta } of SCORING_MODES[mode].score(this.result)) actual[NAME[seat]!] = delta;
    expect(actual).toEqual(expected);
    return this;
  }

  expectRejected(seat: SeatName | 'declarer', action: Action, code: RuleErrorCode) {
    const s = seat === 'declarer' ? this.declarer : SEAT[seat];
    expect(() => apply(this.state, s, action, 0)).toThrow(expect.objectContaining({ code }));
    return this;
  }
}

export function givenDeal(spec: DealSpec, config: Partial<HandConfig> = {}): Scenario {
  return new Scenario(newHandFromDeal(dealOf(spec), { ...TEST_CONFIG, ...config }, 0));
}

export function fromSeed(seed: number, config: Partial<HandConfig> = {}): Scenario {
  return new Scenario(newHand(seed, { ...TEST_CONFIG, ...config }, 0));
}

/**
 * Plays seeded hands (forehand wins the bidding at 18 and plays `game` as a Hand game, all cards random but
 * reproducible) and returns the first result that matches. For exact point thresholds that are tedious to deal by hand.
 */
export function findGame(game: GameKey, want: (r: GameResult) => boolean, opts: DeclareOptions = {}): GameResult {
  for (let seed = 1; seed <= 5000; seed++) {
    const r = rng(seed);
    const s = fromSeed(seed)
      .biddingWonBy('forehand', 18)
      .playHand()
      .declare(game, opts)
      .playOut((legal) => legal[Math.floor(r() * legal.length)]!);
    if (want(s.game)) return s.game;
  }
  throw new Error('no matching seed');
}
