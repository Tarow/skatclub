export const SUITS = ['C', 'S', 'H', 'D'] as const;
export const RANKS = ['7', '8', '9', 'Q', 'K', '10', 'A', 'J'] as const;
export type Suit = (typeof SUITS)[number];
export type Rank = (typeof RANKS)[number];
export type Card = `${Suit}${Rank}`;

export const SUIT_NAMES: Record<Suit, string> = { C: 'Kreuz', S: 'Pik', H: 'Herz', D: 'Karo' };
export const SUIT_SYMBOLS: Record<Suit, string> = { C: '♣', S: '♠', H: '♥', D: '♦' };

const POINTS: Record<Rank, number> = { '7': 0, '8': 0, '9': 0, Q: 3, K: 4, '10': 10, A: 11, J: 2 };

export function suitOf(card: Card): Suit {
  return card[0] as Suit;
}

export function rankOf(card: Card): Rank {
  return card.slice(1) as Rank;
}

export function cardPoints(card: Card): number {
  return POINTS[rankOf(card)];
}

export function sumPoints(cards: readonly Card[]): number {
  return cards.reduce((s, c) => s + cardPoints(c), 0);
}

export function fullDeck(): Card[] {
  return SUITS.flatMap((s) => RANKS.map((r) => `${s}${r}` as Card));
}

export function isCard(x: unknown): x is Card {
  return typeof x === 'string' && fullDeck().includes(x as Card);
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

export function shuffle(seed: number): Card[] {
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

// Traditional 3-skat-4-3 dealing order, starting with Vorhand (seat 0).
export function deal(seed: number): Deal {
  const d = shuffle(seed);
  const hands: [Card[], Card[], Card[]] = [[], [], []];
  let i = 0;
  const give = (n: number) => {
    for (let p = 0; p < 3; p++) hands[p]!.push(...d.slice(i, (i += n)));
  };
  give(3);
  const skat = d.slice(i, (i += 2)) as [Card, Card];
  give(4);
  give(3);
  return { hands, skat };
}
