import { describe, expect, it } from 'vitest';
import type { Card } from '../src/cards.ts';
import { legalMoves, toAct } from '../src/hand.ts';
import { givenDeal } from './support/scenario.ts';

const deal: Record<'forehand' | 'middlehand' | 'rearhand' | 'skat', Card[]> = {
  forehand: ['CJ', 'S7', 'S8', 'S9', 'SQ', 'SK', 'S10', 'SA', 'H7', 'H8'],
  middlehand: ['C7', 'C8', 'H9', 'HQ', 'HK', 'H10', 'HA', 'D7', 'D8', 'D9'],
  rearhand: ['DJ', 'C9', 'CQ', 'CK', 'C10', 'CA', 'DQ', 'DK', 'D10', 'DA'],
  skat: ['SJ', 'HJ'],
};
const grand = () => givenDeal(deal).biddingWonBy('middlehand', 18).playHand().declare('grand');

describe('playing tricks', () => {
  it('forehand leads the first trick, whoever declared', () => {
    expect(toAct(grand().state)).toBe(0);
  });

  it('players follow in seat order and only the player to act has legal cards', () => {
    const s = grand();
    expect(legalMoves(s.state, 1)).toEqual([]);
    s.play('S7');
    expect(toAct(s.state)).toBe(1);
    expect(legalMoves(s.state, 0)).toEqual([]);
  });

  it('a jack lead must be followed with trump, not with its printed suit', () => {
    const s = grand().play('CJ');
    expect(legalMoves(s.state, 1)).toHaveLength(10);
    s.play('C7');
    expect(legalMoves(s.state, 2)).toEqual(['DJ']);
  });

  it('records the trick and lets its winner lead the next one', () => {
    const s = grand().play('S7', 'H9', 'DJ');
    expect(s.state.tricks[0]).toEqual({
      leader: 0,
      cards: [
        { seat: 0, card: 'S7' },
        { seat: 1, card: 'H9' },
        { seat: 2, card: 'DJ' },
      ],
      winner: 2,
      points: 2,
    });
    expect(s.state.trick).toEqual([]);
    expect(toAct(s.state)).toBe(2);
  });

  it('rejects cards that break suit-following or are not in the hand', () => {
    grand()
      .play('H7')
      .expectRejected('middlehand', { type: 'play', card: 'C7' }, 'illegal_card')
      .expectRejected('middlehand', { type: 'play', card: 'SA' }, 'illegal_card');
  });

  it('rejects out-of-turn plays and non-play actions', () => {
    grand()
      .expectRejected('middlehand', { type: 'play', card: 'C7' }, 'not_your_turn')
      .expectRejected('forehand', { type: 'takeSkat' }, 'play_a_card');
  });

  it('a suit or Grand game is played to the tenth trick', () => {
    const s = grand().playOut();
    expect(s.state.tricks).toHaveLength(10);
    expect(s.state.phase).toBe('done');
    expect(s.state.hands.flat()).toEqual([]);
  });
});

describe('after the hand', () => {
  it('rejects every further action as hand_over', () => {
    const s = grand().playOut();
    s.expectRejected('forehand', { type: 'play', card: 'CJ' }, 'hand_over');
    s.expectRejected('middlehand', { type: 'bid', value: 18 }, 'hand_over');
  });
});
