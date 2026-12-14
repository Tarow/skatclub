import { TERM } from './skatTerms';
import type { Card, GameType, Rank, Suit } from '@skat/engine';
import { rankOf, suitOf } from '@skat/engine';
import { m } from '../paraglide/messages.js';

export const DECK_IDS = ['french', 'german'] as const;
export type DeckId = (typeof DECK_IDS)[number];
export const isDeckId = (v: unknown): v is DeckId => DECK_IDS.some((id) => id === v);

export interface DeckDef {
  id: DeckId;
  readonly name: string;
  readonly description: string;
  suits: Record<Suit, { readonly name: string; color: string }>;
  ranks: Record<Rank, { readonly label: string; readonly name: string }>;
}

// getters: names follow the current language wherever a template reads them
const fixed = (label: string, name: () => string) => ({
  label,
  get name() {
    return name();
  },
});
const numeric = {
  '7': fixed('7', m.rank_7),
  '8': fixed('8', m.rank_8),
  '9': fixed('9', m.rank_9),
  '10': fixed('10', m.rank_10),
};
const suit = (name: () => string, color: string) => ({
  color,
  get name() {
    return name();
  },
});
const rank = (label: () => string, name: () => string) => ({
  get label() {
    return label();
  },
  get name() {
    return name();
  },
});

/** Engine suits are C/S/H/D; each deck maps them onto its own names and symbols. */
export const DECKS: Record<DeckId, DeckDef> = {
  french: {
    id: 'french',
    get name() {
      return m.deck_french_name();
    },
    get description() {
      return m.deck_french_description();
    },
    suits: {
      C: suit(m.suit_french_c, 'var(--suit-clubs)'),
      S: suit(m.suit_french_s, 'var(--suit-spades)'),
      H: suit(m.suit_french_h, 'var(--suit-hearts)'),
      D: suit(m.suit_french_d, 'var(--suit-diamonds)'),
    },
    ranks: {
      ...numeric,
      J: rank(m.rank_french_j_label, m.rank_french_j),
      Q: rank(m.rank_french_q_label, m.rank_french_q),
      K: fixed('K', m.rank_french_k),
      A: fixed('A', m.rank_french_a),
    },
  },
  german: {
    id: 'german',
    get name() {
      return m.deck_german_name();
    },
    get description() {
      return m.deck_german_description();
    },
    suits: {
      C: suit(m.suit_german_c, 'var(--suit-acorns)'),
      S: suit(m.suit_german_s, 'var(--suit-leaves)'),
      H: suit(m.suit_german_h, 'var(--suit-german-hearts)'),
      D: suit(m.suit_german_d, 'var(--suit-bells)'),
    },
    ranks: {
      ...numeric,
      J: fixed('U', m.rank_german_j),
      Q: fixed('O', m.rank_german_q),
      K: fixed('K', m.rank_german_k),
      A: fixed('A', m.rank_german_a),
    },
  },
};

/** Second ink of the two-tone German suit signs (Schellen band, Eichel cup); other suits are single-colour. */
export function suitTone(suit: Suit, deck: DeckId): string {
  if (deck === 'german' && suit === 'D') return 'var(--suit-german-hearts)';
  if (deck === 'german' && suit === 'C') return 'var(--court-gold-deep)';
  return DECKS[deck].suits[suit].color;
}

export function cardName(card: Card, deck: DeckDef): string {
  return m.card_name({ suit: deck.suits[suitOf(card)].name, rank: deck.ranks[rankOf(card)].name });
}

export function gameName(g: GameType, deck: DeckDef): string {
  switch (g.kind) {
    case 'suit':
      return deck.suits[g.trump].name;
    case 'grand':
      return TERM.grand;
    case 'null':
      return TERM.null;
    case 'ramsch':
      return TERM.ramsch;
  }
}
