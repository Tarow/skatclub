import { describe, expect, it } from 'vitest';
import type { Card } from '../src/cards.ts';
import { givenDeal } from './support/scenario.ts';

// Complete hands from fixed deals, pinning the engine's results as they were before the cleanup.

const FOUR_JACKS_AND_CLUBS: Card[] = ['CJ', 'SJ', 'HJ', 'DJ', 'CA', 'C10', 'CK', 'CQ', 'C9', 'C8'];
const ALL_LOW: Card[] = ['C7', 'C8', 'C9', 'S7', 'S8', 'S9', 'H7', 'H8', 'D7', 'D8'];

describe('characterization: complete hands', () => {
  it('Kreuz mit 2, declarer takes every trick (Schneider Schwarz) = 60', () => {
    const s = givenDeal({
      forehand: ['CJ', 'SJ', 'CA', 'C10', 'CK', 'CQ', 'C9', 'SA', 'S10', 'HA'],
      middlehand: ['HJ', 'C8', 'SK', 'SQ', 'S9', 'H10', 'HK', 'DA', 'D10', 'D9'],
      rearhand: ['DJ', 'C7', 'S8', 'S7', 'HQ', 'H9', 'H8', 'H7', 'DK', 'DQ'],
      skat: ['D7', 'D8'],
    })
      .biddingWonBy('forehand', 18)
      .takeSkat()
      .declare('C', { discard: ['D7', 'D8'] })
      .playTricks(
        'CJ C8 C7',
        'SJ HJ DJ',
        'CA D9 DQ',
        'C10 S9 S7',
        'CK SQ S8',
        'CQ HK H7',
        'C9 H10 H8',
        'SA SK H9',
        'S10 D10 HQ',
        'HA DA DK',
      );
    s.expectResult({
      won: true,
      declarerPoints: 120,
      declarerTricks: 10,
      matadors: 2,
      schneider: true,
      schwarz: true,
      multiplier: 5,
      gameValue: 60,
      finalValue: 60,
    });
    s.expectDeltas('lossesOnly', {});
    s.expectDeltas('opponentsPay', { middlehand: -60, rearhand: -60 });
  });

  it('Pik with skat, weak declarer loses', () => {
    const s = givenDeal({ forehand: ['SJ', 'S7', 'S8', 'C7', 'C8', 'H7', 'H8', 'D7', 'D8', 'D9'], skat: ['C9', 'H9'] })
      .biddingWonBy('forehand', 18)
      .takeSkat()
      .declare('S', { discard: ['C9', 'H9'] })
      .playOut();
    expect(s.result).toMatchInlineSnapshot(`
      {
        "announcements": {
          "hand": false,
          "ouvert": false,
          "schneider": false,
          "schwarz": false,
        },
        "baseValue": 11,
        "bid": 18,
        "bock": 1,
        "declarer": 0,
        "declarerPoints": 20,
        "declarerTricks": 1,
        "defenderPoints": 100,
        "finalValue": 33,
        "game": {
          "kind": "suit",
          "trump": "S",
        },
        "gameValue": 33,
        "kind": "game",
        "kontra": null,
        "matadors": -1,
        "multiplier": 3,
        "overbid": false,
        "re": false,
        "schneider": true,
        "schwarz": false,
        "sixtySixty": false,
        "tricksPlayed": 10,
        "won": false,
      }
    `);
    s.expectDeltas('lossesOnly', { forehand: -2 * s.game.finalValue });
    s.expectDeltas('opponentsPay', { forehand: -2 * s.game.finalValue });
  });

  it('Grand Hand mit 4', () => {
    const s = givenDeal({ forehand: [...FOUR_JACKS_AND_CLUBS.slice(0, 7), 'SA', 'S10', 'HA'] })
      .biddingWonBy('forehand', 18)
      .playHand()
      .declare('grand')
      .playOut();
    expect(s.result).toMatchInlineSnapshot(`
      {
        "announcements": {
          "hand": true,
          "ouvert": false,
          "schneider": false,
          "schwarz": false,
        },
        "baseValue": 24,
        "bid": 18,
        "bock": 1,
        "declarer": 0,
        "declarerPoints": 120,
        "declarerTricks": 10,
        "defenderPoints": 0,
        "finalValue": 192,
        "game": {
          "kind": "grand",
        },
        "gameValue": 192,
        "kind": "game",
        "kontra": null,
        "matadors": 4,
        "multiplier": 8,
        "overbid": false,
        "re": false,
        "schneider": true,
        "schwarz": true,
        "sixtySixty": false,
        "tricksPlayed": 10,
        "won": true,
      }
    `);
  });

  it('Null won: declarer never takes a trick', () => {
    const s = givenDeal({ middlehand: ALL_LOW, skat: ['H10', 'D10'] })
      .biddingWonBy('middlehand', 23)
      .takeSkat()
      .declare('null', { discard: ['H10', 'D10'] })
      .playOut();
    s.expectResult({ won: true, gameValue: 23, declarerTricks: 0, tricksPlayed: 10 });
    s.expectDeltas('lossesOnly', {});
    s.expectDeltas('opponentsPay', { forehand: -23, rearhand: -23 });
  });

  it('Null Hand lost: ends after the first trick the declarer takes', () => {
    const s = givenDeal({ forehand: ['CA', 'C7', 'S7', 'S8', 'S9', 'H7', 'H8', 'H9', 'D7', 'D8'], skat: ['D9', 'DQ'] })
      .biddingWonBy('forehand', 18)
      .playHand()
      .declare('null')
      .play('CA')
      .playOut();
    expect(s.result).toMatchInlineSnapshot(`
      {
        "announcements": {
          "hand": true,
          "ouvert": false,
          "schneider": false,
          "schwarz": false,
        },
        "baseValue": 35,
        "bid": 18,
        "bock": 1,
        "declarer": 0,
        "declarerPoints": 16,
        "declarerTricks": 1,
        "defenderPoints": 0,
        "finalValue": 35,
        "game": {
          "kind": "null",
        },
        "gameValue": 35,
        "kind": "game",
        "kontra": null,
        "matadors": 0,
        "multiplier": 1,
        "overbid": false,
        "re": false,
        "schneider": false,
        "schwarz": false,
        "sixtySixty": false,
        "tricksPlayed": 1,
        "won": false,
      }
    `);
    s.expectDeltas('lossesOnly', { forehand: -70 });
  });

  it('Null Ouvert won = 46, Null Ouvert Hand won = 59', () => {
    givenDeal({ middlehand: ALL_LOW, skat: ['H10', 'D10'] })
      .biddingWonBy('middlehand', 46)
      .takeSkat()
      .declare('null', { discard: ['H10', 'D10'], ouvert: true })
      .playOut()
      .expectResult({
        won: true,
        gameValue: 46,
        announcements: { hand: false, schneider: false, schwarz: false, ouvert: true },
      });
    givenDeal({ middlehand: ALL_LOW, skat: ['H10', 'D10'] })
      .biddingWonBy('middlehand', 59)
      .playHand()
      .declare('null', { ouvert: true })
      .playOut()
      .expectResult({ won: true, gameValue: 59 });
  });

  it('Grand Ouvert mit 4, all tricks = 264', () => {
    const s = givenDeal({ forehand: FOUR_JACKS_AND_CLUBS })
      .biddingWonBy('forehand', 18)
      .playHand()
      .declare('grand', { ouvert: true })
      .playOut();
    s.expectResult({ won: true, declarerTricks: 10, multiplier: 11, gameValue: 264 });
    s.expectDeltas('opponentsPay', { middlehand: -264, rearhand: -264 });
  });

  it('Überreizt: Herz mit 1 bid at 24 is lost at the next multiple of 10', () => {
    const s = givenDeal({ forehand: ['CJ', 'HA', 'H10', 'HK', 'S7', 'S8', 'C7', 'C8', 'D9', 'DQ'], skat: ['D7', 'D8'] })
      .biddingWonBy('forehand', 24)
      .takeSkat()
      .declare('H', { discard: ['D7', 'D8'] })
      .playOut();
    expect(s.result).toMatchInlineSnapshot(`
      {
        "announcements": {
          "hand": false,
          "ouvert": false,
          "schneider": false,
          "schwarz": false,
        },
        "baseValue": 10,
        "bid": 24,
        "bock": 1,
        "declarer": 0,
        "declarerPoints": 46,
        "declarerTricks": 4,
        "defenderPoints": 74,
        "finalValue": 30,
        "game": {
          "kind": "suit",
          "trump": "H",
        },
        "gameValue": 30,
        "kind": "game",
        "kontra": null,
        "matadors": 1,
        "multiplier": 2,
        "overbid": true,
        "re": false,
        "schneider": false,
        "schwarz": false,
        "sixtySixty": false,
        "tricksPlayed": 10,
        "won": false,
      }
    `);
  });

  it('announced Schneider missed', () => {
    const s = givenDeal({ forehand: ['C7', 'C8', 'C9', 'S7', 'S8', 'S9', 'H7', 'H8', 'H9', 'D7'], skat: ['D8', 'D9'] })
      .biddingWonBy('forehand', 18)
      .playHand()
      .declare('grand', { schneider: true })
      .playOut();
    expect(s.result).toMatchInlineSnapshot(`
      {
        "announcements": {
          "hand": true,
          "ouvert": false,
          "schneider": true,
          "schwarz": false,
        },
        "baseValue": 24,
        "bid": 18,
        "bock": 1,
        "declarer": 0,
        "declarerPoints": 0,
        "declarerTricks": 0,
        "defenderPoints": 120,
        "finalValue": 216,
        "game": {
          "kind": "grand",
        },
        "gameValue": 216,
        "kind": "game",
        "kontra": null,
        "matadors": -4,
        "multiplier": 9,
        "overbid": false,
        "re": false,
        "schneider": true,
        "schwarz": true,
        "sixtySixty": false,
        "tricksPlayed": 10,
        "won": false,
      }
    `);
  });

  it('announced Schwarz missed: Grand Hand mit 4 gives up the first trick', () => {
    const s = givenDeal({ forehand: [...FOUR_JACKS_AND_CLUBS.slice(0, 9), 'H7'] })
      .biddingWonBy('forehand', 18)
      .playHand()
      .declare('grand', { schwarz: true })
      .play('H7')
      .playOut();
    expect(s.result).toMatchInlineSnapshot(`
      {
        "announcements": {
          "hand": true,
          "ouvert": false,
          "schneider": true,
          "schwarz": true,
        },
        "baseValue": 24,
        "bid": 18,
        "bock": 1,
        "declarer": 0,
        "declarerPoints": 0,
        "declarerTricks": 0,
        "defenderPoints": 4,
        "finalValue": 240,
        "game": {
          "kind": "grand",
        },
        "gameValue": 240,
        "kind": "game",
        "kontra": null,
        "matadors": 4,
        "multiplier": 10,
        "overbid": false,
        "re": false,
        "schneider": false,
        "schwarz": false,
        "sixtySixty": false,
        "tricksPlayed": 1,
        "won": false,
      }
    `);
    s.expectDeltas('lossesOnly', { forehand: -480 });
  });

  it('Kontra, Re and Bock before the first card multiply the final value', () => {
    const s = givenDeal({ forehand: FOUR_JACKS_AND_CLUBS }, { bock: 2 })
      .biddingWonBy('forehand', 18)
      .playHand()
      .declare('grand')
      .kontra('rearhand')
      .re()
      .playOut();
    s.expectResult({ won: true, gameValue: 192, kontra: 2, re: true, bock: 2, finalValue: 192 * 8 });
    s.expectDeltas('opponentsPay', { middlehand: -1536, rearhand: -1536 });
  });

  it('Kontra after the first card and Re after the declarer led (pre-cleanup timing variants)', () => {
    const s = givenDeal(
      { forehand: ['C7', 'C8', 'C9', 'S7', 'S8', 'S9', 'H7', 'H8', 'H9', 'D7'], skat: ['D8', 'D9'] },
      { kontraUntil: 'ownFirstCard', reUntil: 'ownSecondCard' },
    )
      .biddingWonBy('forehand', 18)
      .playHand()
      .declare('grand')
      .play('C7')
      .kontra('middlehand')
      .re()
      .playOut();
    s.expectResult({ won: false, kontra: 1, re: true });
    expect(s.game.finalValue).toBe(s.game.gameValue * 4);
  });

  it('R1: Kontra and Re are only possible before the first card', () => {
    givenDeal({ forehand: ['C7', 'C8', 'C9', 'S7', 'S8', 'S9', 'H7', 'H8', 'H9', 'D7'], skat: ['D8', 'D9'] })
      .biddingWonBy('forehand', 18)
      .playHand()
      .declare('grand')
      .play('C7')
      .expectRejected('middlehand', { type: 'kontra' }, 'kontra_not_allowed');
  });

  it('R3: no Kontra in Null', () => {
    givenDeal({ middlehand: ALL_LOW, skat: ['H10', 'D10'] })
      .biddingWonBy('middlehand', 23)
      .takeSkat()
      .declare('null', { discard: ['H10', 'D10'] })
      .expectRejected('forehand', { type: 'kontra' }, 'kontra_not_allowed');
  });

  it('all pass without Ramsch: eingepasst, nobody scores', () => {
    const s = givenDeal({}).allPass();
    expect(s.result).toEqual({ kind: 'passed' });
    s.expectDeltas('lossesOnly', {});
  });

  it('Ramsch: most points lose, Jungfrau doubles', () => {
    const s = givenDeal({}, { ramsch: true }).allPass().playOut();
    expect(s.result).toMatchInlineSnapshot(`
      {
        "bock": 1,
        "durchmarsch": null,
        "jungfrau": 0,
        "kind": "ramsch",
        "losers": [
          0,
        ],
        "loss": 52,
        "points": [
          52,
          23,
          45,
        ],
        "skatTo": 2,
        "tricks": [
          5,
          2,
          3,
        ],
      }
    `);
  });

  it('Ramsch Durchmarsch costs the others 120 each', () => {
    const s = givenDeal({ forehand: FOUR_JACKS_AND_CLUBS }, { ramsch: true }).allPass().playOut();
    s.expectResult({ durchmarsch: 0, loss: 120 });
    s.expectDeltas('lossesOnly', { middlehand: -120, rearhand: -120 });
  });
});
