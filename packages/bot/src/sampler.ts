import type { Seat } from '@skat/engine';
import { type Observation, allPlayed } from './observation.ts';
import { type Model, indexOf, lowest, maskOf, modelOf } from './model.ts';

/** One guess at the hidden cards: everyone's remaining cards and the two cards out of play. */
export interface World {
  hands: [number, number, number];
  skat: number;
}

const FULL = -1;
const SKAT_SLOT = 3;

/** Suit groups each seat has shown to be out of, from failing to follow. */
export function voids(o: Observation, m: Model): [number, number, number] {
  const v: [number, number, number] = [0, 0, 0];
  for (const cards of [...o.tricks.map((t) => t.cards), o.trick]) {
    const lead = cards[0];
    if (!lead) continue;
    const g = m.group[indexOf(lead.card)]!;
    for (const { seat, card } of cards.slice(1)) if (m.group[indexOf(card)] !== g) v[seat] |= m.groupMask[g]!;
  }
  return v;
}

/**
 * Deals the cards this seat cannot see consistently with what it saw: own cards, played cards, an open hand,
 * a known discard and the suits others are out of. `accept` filters worlds softly: after `tries` rejections the
 * last consistent world is taken anyway.
 */
export function sampleWorld(o: Observation, random: () => number, accept?: (w: World) => boolean, tries = 30): World {
  const m = o.game ? modelOf(o.game) : null;
  const hands: World['hands'] = [0, 0, 0];
  hands[o.seat] = maskOf(o.hand);
  const fixed = [false, false, false];
  fixed[o.seat] = true;
  if (o.ouvert && o.declarer !== null && o.declarer !== o.seat) {
    hands[o.declarer] = maskOf(o.ouvert);
    fixed[o.declarer] = true;
  }
  const knownSkat = o.discarded ? maskOf(o.discarded) : o.skat && o.phase === 'declaring' ? 0 : null;
  let known = hands[0] | hands[1] | hands[2] | maskOf(allPlayed(o));
  if (knownSkat !== null) known |= knownSkat;
  const pool: number[] = [];
  for (let rest = ~known & FULL; rest !== 0; rest &= rest - 1) pool.push(lowest(rest));

  const need = [0, 1, 2].map((s) => (fixed[s] ? 0 : o.handCounts[s as Seat]));
  need.push(knownSkat === null ? 2 : 0);
  const out = m ? voids(o, m) : [0, 0, 0];
  const allowed = (c: number, slot: number) => slot === SKAT_SLOT || ((out[slot]! >>> c) & 1) === 0;

  let last: World | null = null;
  for (let attempt = 0; attempt < tries; attempt++) {
    const w = deal(pool, need, allowed, random) ?? deal(pool, need, () => true, random)!;
    const world: World = { hands: [hands[0] | w[0]!, hands[1] | w[1]!, hands[2] | w[2]!], skat: knownSkat ?? w[3]! };
    if (!accept || accept(world)) return world;
    last = world;
  }
  return last!;
}

/** Random assignment of `pool` to slots of the given sizes; the most constrained cards are placed first. */
function deal(
  pool: readonly number[],
  need: readonly number[],
  allowed: (card: number, slot: number) => boolean,
  random: () => number,
): number[] | null {
  for (let attempt = 0; attempt < 20; attempt++) {
    const left = [...need];
    const out = need.map(() => 0);
    const cards = pool
      .map((c) => ({ c, slots: need.flatMap((_, s) => (allowed(c, s) ? [s] : [])), k: random() }))
      .sort((a, b) => a.slots.length - b.slots.length || a.k - b.k);
    let ok = true;
    for (const { c, slots } of cards) {
      const open = slots.filter((s) => left[s]! > 0);
      const total = open.reduce((n, s) => n + left[s]!, 0);
      if (!total) {
        ok = false;
        break;
      }
      let x = random() * total;
      const s = open.find((s) => (x -= left[s]!) < 0) ?? open.at(-1)!;
      left[s]!--;
      out[s]! |= 1 << c;
    }
    if (ok) return out;
  }
  return null;
}
