import type { Seat } from '@skat/engine';
import { GROUPS, type Model, POINTS, TRUMP, beats, legalMask, pointsOf, popcount, winnerOf } from './model.ts';

/** A position with every hand known: the remaining cards and the trick in progress. */
export interface Position {
  hands: [number, number, number];
  /** cards of the current trick in play order */
  trick: number[];
  /** who led the current trick */
  leader: Seat;
}

/** What the search optimises: the points (or tricks) won by the `counted` seats, pushed up by the `maximizer` seats. */
export interface Goal {
  counted: readonly boolean[];
  maximizer: readonly boolean[];
  unit: 'points' | 'tricks';
  /** added to the last trick (Ramsch: the Skat goes to its winner) */
  lastTrickBonus: number;
}

const MAX_MOVES = 12;

/** Nodes a decision may still search, shared by all its solvers; the search throws `OUT_OF_BUDGET` past it. */
export interface Budget {
  nodes: number;
}
export const OUT_OF_BUDGET = new Error('search budget spent');

export const toMove = (p: Position): Seat => ((p.leader + p.trick.length) % 3) as Seat;

/** The position after `card` is played, and what the counted side gained if that completed a trick. */
export function advance(m: Model, goal: Goal, p: Position, card: number): { pos: Position; gained: number } {
  const seat = toMove(p);
  const hands: Position['hands'] = [...p.hands];
  hands[seat] &= ~(1 << card);
  const trick = [...p.trick, card];
  if (trick.length < 3) return { pos: { hands, trick, leader: p.leader }, gained: 0 };
  const winner = ((p.leader + winnerOf(m, trick)) % 3) as Seat;
  const last = (hands[0] | hands[1] | hands[2]) === 0;
  const value =
    (goal.unit === 'points' ? trick.reduce((s, c) => s + POINTS[c]!, 0) : 1) + (last ? goal.lastTrickBonus : 0);
  return { pos: { hands, trick: [], leader: winner }, gained: goal.counted[winner] ? value : 0 };
}

/**
 * Double-dummy alpha-beta search over the remaining play. Values are what the counted side still wins.
 * A transposition table at trick boundaries is kept for the solver's lifetime: within one deal the remaining
 * cards and the leader fully determine a position, so one solver must only ever see positions of one deal.
 */
export class Solver {
  nodes = 0;
  private readonly tt = new Map<number, number>();
  private readonly hands = new Int32Array(3);
  private readonly trick = new Int32Array(3);
  private trickLen = 0;
  private depth = 0;
  /** TT move for the next expanded node, and the best move of the last expanded one */
  private hint = -1;
  private bestLead = -1;
  private readonly moveBuf = new Int32Array(31 * MAX_MOVES);
  private readonly scoreBuf = new Float64Array(31 * MAX_MOVES);
  private leader = 0;
  private readonly m: Model;
  private readonly goal: Goal;
  private readonly budget: Budget | undefined;

  constructor(m: Model, goal: Goal, budget?: Budget) {
    this.m = m;
    this.goal = goal;
    this.budget = budget;
  }

  /** Whether the counted side wins at least `target` more from `p` on. */
  atLeast(p: Position, target: number): boolean {
    if (target <= 0) return true;
    return this.value(p, target - 1, target) >= target;
  }

  /** Fail-soft value within (alpha, beta). */
  value(p: Position, alpha: number, beta: number): number {
    this.hands.set(p.hands);
    this.trick.set([...p.trick, 0, 0, 0].slice(0, 3));
    this.trickLen = p.trick.length;
    this.leader = p.leader;
    this.depth = 0;
    return this.search(alpha, beta);
  }

  private upperBound(rem: number): number {
    if (this.goal.unit === 'tricks') return popcount(rem) / 3 + this.goal.lastTrickBonus;
    return pointsOf(rem) + this.goal.lastTrickBonus;
  }

  private search(alpha: number, beta: number): number {
    this.nodes++;
    this.spend();
    if (this.trickLen !== 0) return this.expand(alpha, beta);
    const rem = this.hands[0]! | this.hands[1]! | this.hands[2]!;
    if (rem === 0) return 0;
    const key = (rem >>> 0) * 3 + this.leader;
    const entry = this.tt.get(key);
    let lo = 0;
    let hi = this.upperBound(rem);
    let hint = -1;
    if (entry !== undefined) {
      lo = entry & 0xff;
      hi = (entry >>> 8) & 0xff;
      hint = (entry >>> 16) - 1;
    }
    if (lo >= beta) return lo;
    if (hi <= alpha) return hi;
    // known exactly: searching the empty window (lo, hi) would only cut off and corrupt the entry
    if (lo === hi) return lo;
    const a = Math.max(alpha, lo);
    const b = Math.min(beta, hi);
    this.hint = hint;
    const v = this.expand(a, b);
    if (v <= a) hi = v;
    else if (v >= b) lo = v;
    else lo = hi = v;
    // the lead that decided this position is tried first when it comes up again
    this.tt.set(key, lo | (hi << 8) | ((this.bestLead + 1) << 16));
    return v;
  }

