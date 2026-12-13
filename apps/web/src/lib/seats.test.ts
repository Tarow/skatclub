import { describe, expect, it } from 'vitest';
import { entryText, lossPoints, placeIn } from './scoring';
import { initial, seatTone, userTone } from './seats';

describe('seatTone', () => {
  it('gives you your colour and the others the palette in seat order', () => {
    expect([1, 2, 3].map((id) => seatTone([1, 2, 3], 2, id))).toEqual(['p1', 'you', 'p2']);
  });

  it('uses all four player colours at a five-member table', () => {
    const ids = [10, 11, 12, 13, 14];
    expect(ids.map((id) => seatTone(ids, 10, id))).toEqual(['you', 'p1', 'p2', 'p3', 'p4']);
  });

  it('keeps a stable colour for someone no longer at the table', () => {
    expect(seatTone([1, 2, 3], 1, 6)).toBe(seatTone([1, 2, 3], 1, 6));
    expect(userTone(1, 1)).toBe('you');
    expect(userTone(1, 6)).toBe('p3');
  });

  it('takes the initial in upper case', () => {
    expect(initial('anna')).toBe('A');
    expect(initial('')).toBe('');
  });
});

describe('scores and places', () => {
  it('shows losses as positive points without a negative zero', () => {
    expect(lossPoints(-48)).toBe(48);
    expect(Object.is(lossPoints(0), 0)).toBe(true);
    expect(entryText('lower', -48)).toBe('+48');
  });

  it('shows plus points with their sign, also a loss', () => {
    expect(entryText('higher', 98)).toBe('+98');
    expect(entryText('higher', -146)).toBe('−146');
  });

  it('ranks fewer Verlustpunkte higher and lets ties share a place', () => {
    const totals = [0, -48, -48, -120];
    expect(totals.map((t) => placeIn(totals, t))).toEqual([1, 2, 2, 4]);
  });

  it('ranks more plus points higher', () => {
    const totals = [-146, 98, 30, 98];
    expect(totals.map((t) => placeIn(totals, t))).toEqual([4, 1, 3, 1]);
  });
});
