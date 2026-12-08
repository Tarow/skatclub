import { describe, expect, it } from 'vitest';
import type { Card, Suit } from './cards.ts';
import {
  type GameType,
  BID_VALUES,
  GAME_KEYS,
  baseValue,
  gameKey,
  gameOfKey,
  legalCards,
  levelsOf,
  matadors,
  nullValue,
  sortHand,
  trickWinner,
} from './rules.ts';

const suit = (trump: Suit): GameType => ({ kind: 'suit', trump });
const GRAND: GameType = { kind: 'grand' };
const NULL: GameType = { kind: 'null' };
const RAMSCH: GameType = { kind: 'ramsch' };

/** Every card in `order` beats every later one when it is played second onto it as a lead. */
function expectStrongestFirst(order: Card[], g: GameType) {
  for (let i = 0; i < order.length; i++)
    for (let j = i + 1; j < order.length; j++) {
      expect(trickWinner([order[j]!, order[i]!], g), `${order[i]} beats ${order[j]}`).toBe(1);
      expect(trickWinner([order[i]!, order[j]!], g), `${order[i]} holds against ${order[j]}`).toBe(0);
    }
}

describe('card order', () => {
  it('suit game: jacks Kreuz > Pik > Herz > Karo, then A 10 K Q 9 8 7 of trumps', () => {
    expectStrongestFirst(['CJ', 'SJ', 'HJ', 'DJ', 'HA', 'H10', 'HK', 'HQ', 'H9', 'H8', 'H7'], suit('H'));
  });

  it('Grand: only the jacks are trumps, ranked Kreuz > Pik > Herz > Karo', () => {
    expectStrongestFirst(['CJ', 'SJ', 'HJ', 'DJ', 'SA', 'S10', 'SK', 'SQ', 'S9', 'S8', 'S7'], GRAND);
  });

  it('Ramsch ranks like Grand', () => {
    expectStrongestFirst(['CJ', 'SJ', 'HJ', 'DJ', 'DA', 'D10', 'DK'], RAMSCH);
  });

  it('Null: A K Q J 10 9 8 7 within each suit, no trumps', () => {
    expectStrongestFirst(['CA', 'CK', 'CQ', 'CJ', 'C10', 'C9', 'C8', 'C7'], NULL);
  });
});

describe('trick winner', () => {
  it.each<[string, Card[], GameType, number]>([
    ['highest card of the led suit', ['C7', 'CA', 'C10'], GRAND, 1],
    ['a card of another suit never wins', ['C7', 'SA', 'HA'], GRAND, 0],
    ['any trump beats the led suit', ['CA', 'H7', 'C10'], suit('H'), 1],
    ['a later trump only wins if higher', ['C7', 'SA', 'C8'], suit('H'), 2],
    ['a jack beats the trump ace', ['HA', 'SJ', 'H10'], suit('H'), 1],
    ['a jack beats an ace in Grand', ['CA', 'DJ', 'C10'], GRAND, 1],
    ['the highest jack wins', ['HJ', 'DJ', 'CJ'], GRAND, 2],
    ['a jack in Null is just a card of its suit', ['CJ', 'C10', 'CQ'], NULL, 2],
    ['Null: other suits never win', ['C7', 'HA', 'C8'], NULL, 2],
  ])('%s', (_, trick, g, winner) => {
    expect(trickWinner(trick, g)).toBe(winner);
  });
});

describe('following suit (Bedienpflicht)', () => {
  const hand: Card[] = ['CJ', 'C7', 'S8', 'HA', 'H7'];

  it('the lead is free', () => {
    expect(legalCards(hand, [], suit('H'))).toEqual(hand);
  });

  it('must follow the led suit', () => {
    expect(legalCards(hand, ['SA'], GRAND)).toEqual(['S8']);
  });

  it('jacks count as trump, not as their printed suit', () => {
    expect(legalCards(hand, ['CA'], GRAND)).toEqual(['C7']);
    expect(legalCards(hand, ['DJ'], GRAND)).toEqual(['CJ']);
    expect(legalCards(hand, ['H10'], suit('H'))).toEqual(['CJ', 'HA', 'H7']);
    expect(legalCards(hand, ['SJ'], suit('S'))).toEqual(['CJ', 'S8']);
  });

  it('in Null jacks follow their own suit', () => {
    expect(legalCards(hand, ['CA'], NULL)).toEqual(['CJ', 'C7']);
    expect(legalCards(hand, ['DJ'], NULL)).toEqual(hand);
  });

  it('when void, any card may be played', () => {
    expect(legalCards(hand, ['DA'], GRAND)).toEqual(hand);
  });
});

