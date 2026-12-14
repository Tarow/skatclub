import { type Card, type GameType, fullDeck, rankOf, suitOf, sumPoints } from '@skat/engine';

/** Cards as bit indices 0..31 in `fullDeck()` order, sets of cards as 32-bit masks. */
export const CARDS: readonly Card[] = fullDeck();
const INDEX = new Map(CARDS.map((c, i) => [c, i]));
export const POINTS: readonly number[] = CARDS.map((c) => sumPoints([c]));

export const indexOf = (c: Card): number => INDEX.get(c)!;
export const bit = (c: Card): number => 1 << indexOf(c);

export function maskOf(cards: readonly Card[]): number {
  let m = 0;
  for (const c of cards) m |= bit(c);
  return m;
}

export function cardsOf(mask: number): Card[] {
  const out: Card[] = [];
  for (let m = mask; m !== 0; m &= m - 1) out.push(CARDS[lowest(m)]!);
  return out;
}

export const lowest = (m: number): number => 31 - Math.clz32(m & -m);

export function popcount(m: number): number {
  m = m - ((m >>> 1) & 0x55555555);
  m = (m & 0x33333333) + ((m >>> 2) & 0x33333333);
  return Math.imul((m + (m >>> 4)) & 0x0f0f0f0f, 0x01010101) >>> 24;
}

export function pointsOf(mask: number): number {
  let p = 0;
  for (let m = mask; m !== 0; m &= m - 1) p += POINTS[lowest(m)]!;
  return p;
}

export const TRUMP = 4;
export const GROUPS = 5;

const JACK_POWER: Record<string, number> = { D: 0, H: 1, S: 2, C: 3 };
const PLAIN_POWER: Record<string, number> = { '7': 0, '8': 1, '9': 2, Q: 3, K: 4, '10': 5, A: 6 };
const NULL_POWER: Record<string, number> = { '7': 0, '8': 1, '9': 2, '10': 3, J: 4, Q: 5, K: 6, A: 7 };
const SUIT_GROUP: Record<string, number> = { C: 0, S: 1, H: 2, D: 3 };

/** Precomputed following/beating rules of one game type, in bit form for search. */
export interface Model {
  game: GameType;
  /** suit group a card follows as: 0..3 plain suits (C, S, H, D), 4 = trump */
  group: Int8Array;
  groupMask: Int32Array;
  /** strength within its group */
  power: Int8Array;
  /** per group, its cards from strongest to weakest */
  order: number[][];
}

const models = new Map<string, Model>();

export function modelOf(game: GameType): Model {
  const key = game.kind === 'suit' ? game.trump : game.kind;
  let m = models.get(key);
  if (!m) models.set(key, (m = buildModel(game)));
  return m;
}

function buildModel(game: GameType): Model {
  const group = new Int8Array(32);
  const power = new Int8Array(32);
  const groupMask = new Int32Array(GROUPS);
  CARDS.forEach((c, i) => {
    const s = suitOf(c);
    const r = rankOf(c);
    if (game.kind === 'null') {
      group[i] = SUIT_GROUP[s]!;
      power[i] = NULL_POWER[r]!;
    } else if (r === 'J') {
      group[i] = TRUMP;
      power[i] = 7 + JACK_POWER[s]!;
    } else {
      group[i] = game.kind === 'suit' && s === game.trump ? TRUMP : SUIT_GROUP[s]!;
      power[i] = PLAIN_POWER[r]!;
    }
    groupMask[group[i]!]! |= 1 << i;
  });
  const order = [...Array(GROUPS).keys()].map((g) =>
    CARDS.map((_, i) => i)
      .filter((i) => group[i] === g)
      .sort((a, b) => power[b]! - power[a]!),
  );
  return { game, group, groupMask, power, order };
}

/** Cards of `hand` that may be played to a trick led with `led` (-1: leading). */
export function legalMask(m: Model, hand: number, led: number): number {
  if (led < 0) return hand;
  const follow = hand & m.groupMask[m.group[led]!]!;
  return follow !== 0 ? follow : hand;
}

/** Whether `c` beats the trick's best card so far `best`. */
export function beats(m: Model, c: number, best: number): boolean {
  const gc = m.group[c]!;
  const gb = m.group[best]!;
  if (gc === gb) return m.power[c]! > m.power[best]!;
  return gc === TRUMP;
}

/** Index within the trick (0..2) of the winning card. */
export function winnerOf(m: Model, cards: readonly number[]): number {
  let best = 0;
  for (let i = 1; i < cards.length; i++) if (beats(m, cards[i]!, cards[best]!)) best = i;
  return best;
}
