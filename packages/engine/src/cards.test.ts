import { describe, expect, it } from 'vitest';
import {
  SUITS,
  cardOf,
  deal,
  dealFrom,
  fullDeck,
  isCard,
  parseCards,
  rankOf,
  rng,
  suitOf,
  sumPoints,
} from './cards.ts';
import { isSeat, seatAfter } from './hand.ts';

describe('deck', () => {
  it('has 32 distinct cards, 8 per suit', () => {
    const deck = fullDeck();
    expect(deck).toHaveLength(32);
    expect(new Set(deck).size).toBe(32);
    for (const s of SUITS) expect(deck.filter((c) => suitOf(c) === s)).toHaveLength(8);
  });

  it.each([
    ['A', 11],
    ['10', 10],
    ['K', 4],
    ['Q', 3],
    ['J', 2],
    ['9', 0],
    ['8', 0],
    ['7', 0],
  ] as const)('a %s is worth %i', (rank, points) => {
    for (const s of SUITS) expect(sumPoints([`${s}${rank}`])).toBe(points);
  });

  it('totals 120 card points', () => {
    expect(sumPoints(fullDeck())).toBe(120);
  });

  it('splits a card into suit and rank', () => {
    expect([suitOf('H10'), rankOf('H10')]).toEqual(['H', '10']);
    expect([suitOf('CJ'), rankOf('CJ')]).toEqual(['C', 'J']);
  });

  it('recognises only real cards', () => {
    expect(isCard('DA')).toBe(true);
    expect(isCard('D6')).toBe(false);
    expect(isCard('XA')).toBe(false);
    expect(isCard(42)).toBe(false);
  });
});

describe('dealing', () => {
  it('deals 10/10/10 and 2 into the Skat, using every card once', () => {
    const d = deal(42);
    expect(d.hands.map((h) => h.length)).toEqual([10, 10, 10]);
    expect(d.skat).toHaveLength(2);
    expect(new Set([...d.hands.flat(), ...d.skat]).size).toBe(32);
  });

  it('is reproducible from its seed and differs between seeds', () => {
    expect(deal(42)).toEqual(deal(42));
    expect(deal(43)).not.toEqual(deal(42));
  });

  it('draws random numbers in [0, 1) reproducibly', () => {
    const a = rng(7);
    const b = rng(7);
    for (let i = 0; i < 100; i++) {
      const x = a();
      expect(x).toBe(b());
      expect(x).toBeGreaterThanOrEqual(0);
      expect(x).toBeLessThan(1);
    }
  });
});

describe('card text and deal helpers', () => {
  it('parses cards written as text and rejects anything else', () => {
    expect(parseCards(' CJ  C7 DJ ')).toEqual(['CJ', 'C7', 'DJ']);
    expect(parseCards('')).toEqual([]);
    expect(() => parseCards('CJ X9')).toThrow('Not a card: X9');
  });

  it('builds a deal only from three hands and two Skat cards', () => {
    const d = deal(7);
    expect(dealFrom(d.hands, d.skat)).toEqual(d);
    expect(() => dealFrom(d.hands.slice(0, 2), d.skat)).toThrow();
    expect(() => dealFrom(d.hands, d.skat.slice(0, 1))).toThrow();
  });

  it('names every card by suit and rank', () => {
    expect(cardOf('H', '10')).toBe('H10');
    expect(fullDeck()).toHaveLength(32);
  });
});

describe('seats', () => {
  it('recognises the three seats', () => {
    expect([-1, 0, 1, 2, 3].map(isSeat)).toEqual([false, true, true, true, false]);
  });

  it('counts seats clockwise and wraps around', () => {
    expect(seatAfter(0, 1)).toBe(1);
    expect(seatAfter(2, 1)).toBe(0);
    expect(seatAfter(1, 5)).toBe(0);
    expect(seatAfter(0, -1)).toBe(2);
  });
});