describe('matadors', () => {
  it.each<[string, Card[], GameType, number]>([
    ['mit 1', ['CJ', 'HJ'], suit('C'), 1],
    ['mit 2', ['CJ', 'SJ', 'DJ', 'CA'], suit('C'), 2],
    ['mit 4 in Grand: all jacks', ['CJ', 'SJ', 'HJ', 'DJ'], GRAND, 4],
    ['mit 7: all jacks and A 10 K of trumps', ['CJ', 'SJ', 'HJ', 'DJ', 'CA', 'C10', 'CK'], suit('C'), 7],
    ['mit 11: every trump', ['CJ', 'SJ', 'HJ', 'DJ', 'DA', 'D10', 'DK', 'DQ', 'D9', 'D8', 'D7'], suit('D'), 11],
    ['ohne 1', ['SJ', 'HJ'], suit('C'), -1],
    ['ohne 2', ['HJ', 'CA'], suit('C'), -2],
    ['ohne 4 in Grand: no jack', ['H7'], GRAND, -4],
    ['ohne 10: only the trump 7', ['C7'], suit('C'), -10],
    ['ohne 11: no trump at all', ['H7'], suit('C'), -11],
    ['Null has none', ['CJ', 'SJ'], NULL, 0],
  ])('%s', (_, cards, g, n) => {
    expect(matadors(cards, g)).toBe(n);
  });
});

describe('game values', () => {
  it.each<[GameType, number]>([
    [suit('C'), 12],
    [suit('S'), 11],
    [suit('H'), 10],
    [suit('D'), 9],
    [GRAND, 24],
    [NULL, 0],
    [RAMSCH, 0],
  ])('base value of %o is %i', (g, v) => {
    expect(baseValue(g)).toBe(v);
  });

  it.each([
    [false, false, 23],
    [true, false, 35],
    [false, true, 46],
    [true, true, 59],
  ])('Null (hand %s, ouvert %s) = %i', (hand, ouvert, v) => {
    expect(nullValue({ hand, ouvert, schneider: false, schwarz: false })).toBe(v);
  });

  it('the bid ladder starts 18, 20, 22, 23, 24, 27, 30 …', () => {
    expect(BID_VALUES.slice(0, 12)).toEqual([18, 20, 22, 23, 24, 27, 30, 33, 35, 36, 40, 44]);
  });

  it('the bid ladder holds every reachable game value and nothing else', () => {
    expect(BID_VALUES).toContain(59);
    expect(BID_VALUES.at(-1)).toBe(264);
    expect(BID_VALUES).not.toContain(19);
    for (const v of BID_VALUES)
      expect([9, 10, 11, 12, 24].some((b) => v % b === 0) || [23, 35, 46, 59].includes(v), String(v)).toBe(true);
    expect([...BID_VALUES].sort((a, b) => a - b)).toEqual(BID_VALUES);
  });

  it('game keys round-trip', () => {
    for (const k of GAME_KEYS) expect(gameKey(gameOfKey(k))).toBe(k);
  });
});

describe('sortHand', () => {
  // the hand from the design's sorting board
  const hand: Card[] = ['D7', 'S8', 'HK', 'CA', 'SA', 'CJ', 'H9', 'HJ', 'CQ', 'S10'];

  it('sorts as Grand before the Ansage', () => {
    expect(sortHand(hand)).toEqual(['CJ', 'HJ', 'CA', 'CQ', 'SA', 'S10', 'S8', 'HK', 'H9', 'D7']);
    expect(sortHand(hand, GRAND)).toEqual(sortHand(hand));
  });

  it('puts the trump suit after the jacks, the others in rank order', () => {
    expect(sortHand(hand, suit('S'))).toEqual(['CJ', 'HJ', 'SA', 'S10', 'S8', 'CA', 'CQ', 'HK', 'H9', 'D7']);
    expect(sortHand(hand, suit('H'))).toEqual(['CJ', 'HJ', 'HK', 'H9', 'CA', 'CQ', 'SA', 'S10', 'S8', 'D7']);
    expect(sortHand(['SJ', 'DJ', 'D7', 'HA', 'S7', 'C8'], suit('D'))).toEqual(['SJ', 'DJ', 'D7', 'C8', 'S7', 'HA']);
  });

  it('sorts jacks into their suits in Null', () => {
    expect(sortHand(hand, NULL)).toEqual(['CA', 'CQ', 'CJ', 'SA', 'S10', 'S8', 'HK', 'HJ', 'H9', 'D7']);
  });
});

describe('multiplier levels', () => {
  const ann = (over = {}) => ({ hand: false, schneider: false, schwarz: false, ouvert: false, ...over });

  it.each<[string, ReturnType<typeof ann>, boolean, boolean, string[]]>([
    ['nothing', ann(), false, false, []],
    ['Hand', ann({ hand: true }), false, false, ['hand']],
    ['Schneider reached', ann(), true, false, ['schneider']],
    ['Schwarz reached (incl. Schneider)', ann(), true, true, ['schneider', 'schwarz']],
    [
      'Schneider announced, missed',
      ann({ hand: true, schneider: true }),
      false,
      false,
      ['hand', 'schneider', 'schneiderAnnounced'],
    ],
    [
      'Ouvert',
      ann({ hand: true, schneider: true, schwarz: true, ouvert: true }),
      true,
      true,
      ['hand', 'schneider', 'schneiderAnnounced', 'schwarz', 'schwarzAnnounced', 'ouvert'],
    ],
  ])('%s', (_, a, schneider, schwarz, levels) => {
    expect(levelsOf(a, schneider, schwarz)).toEqual(levels);
  });
});
