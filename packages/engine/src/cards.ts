export const SUITS = ['C', 'S', 'H', 'D'] as const;
const RANKS = ['7', '8', '9', 'Q', 'K', '10', 'A', 'J'] as const;
export type Suit = (typeof SUITS)[number];
export type Rank = (typeof RANKS)[number];
export type Card = `${Suit}${Rank}`;

export const HAND_SIZE = 10;
export const SKAT_SIZE = 2;
/** card points in the whole deck */
export const TOTAL_POINTS = 120;

const POINTS: Record<Rank, number> = { '7': 0, '8': 0, '9': 0, Q: 3, K: 4, '10': 10, A: 11, J: 2 };

export function suitOf(card: Card): Suit {
  return card[0] as Suit;
}

export function rankOf(card: Card): Rank {
  return card.slice(1) as Rank;
}

export function sumPoints(cards: readonly Card[]): number {
  return cards.reduce((s, c) => s + POINTS[rankOf(c)], 0);
}

export const cardOf = (suit: Suit, rank: Rank): Card => `${suit}${rank}`;

export function fullDeck(): Card[] {
  return SUITS.flatMap((s) => RANKS.map((r) => cardOf(s, r)));
}

const ALL_CARDS: ReadonlySet<unknown> = new Set(fullDeck());

export function isCard(x: unknown): x is Card {
  return ALL_CARDS.has(x);
}

// mulberry32: small deterministic PRNG so deals can be replayed from a stored seed
export function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffle(seed: number): Card[] {
  const deck = fullDeck();
  const r = rng(seed);
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [deck[i], deck[j]] = [deck[j]!, deck[i]!];
  }
  return deck;
}

export interface Deal {
  hands: [Card[], Card[], Card[]];
  skat: [Card, Card];
}

/** cards written as text, e.g. `'CJ C7 DJ'`; throws on anything that is not a card */
export function parseCards(text: string): Card[] {
  return text
    .split(/\s+/)
    .filter(Boolean)
    .map((c) => {
      if (!isCard(c)) throw new Error(`Not a card: ${c}`);
      return c;
    });
}

/** a Deal from three hands and the Skat; throws unless there are exactly three hands and two Skat cards */
export function dealFrom(hands: readonly Card[][], skat: readonly Card[]): Deal {
  const [vh, mh, hh] = hands;
  const [s1, s2] = skat;
  if (hands.length !== 3 || !vh || !mh || !hh || skat.length !== SKAT_SIZE || !s1 || !s2)
    throw new Error('A deal needs three hands and two Skat cards');
  return { hands: [vh, mh, hh], skat: [s1, s2] };
}

// Traditional 3-skat-4-3 dealing order, starting with Vorhand (seat 0).
export function deal(seed: number): Deal {
  const d = shuffle(seed);
  const hands: [Card[], Card[], Card[]] = [[], [], []];
  let i = 0;
  const give = (n: number) => {
    for (const h of hands) h.push(...d.slice(i, (i += n)));
  };
  give(3);
  const skat: [Card, Card] = [d[i]!, d[i + 1]!];
  i += SKAT_SIZE;
  give(4);
  give(3);
  return { hands, skat };
}
