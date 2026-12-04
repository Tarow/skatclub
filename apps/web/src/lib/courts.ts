import type { Suit } from '@skat/engine';
import type { DeckId } from './deck';

export type CourtRank = 'J' | 'Q' | 'K';

export interface CourtFigure {
  head: 'crown' | 'crown-arched' | 'coronet' | 'cap' | 'beret' | 'plume-hat';
  hair: 'short' | 'curls' | 'long';
  hairColor: string;
  beard: 'none' | 'full' | 'pointed' | 'mustache';
  collar: 'ermine' | 'ruff' | 'square';
  /** held upright in the right hand */
  item: 'none' | 'scepter' | 'sword' | 'halberd' | 'axe';
  /** held in the left hand */
  held: 'none' | 'orb' | 'flower';
  secondary: string;
  /** two-coloured (mi-parti) garment, typical of the German pattern */
  split: boolean;
  /** German pattern: where the suit sign sits; Ober carries it high, Unter low */
  sign: 'none' | 'high' | 'low';
}

const BLUE = 'var(--court-blue)';
const GOLD = 'var(--court-gold)';
const INK = 'var(--card-ink)';
const BROWN = 'var(--suit-eichel)';
const SILVER = 'var(--court-silver)';

type Partial4 = Record<Suit, Partial<CourtFigure>>;

function build(base: CourtFigure, per: Partial4): Record<Suit, CourtFigure> {
  return {
    C: { ...base, ...per.C },
    S: { ...base, ...per.S },
    H: { ...base, ...per.H },
    D: { ...base, ...per.D },
  };
}

const frenchKing: CourtFigure = {
  head: 'crown',
  hair: 'curls',
  hairColor: INK,
  beard: 'full',
  collar: 'ermine',
  item: 'scepter',
  held: 'none',
  secondary: BLUE,
  split: false,
  sign: 'none',
};
const frenchQueen: CourtFigure = {
  head: 'coronet',
  hair: 'long',
  hairColor: GOLD,
  beard: 'none',
  collar: 'square',
  item: 'none',
  held: 'flower',
  secondary: BLUE,
  split: false,
  sign: 'none',
};
const frenchJack: CourtFigure = {
  head: 'cap',
  hair: 'short',
  hairColor: BROWN,
  beard: 'none',
  collar: 'ruff',
  item: 'halberd',
  held: 'none',
  secondary: GOLD,
  split: false,
  sign: 'none',
};

const germanKing: CourtFigure = { ...frenchKing, head: 'crown-arched' };
const germanOber: CourtFigure = {
  head: 'plume-hat',
  hair: 'short',
  hairColor: BROWN,
  beard: 'pointed',
  collar: 'ruff',
  item: 'none',
  held: 'none',
  secondary: BLUE,
  split: true,
  sign: 'high',
};
const germanUnter: CourtFigure = {
  head: 'beret',
  hair: 'short',
  hairColor: GOLD,
  beard: 'none',
  collar: 'ruff',
  item: 'halberd',
  held: 'none',
  secondary: GOLD,
  split: true,
  sign: 'low',
};

export const COURTS: Record<DeckId, Record<CourtRank, Record<Suit, CourtFigure>>> = {
  french: {
    K: build(frenchKing, {
      C: { hairColor: SILVER, held: 'orb' },
      S: { beard: 'pointed', item: 'sword', secondary: GOLD },
      H: { hairColor: GOLD, item: 'sword' },
      D: { hairColor: BROWN, beard: 'pointed', item: 'axe' },
    }),
    Q: build(frenchQueen, {
      C: {},
      S: { hairColor: INK, item: 'scepter', secondary: GOLD },
      H: { hairColor: BROWN, secondary: GOLD },
      D: { item: 'scepter', held: 'none' },
    }),
    J: build(frenchJack, {
      C: {},
      S: { hairColor: INK, beard: 'mustache', secondary: BLUE },
      H: { hairColor: GOLD, item: 'sword', secondary: BLUE },
      D: { beard: 'mustache', item: 'axe', secondary: BLUE },
    }),
  },
  german: {
    K: build(germanKing, {
      C: { hairColor: SILVER },
      S: { beard: 'pointed', secondary: GOLD },
      H: { hairColor: GOLD, item: 'sword' },
      D: { hairColor: BROWN, beard: 'pointed', secondary: BLUE },
    }),
    Q: build(germanOber, {
      C: { secondary: GOLD },
      S: { hairColor: INK, beard: 'mustache' },
      H: { hairColor: GOLD, secondary: GOLD },
      D: { beard: 'full' },
    }),
    J: build(germanUnter, {
      C: { hairColor: BROWN },
      S: { item: 'sword', secondary: BLUE },
      H: { hairColor: BROWN, beard: 'mustache', secondary: BLUE },
      D: { item: 'sword', secondary: BLUE },
    }),
  },
};
