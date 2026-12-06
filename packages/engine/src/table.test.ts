import { describe, expect, it } from 'vitest';
import type { GameResult, HandResult, RamschResult } from './hand.ts';
import {
  DEFAULT_SETTINGS,
  type TableSettings,
  bockFactor,
  bockRemainingAfter,
  bockTriggered,
  deltasByUser,
  lossesOnly,
  nextDealer,
  opponentsPay,
  rotation,
} from './table.ts';

const game = (over: Partial<GameResult>): GameResult =>
  ({
    kind: 'game',
    declarer: 1,
    won: true,
    finalValue: 48,
    gameValue: 48,
    kontra: null,
    sixtySixty: false,
    ...over,
  }) as GameResult;
const ramsch = (over: Partial<RamschResult>): RamschResult =>
  ({ kind: 'ramsch', losers: [2], loss: 40, durchmarsch: null, ...over }) as RamschResult;
const PASSED: HandResult = { kind: 'passed' };

describe('scoring modes', () => {
  it.each<[string, HandResult, ReturnType<typeof lossesOnly.score>, ReturnType<typeof opponentsPay.score>]>([
    [
      'won game',
      game({}),
      [],
      [
        { seat: 0, delta: -48 },
        { seat: 2, delta: -48 },
      ],
    ],
    ['lost game: declarer pays double', game({ won: false }), [{ seat: 1, delta: -96 }], [{ seat: 1, delta: -96 }]],
    [
      'Ramsch: the losers pay the loss',
      ramsch({ losers: [0, 2] }),
      [
        { seat: 0, delta: -40 },
        { seat: 2, delta: -40 },
      ],
      [
        { seat: 0, delta: -40 },
        { seat: 2, delta: -40 },
      ],
    ],
    ['eingepasst: nobody', PASSED, [], []],
  ])('%s', (_, r, losses, opponents) => {
    expect(lossesOnly.score(r)).toEqual(losses);
    expect(opponentsPay.score(r)).toEqual(opponents);
  });
});

describe('seat rotation', () => {
  it('with three members the dealer plays Hinterhand', () => {
    expect(rotation(3, 0)).toEqual({ players: [1, 2, 0], sittingOut: [] });
  });

  it('with four or more the dealer and the rest beyond three sit out', () => {
    expect(rotation(4, 0)).toEqual({ players: [1, 2, 3], sittingOut: [0] });
    expect(rotation(4, 3)).toEqual({ players: [0, 1, 2], sittingOut: [3] });
    expect(rotation(5, 2)).toEqual({ players: [3, 4, 0], sittingOut: [1, 2] });
    expect(rotation(6, 5).sittingOut).toEqual([3, 4, 5]);
  });

  it('needs three members', () => {
    expect(() => rotation(2, 0)).toThrow();
  });
});

describe('Bock triggers', () => {
  const all: TableSettings = {
    ...DEFAULT_SETTINGS,
    bockTriggers: { sixtySixty: true, kontraLost: true, value100: true },
  };
  const none: TableSettings = {
    ...DEFAULT_SETTINGS,
    bockTriggers: { sixtySixty: false, kontraLost: false, value100: false },
  };

  it.each<[string, HandResult, keyof TableSettings['bockTriggers'] | null]>([
    ['60:60', game({ sixtySixty: true, won: false }), 'sixtySixty'],
    ['a lost Kontra game', game({ kontra: 2, won: false }), 'kontraLost'],
    ['a game value of 100', game({ gameValue: 100 }), 'value100'],
    ['a won Kontra game', game({ kontra: 2 }), null],
    ['a game value of 99', game({ gameValue: 99 }), null],
    ['Ramsch', ramsch({}), null],
    ['eingepasst', PASSED, null],
  ])('%s', (_, r, trigger) => {
    expect(bockTriggered(r, all)).toBe(trigger !== null);
    expect(bockTriggered(r, none)).toBe(false);
    if (trigger) {
      expect(bockTriggered(r, { ...none, bockTriggers: { ...none.bockTriggers, [trigger]: true } })).toBe(true);
      expect(bockTriggered(r, { ...all, bock: false })).toBe(false);
    }
  });
});

describe('dealer and Bock bookkeeping', () => {
  it('the first hand is dealt by the first member', () => {
    expect(nextDealer([1, 2, 3], null)).toBe(0);
  });

  it('the deal passes to the next member in seat order, wrapping round', () => {
    expect(nextDealer([1, 2, 3, 4], 2)).toBe(2);
    expect(nextDealer([1, 2, 3, 4], 4)).toBe(0);
  });

  it('skips seats of members who left or are inactive', () => {
    expect(nextDealer([1, 3, 5], 3)).toBe(2);
    expect(nextDealer([1, 3, 5], 4)).toBe(2);
  });

  it('Bock doubles while Bock hands remain and the table plays Bock', () => {
    expect(bockFactor(DEFAULT_SETTINGS, 2)).toBe(2);
    expect(bockFactor(DEFAULT_SETTINGS, 0)).toBe(1);
    expect(bockFactor({ ...DEFAULT_SETTINGS, bock: false }, 2)).toBe(1);
  });

  it.each([
    [0, false, 4, 0],
    [0, true, 4, 4],
    [3, false, 4, 2],
    [3, true, 4, 6],
  ])('%i Bock hands left, trigger %s, %i members → %i left', (left, triggered, members, after) => {
    expect(bockRemainingAfter(left, triggered, members)).toBe(after);
  });

  it('books the deltas on the user ids of the seats', () => {
    expect(deltasByUser('opponentsPay', game({ declarer: 0 }), [7, 8, 9])).toEqual({ 8: -48, 9: -48 });
    expect(deltasByUser('lossesOnly', game({ won: false }), [7, 8, 9])).toEqual({ 8: -96 });
  });
});
