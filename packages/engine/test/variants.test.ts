import { describe, expect, it } from 'vitest';
import type { Card } from '../src/cards.ts';
import { DEFAULT_VARIANTS, canKontra, canRe } from '../src/hand.ts';
import { DEFAULT_SETTINGS, handConfigFor } from '../src/table.ts';
import { givenDeal } from './support/scenario.ts';

const WEAK: Card[] = ['C7', 'C8', 'C9', 'S7', 'S8', 'S9', 'H7', 'H8', 'H9', 'D7'];
const ALL_LOW: Card[] = ['C7', 'C8', 'C9', 'S7', 'S8', 'S9', 'H7', 'H8', 'D7', 'D8'];
const STRONG: Card[] = ['CJ', 'SJ', 'HJ', 'DJ', 'CA', 'C10', 'CK', 'CQ', 'C9', 'H7'];

const grandHand = (variants = {}) =>
  givenDeal({ forehand: WEAK, skat: ['D8', 'D9'] }, variants)
    .biddingWonBy('forehand', 18)
    .playHand()
    .declare('grand');

describe('rule variants', () => {
  it('defaults: Kontra/Re before the first card, no Kontra in Null, announced Schwarz ends early', () => {
    expect(DEFAULT_VARIANTS).toEqual({
      kontraUntil: 'firstCard',
      reUntil: 'firstCard',
      kontraInNull: false,
      announcedSchwarzEndsEarly: true,
    });
  });

  it('handConfigFor applies the defaults and the table settings', () => {
    expect(handConfigFor({ ...DEFAULT_SETTINGS, kontra: false, jungfrau: undefined }, 2)).toEqual({
      ...DEFAULT_VARIANTS,
      kontra: false,
      ramsch: true,
      jungfrau: true,
      durchmarsch: true,
      bock: 2,
    });
  });

  describe('kontraUntil', () => {
    it('firstCard: every defender may say Kontra before the lead, nobody after it', () => {
      const s = grandHand();
      expect(canKontra(s.state, 1) && canKontra(s.state, 2)).toBe(true);
      s.play('C7');
      expect(canKontra(s.state, 1) || canKontra(s.state, 2)).toBe(false);
    });

    it('ownFirstCard: a defender may say Kontra until playing their own first card', () => {
      const s = grandHand({ kontraUntil: 'ownFirstCard' }).play('C7');
      expect(canKontra(s.state, 1)).toBe(true);
      s.play(s.state.hands[1][0]!);
      expect(canKontra(s.state, 1)).toBe(false);
      expect(canKontra(s.state, 2)).toBe(true);
    });

    it('nobody but a defender may say Kontra, and only once', () => {
      const s = grandHand();
      expect(canKontra(s.state, 0)).toBe(false);
      s.kontra('middlehand');
      expect(canKontra(s.state, 2)).toBe(false);
    });
  });

  describe('reUntil', () => {
    it('firstCard: Re only between Kontra and the first card', () => {
      const s = grandHand();
      expect(canRe(s.state, 0)).toBe(false);
      s.kontra('rearhand');
      expect(canRe(s.state, 0)).toBe(true);
      expect(canRe(s.state, 1)).toBe(false);
      s.play('C7');
      expect(canRe(s.state, 0)).toBe(false);
    });

    it('ownSecondCard: Re after the declarer led if Kontra came before their next card', () => {
      const s = grandHand({ kontraUntil: 'ownFirstCard', reUntil: 'ownSecondCard' }).play('C7').kontra('middlehand');
      expect(canRe(s.state, 0)).toBe(true);
    });

    it('ownSecondCard: Re is gone once the declarer played after the Kontra', () => {
      const s = grandHand({ reUntil: 'ownSecondCard' }).kontra('middlehand').play('C7');
      expect(canRe(s.state, 0)).toBe(false);
    });
  });

  describe('kontraInNull', () => {
    const nullGame = (variants = {}) =>
      givenDeal({ middlehand: ALL_LOW, skat: ['H10', 'D10'] }, variants)
        .biddingWonBy('middlehand', 23)
        .takeSkat()
        .declare('null', { discard: ['H10', 'D10'] });

    it('off: no Kontra in Null', () => {
      expect(canKontra(nullGame().state, 0)).toBe(false);
    });

    it('on: Kontra doubles a Null game', () => {
      const s = nullGame({ kontraInNull: true }).kontra('forehand').playOut();
      s.expectResult({ won: true, gameValue: 23, finalValue: 46 });
    });
  });

  describe('announcedSchwarzEndsEarly', () => {
    const schwarzHand = (variants = {}) =>
      givenDeal({ forehand: STRONG }, variants)
        .biddingWonBy('forehand', 18)
        .playHand()
        .declare('grand', { schwarz: true })
        .play('H7');

    it('on: the first trick the defenders take ends the hand, lost', () => {
      const s = schwarzHand();
      s.playOut();
      s.expectResult({ won: false, tricksPlayed: 1, gameValue: 240, schneider: false, schwarz: false });
    });

    it('off: the hand is played to the end and lost', () => {
      schwarzHand({ announcedSchwarzEndsEarly: false })
        .playOut()
        .expectResult({ won: false, tricksPlayed: 10, gameValue: 240 });
    });

    it('also applies to Ouvert, which announces Schwarz', () => {
      givenDeal({ forehand: STRONG })
        .biddingWonBy('forehand', 18)
        .playHand()
        .declare('grand', { ouvert: true })
        .play('H7')
        .playOut()
        .expectResult({ won: false, tricksPlayed: 1, gameValue: 264 });
    });

    it('an early end never counts as 60:60', () => {
      const s = schwarzHand().playOut();
      expect(s.game.sixtySixty).toBe(false);
    });
  });
});