  private expand(alpha: number, beta: number): number {
    const m = this.m;
    const seat = (this.leader + this.trickLen) % 3;
    const hand = this.hands[seat]!;
    const legal = legalMask(m, hand, this.trickLen ? this.trick[0]! : -1);
    const depth = this.depth++;
    const base = depth * MAX_MOVES;
    const n = this.moves(seat, hand, legal, base);
    const max = this.goal.maximizer[seat]!;
    let best = max ? -1 : 1 << 20;
    let bestCard = this.moveBuf[base]!;
    for (let i = 0; i < n; i++) {
      const c = this.moveBuf[base + i]!;
      this.hands[seat] = hand & ~(1 << c);
      this.trick[this.trickLen++] = c;
      let v: number;
      if (this.trickLen < 3) {
        v = this.search(alpha, beta);
      } else {
        const t0 = this.trick[0]!;
        const t1 = this.trick[1]!;
        const t2 = this.trick[2]!;
        const leader = this.leader;
        let w = 0;
        let wc = t0;
        if (beats(m, t1, wc)) {
          w = 1;
          wc = t1;
        }
        if (beats(m, t2, wc)) w = 2;
        const winner = (leader + w) % 3;
        const last = (this.hands[0]! | this.hands[1]! | this.hands[2]!) === 0;
        const gained = this.goal.counted[winner]
          ? (this.goal.unit === 'points' ? POINTS[t0]! + POINTS[t1]! + POINTS[t2]! : 1) +
            (last ? this.goal.lastTrickBonus : 0)
          : 0;
        this.leader = winner;
        this.trickLen = 0;
        v = gained + this.search(alpha - gained, beta - gained);
        this.leader = leader;
        this.trick[0] = t0;
        this.trick[1] = t1;
        this.trick[2] = t2;
        this.trickLen = 3;
      }
      this.trickLen--;
      this.hands[seat] = hand;
      if (max ? v > best : v < best) {
        best = v;
        bestCard = c;
      }
      if (max) alpha = Math.max(alpha, best);
      else beta = Math.min(beta, best);
      if (alpha >= beta) break;
    }
    this.depth--;
    this.bestLead = bestCard;
    return best;
  }

  /** Writes the legal cards without equivalent duplicates, likely best first, to `moveBuf` at `base`. */
  private moves(seat: number, hand: number, legal: number, base: number): number {
    const m = this.m;
    const live = this.hands[0]! | this.hands[1]! | this.hands[2]! | this.trickMask();
    const byPoints = this.goal.unit === 'points';
    const hint = this.hint;
    this.hint = -1;
    let n = 0;
    for (let g = 0; g < GROUPS; g++) {
      if ((legal & m.groupMask[g]!) === 0) continue;
      let prev = -1;
      for (const c of m.order[g]!) {
        if (((live >>> c) & 1) === 0) continue;
        // two touching cards of one hand win and lose the same tricks; with equal points they are interchangeable
        const same = prev >= 0 && ((hand >>> prev) & 1) !== 0 && (!byPoints || POINTS[prev] === POINTS[c]);
        if (((legal >>> c) & 1) !== 0 && !same) {
          // insertion sort by score, best first
          const score = c === hint ? 1000 : this.orderScore(seat, c);
          let i = n++;
          while (i > 0 && this.scoreBuf[base + i - 1]! < score) {
            this.moveBuf[base + i] = this.moveBuf[base + i - 1]!;
            this.scoreBuf[base + i] = this.scoreBuf[base + i - 1]!;
            i--;
          }
          this.moveBuf[base + i] = c;
          this.scoreBuf[base + i] = score;
        }
        prev = c;
      }
    }
    return n;
  }

  private trickMask(): number {
    let t = 0;
    for (let i = 0; i < this.trickLen; i++) t |= 1 << this.trick[i]!;
    return t;
  }

  private orderScore(seat: number, c: number): number {
    const m = this.m;
    const { counted, maximizer } = this.goal;
    // in Null and Ramsch taking a trick is what a seat wants to avoid
    const wantsTricks = counted[seat] === maximizer[seat];
    if (this.trickLen === 0) {
      const high = m.power[c]! + (m.group[c] === TRUMP ? 10 : 0) + POINTS[c]! / 4;
      return wantsTricks ? high : -high;
    }
    let best = 0;
    for (let i = 1; i < this.trickLen; i++) if (beats(m, this.trick[i]!, this.trick[best]!)) best = i;
    const bestSeat = (this.leader + best) % 3;
    const wins = beats(m, c, this.trick[best]!);
    if (!wantsTricks) return wins ? -m.power[c]! - 20 : m.power[c]! + POINTS[c]! / 4;
    const partner = maximizer[bestSeat] === maximizer[seat];
    if (partner) return wins ? -POINTS[c]! - 20 : POINTS[c]!;
    if (wins) return 40 - m.power[c]! + POINTS[c]! / 2;
    return -POINTS[c]! - m.power[c]! / 10;
  }

  /** Aborts the search once the shared node budget is spent. */
  private spend() {
    if (this.budget && --this.budget.nodes < 0) throw OUT_OF_BUDGET;
  }
}
