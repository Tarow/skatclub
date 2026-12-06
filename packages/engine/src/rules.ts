import { type Card, SUITS, type Suit, rankOf, suitOf } from './cards.ts';

export type GameType = { kind: 'suit'; trump: Suit } | { kind: 'grand' } | { kind: 'null' } | { kind: 'ramsch' };

/** GameType as a flat string, as stored and reported in stats */
export const GAME_KEYS = [...SUITS, 'grand', 'null', 'ramsch'] as const;
export type GameKey = (typeof GAME_KEYS)[number];

const isSuit = (k: string): k is Suit => (SUITS as readonly string[]).includes(k);
export const gameKey = (g: GameType): GameKey => (g.kind === 'suit' ? g.trump : g.kind);
export const gameOfKey = (k: GameKey): GameType => (isSuit(k) ? { kind: 'suit', trump: k } : { kind: k });

export interface Announcements {
  hand: boolean;
  schneider: boolean;
  schwarz: boolean;
  ouvert: boolean;
}

/** Multiplier levels above "mit/ohne n, Spiel n+1", in the order players count them. */
export const LEVELS = ['hand', 'schneider', 'schneiderAnnounced', 'schwarz', 'schwarzAnnounced', 'ouvert'] as const;
export type Level = (typeof LEVELS)[number];

/** `schneider`/`schwarz`: reached by either side. Announcing a level counts it whether reached or not. */
export function levelsOf(a: Announcements, schneider: boolean, schwarz: boolean): Level[] {
  const on: Record<Level, boolean> = {
    hand: a.hand,
    schneider: schneider || a.schneider,
    schneiderAnnounced: a.schneider,
    schwarz: schwarz || a.schwarz,
    schwarzAnnounced: a.schwarz,
    ouvert: a.ouvert,
  };
  return LEVELS.filter((l) => on[l]);
}

export const BASE_VALUE: Record<Suit, number> = { D: 9, H: 10, S: 11, C: 12 };
export const GRAND_BASE = 24;
export const NULL_VALUE = { plain: 23, hand: 35, ouvert: 46, ouvertHand: 59 } as const;

/** more than half the card points win */
export const WIN_POINTS = 61;
/** a side with no more than 30 points is Schneider, so the other side needs 90 */
export const SCHNEIDER_POINTS = 90;
export const MIN_BID = 18;

export function nullValue(a: Announcements): number {
  if (a.ouvert) return a.hand ? NULL_VALUE.ouvertHand : NULL_VALUE.ouvert;
  return a.hand ? NULL_VALUE.hand : NULL_VALUE.plain;
}

export function baseValue(g: GameType): number {
  if (g.kind === 'suit') return BASE_VALUE[g.trump];
  if (g.kind === 'grand') return GRAND_BASE;
  return 0;
}

const JACK_ORDER: Suit[] = ['C', 'S', 'H', 'D'];
const PLAIN_ORDER = ['A', '10', 'K', 'Q', '9', '8', '7'];
const NULL_ORDER = ['A', 'K', 'Q', 'J', '10', '9', '8', '7'];

const TRUMP = 'trump';

/** The suit a card counts as for following suit: jacks and the trump suit form one trump suit. */
function followSuit(card: Card, g: GameType): Suit | typeof TRUMP {
  if (g.kind !== 'null' && rankOf(card) === 'J') return TRUMP;
  if (g.kind === 'suit' && suitOf(card) === g.trump) return TRUMP;
  return suitOf(card);
}

// Higher is stronger within the card's effective suit.
function strength(card: Card, g: GameType): number {
  const r = rankOf(card);
  if (g.kind === 'null') return 10 - NULL_ORDER.indexOf(r);
  if (r === 'J') return 100 - JACK_ORDER.indexOf(suitOf(card));
  return 10 - PLAIN_ORDER.indexOf(r);
}

export function legalCards(hand: readonly Card[], trick: readonly Card[], g: GameType): Card[] {
  const led = trick[0];
  if (!led) return [...hand];
  const s = followSuit(led, g);
  const follow = hand.filter((c) => followSuit(c, g) === s);
  return follow.length ? follow : [...hand];
}

// Returns index (0..2) within the trick of the winning card.
// The best card so far is always led suit or trump, so only a higher card of its suit or a first trump beats it.
export function trickWinner(trick: readonly Card[], g: GameType): number {
  let best = 0;
  for (let i = 1; i < trick.length; i++) {
    const c = trick[i]!;
    const b = trick[best]!;
    const cs = followSuit(c, g);
    if (cs === followSuit(b, g)) {
      if (strength(c, g) > strength(b, g)) best = i;
    } else if (cs === TRUMP) {
      best = i;
    }
  }
  return best;
}

function trumpSequence(g: GameType): Card[] {
  const jacks = JACK_ORDER.map((s) => `${s}J` as Card);
  if (g.kind === 'grand') return jacks;
  if (g.kind === 'suit') return [...jacks, ...PLAIN_ORDER.map((r) => `${g.trump}${r}` as Card)];
  return [];
}

// Positive = "mit n", negative = "ohne n".
export function matadors(cards: readonly Card[], g: GameType): number {
  const seq = trumpSequence(g);
  if (!seq.length) return 0;
  const has = cards.includes(seq[0]!);
  let n = 0;
  for (const c of seq) {
    if (cards.includes(c) !== has) break;
    n++;
  }
  return has ? n : -n;
}

// Alternating colours where possible; the trump suit sits right after the Buben.
const SORT_SUITS: Record<Suit, Suit[]> = {
  C: ['C', 'H', 'S', 'D'],
  S: ['S', 'H', 'C', 'D'],
  H: ['H', 'C', 'D', 'S'],
  D: ['D', 'C', 'H', 'S'],
};

/** Highest card first; without a game (before the Ansage) the hand is sorted as for Grand. */
export function sortHand(cards: readonly Card[], game: GameType = { kind: 'grand' }): Card[] {
  const order = SORT_SUITS[game.kind === 'suit' ? game.trump : 'C'];
  const suitIdx = (c: Card) => {
    const e = followSuit(c, game);
    return e === TRUMP ? -1 : order.indexOf(e);
  };
  return [...cards].sort((a, b) => suitIdx(a) - suitIdx(b) || strength(b, game) - strength(a, game));
}

/** Every value a game can reach: base × (matadors + Spiel + levels) for suit and Grand, and the Null values. */
function allGameValues(): number[] {
  const set = new Set<number>(Object.values(NULL_VALUE));
  const games: GameType[] = [{ kind: 'grand' }, ...SUITS.map((trump) => ({ kind: 'suit', trump }) as const)];
  for (const g of games) {
    const maxMultiplier = trumpSequence(g).length + 1 + LEVELS.length;
    for (let m = 2; m <= maxMultiplier; m++) set.add(baseValue(g) * m);
  }
  return [...set].filter((v) => v >= MIN_BID).sort((a, b) => a - b);
}

export const BID_VALUES: readonly number[] = allGameValues();
