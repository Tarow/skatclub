import { describe, expect, it } from 'vitest';
import type { Card } from './cards.ts';
import { type Seat } from './hand.ts';
import { givenDeal } from '../test/support/scenario.ts';
import { handView } from './view.ts';

const ALL_LOW: Card[] = ['C7', 'C8', 'C9', 'S7', 'S8', 'S9', 'H7', 'H8', 'D7', 'D8'];
const SEATS: (Seat | null)[] = [0, 1, 2, null];

describe('per-player view', () => {
  it('shows each player only their own cards and the others’ card counts', () => {
    const s = givenDeal({});
    for (const seat of [0, 1, 2] as const) {
      const v = handView(s.state, seat);
      expect(v.hand).toEqual(s.state.hands[seat]);
      expect(v.handCounts).toEqual([10, 10, 10]);
      expect(v.reveal).toBeNull();
    }
    expect(handView(s.state, null).hand).toEqual([]);
  });

  it('only the player to act gets legal cards', () => {
    const s = givenDeal({}).biddingWonBy('forehand').playHand().declare('grand');
    expect(handView(s.state, 0).legal).toEqual(s.state.hands[0]);
    expect(handView(s.state, 1).legal).toEqual([]);
    expect(handView(s.state, null).legal).toEqual([]);
  });

  it('the Skat is hidden, except from the declarer between pickup and declaration', () => {
    const s = givenDeal({ skat: ['DA', 'D10'] }).biddingWonBy('middlehand');
    for (const seat of SEATS) expect(handView(s.state, seat).skat).toBeNull();
    s.takeSkat();
    expect(handView(s.state, 1).skat).toEqual(['DA', 'D10']);
    for (const seat of [0, 2, null] as const) expect(handView(s.state, seat).skat).toBeNull();
    s.declare('grand', { discard: ['DA', 'D10'] });
    for (const seat of SEATS) expect(handView(s.state, seat).skat).toBeNull();
  });

  it('a Hand game never shows the Skat before the end', () => {
    const s = givenDeal({}).biddingWonBy('forehand').playHand();
    for (const seat of SEATS) expect(handView(s.state, seat).skat).toBeNull();
  });

  it('the game is only shown once it is declared', () => {
    const s = givenDeal({}).biddingWonBy('forehand').playHand();
    expect(handView(s.state, 1).game).toBeNull();
    s.declare('H');
    expect(handView(s.state, 1).game).toEqual({ kind: 'suit', trump: 'H' });
  });

  it('the bid log holds only bids, holds and passes', () => {
    const s = givenDeal({}).biddingWonBy('forehand', 20).playHand().declare('grand');
    expect(handView(s.state, 2).bidLog.map((b) => b.action.type)).toEqual(['bid', 'hold', 'pass', 'pass']);
  });

  it('Kontra and Re flags follow the seat', () => {
    const s = givenDeal({}).biddingWonBy('forehand').playHand().declare('grand');
    expect(([0, 1, 2] as const).map((p) => handView(s.state, p).canKontra)).toEqual([false, true, true]);
    s.kontra('middlehand');
    expect(([0, 1, 2] as const).map((p) => handView(s.state, p).canRe)).toEqual([true, false, false]);
    expect(handView(s.state, null).canKontra).toBe(false);
  });

  describe('Ouvert', () => {
    const nullOuvert = () =>
      givenDeal({ middlehand: ALL_LOW, skat: ['H10', 'D10'] })
        .biddingWonBy('middlehand', 59)
        .playHand()
        .declare('null', { ouvert: true });

    it('nobody sees the open hand before the declaration', () => {
      const s = givenDeal({ middlehand: ALL_LOW }).biddingWonBy('middlehand', 59).playHand();
      for (const seat of SEATS) expect(handView(s.state, seat).ouvert).toBeNull();
    });

    it('after the declaration every seat and spectator sees the declarer’s hand', () => {
      const s = nullOuvert();
      for (const seat of SEATS) expect(handView(s.state, seat).ouvert).toEqual(ALL_LOW);
    });

    it('the open hand shrinks as the declarer plays', () => {
      const s = nullOuvert().play('CA', 'C7');
      const open = handView(s.state, 0).ouvert!;
      expect(open).toHaveLength(9);
      expect(open).not.toContain('C7');
    });

    it('opponents still see only their own hand', () => {
      const s = nullOuvert();
      expect(handView(s.state, 0).hand).toEqual(s.state.hands[0]);
      expect(handView(s.state, 2).hand).toEqual(s.state.hands[2]);
      expect(handView(s.state, 1).hand).toEqual(ALL_LOW);
    });

    it('works for suit and Grand Ouvert too, and not for normal games', () => {
      const s = givenDeal({}).biddingWonBy('forehand').playHand().declare('grand', { ouvert: true });
      expect(handView(s.state, 2).ouvert).toEqual(s.state.hands[0]);
      const n = givenDeal({}).biddingWonBy('forehand').playHand().declare('grand');
      expect(handView(n.state, 2).ouvert).toBeNull();
    });
  });

  it('reveals everything once the hand is over', () => {
    const s = givenDeal({}).biddingWonBy('forehand').takeSkat();
    const discard = s.state.hands[0].slice(0, 2) as [Card, Card];
    s.declare('grand', { discard }).playOut();
    const v = handView(s.state, 2);
    expect(v.reveal).toEqual({
      hands: s.state.initial.hands,
      skat: s.state.initial.skat,
      discarded: discard,
      tricks: s.state.tricks,
    });
    expect(v.skat).toEqual(s.state.initial.skat);
    expect(v.result).toEqual(s.state.result);
  });
});
