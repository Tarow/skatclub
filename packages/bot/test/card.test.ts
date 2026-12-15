import { describe, expect, it } from 'vitest';
import { type Card, type Seat, type TrickRecord, DEFAULT_VARIANTS, rng } from '@skat/engine';
import { cardScores } from '../src/evaluate.ts';
import { heuristicCard } from '../src/heuristics.ts';
import type { Observation } from '../src/observation.ts';

/** Seat 0 plays Hearts and is to lead after the given tricks. */
function declarerToLead(
  hand: Card[],
  tricks: [Seat, Card, Card, Card, Seat, number][],
  discarded: Card[],
): Observation {
  const records: TrickRecord[] = tricks.map(([leader, a, b, c, winner, points]) => ({
    leader,
    cards: [a, b, c].map((card, i) => ({ seat: ((leader + i) % 3) as Seat, card })),
    winner,
    points,
  }));
  const left = hand.length;
  return {
    seat: 0,
    config: { ...DEFAULT_VARIANTS, kontra: false, ramsch: false, jungfrau: false, durchmarsch: false, bock: 1 },
    phase: 'playing',
    hand,
    bidding: { step: 3, bidder: 0, listener: null, awaiting: 'bidder', value: 18 },
    bidLog: [],
    declarer: 0,
    bid: 18,
    skatTaken: true,
    skat: discarded,
    discarded,
    game: { kind: 'suit', trump: 'H' },
    announcements: { hand: false, schneider: false, schwarz: false, ouvert: false },
    kontra: null,
    re: false,
    tricks: records,
    trick: [],
    ouvert: null,
    handCounts: [left, left, left],
    toAct: 0,
    legal: hand,
    canKontra: false,
    canRe: false,
  };
}

describe('declarer lead', () => {
  it('draws an outstanding Jack with a low trump instead of the trump Ace', () => {
    const o = declarerToLead(
      ['HA', 'H10', 'H8', 'H7', 'SA', 'CA', 'D7', 'DA', 'S9'],
      [[0, 'S7', 'SK', 'SQ', 0, 7]],
      ['C7', 'C8'],
    );
    expect(heuristicCard(o)).toBe('H7');
  });

  it('cashes the highest trump still out', () => {
    const o = declarerToLead(
      ['CJ', 'HA', 'H8', 'H7', 'SA', 'CA', 'D7', 'DA', 'S9'],
      [[0, 'S7', 'SK', 'SQ', 0, 7]],
      ['C7', 'C8'],
    );
    expect(heuristicCard(o)).toBe('CJ');
  });

  it('keeps the trump Ace from the last Jack when the game is won either way', () => {
    // 61 points in; the Club Jack is with seat 1, as seat 2 showed out of trumps
    const o = declarerToLead(
      ['HA', 'H7', 'SA'],
      [
        [0, 'SJ', 'HJ', 'DJ', 0, 6],
        [0, 'H10', 'HK', 'HQ', 0, 17],
        [0, 'H9', 'H8', 'C8', 0, 0],
        [0, 'CA', 'C10', 'CK', 0, 25],
        [0, 'SQ', 'S10', 'SK', 1, 17],
        [1, 'DA', 'DK', 'DQ', 1, 18],
        [1, 'D7', 'CQ', 'D10', 0, 13],
      ],
      ['D9', 'D8'],
    );
    const scores = cardScores(o, { worlds: 8, inference: false, random: rng(1), budget: { nodes: 1_000_000 } })!;
    expect(scores.get('HA')!).toBeLessThan(Math.max(...scores.values()));
  });

  it('scores touching cards of equal points alike', () => {
    const o = declarerToLead(
      ['H9', 'H8', 'H7', 'SA', 'S10', 'D7', 'CJ', 'DA', 'CA'],
      [[0, 'S7', 'SK', 'SQ', 0, 7]],
      ['C7', 'C8'],
    );
    const scores = cardScores(o, { worlds: 4, inference: false, random: rng(2), budget: { nodes: 2_000_000 } })!;
    expect(scores.get('H8')).toBe(scores.get('H9'));
    expect(scores.get('H7')).toBe(scores.get('H9'));
    expect([...scores.keys()]).toEqual(o.legal);
  });
});
