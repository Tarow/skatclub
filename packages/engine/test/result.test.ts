import { describe, expect, it } from 'vitest';
import type { Card, Suit } from '../src/cards.ts';
import type { HandConfig } from '../src/hand.ts';
import type { GameKey } from '../src/rules.ts';
import { type DeclareOptions, findGame, givenDeal } from './support/scenario.ts';

const JACKS: Card[] = ['CJ', 'SJ', 'HJ', 'DJ'];
const GRAND_ALL_TRICKS: Card[] = [...JACKS, 'CA', 'C10', 'CK', 'CQ', 'C9', 'C8'];

/** Every trick for the declarer: all four jacks and the trump suit down to the 8; the 7 is with an opponent. */
function allTricks(game: GameKey, config: Partial<HandConfig> = {}) {
  const hand: Card[] =
    game === 'grand'
      ? GRAND_ALL_TRICKS
      : [...JACKS, ...(['A', '10', 'K', 'Q', '9', '8'] as const).map((r) => `${game}${r}` as Card)];
  const trump: Suit = game === 'grand' ? 'C' : (game as Suit);
  const skat = (['C7', 'S7', 'H7', 'D7'] as Card[]).filter((c) => c[0] !== trump).slice(0, 2);
  return givenDeal({ forehand: hand, skat }, config).biddingWonBy('forehand', 18);
}

describe('game value', () => {
  it.each<[GameKey, number, number]>([
    ['D', 9, 14],
    ['H', 10, 14],
    ['S', 11, 14],
    ['C', 12, 14],
    ['grand', 24, 8],
  ])('%s Hand: base %i × (matadors + Spiel + Hand + Schneider + Schwarz = %i)', (game, base, multiplier) => {
    const s = allTricks(game).playHand().declare(game).playOut();
    s.expectResult({
      won: true,
      baseValue: base,
      multiplier,
      gameValue: base * multiplier,
      schneider: true,
      schwarz: true,
    });
  });

  it.each<[string, DeclareOptions, number]>([
    ['Grand Hand', {}, 8],
    ['Schneider announced', { schneider: true }, 9],
    ['Schwarz announced', { schwarz: true }, 10],
    ['Ouvert', { ouvert: true }, 11],
  ])('%s: mit 4 × multiplier %i', (_, opts, multiplier) => {
    allTricks('grand')
      .playHand()
      .declare('grand', opts)
      .playOut()
      .expectResult({ won: true, multiplier, gameValue: 24 * multiplier });
  });

  it('without Hand the Skat is picked up and the Hand level is missing', () => {
    allTricks('grand')
      .takeSkat()
      .declare('grand', { discard: ['S7', 'H7'] })
      .playOut()
      .expectResult({
        won: true,
        multiplier: 7,
        gameValue: 168,
        announcements: { hand: false, schneider: false, schwarz: false, ouvert: false },
      });
  });

  it('matadors count the Skat too, even in a Hand game', () => {
    const s = givenDeal({
      forehand: ['SJ', 'HJ', 'CA', 'C10', 'SA', 'S10', 'HA', 'H10', 'DA', 'D10'],
      skat: ['CJ', 'D7'],
    })
      .biddingWonBy('forehand', 18)
      .playHand()
      .declare('grand')
      .playOut();
    expect(s.game.matadors).toBe(3);
  });

  it.each<[GameKey, DeclareOptions, number, boolean]>([
    ['null', {}, 23, false],
    ['null', { ouvert: true }, 46, false],
    ['null', {}, 35, true],
    ['null', { ouvert: true }, 59, true],
  ])('Null %o (Hand %s) is worth %i', (game, opts, value, hand) => {
    const s = givenDeal({
      middlehand: ['C7', 'C8', 'C9', 'S7', 'S8', 'S9', 'H7', 'H8', 'D7', 'D8'],
      skat: ['H10', 'D10'],
    }).biddingWonBy('middlehand', value);
    if (hand) s.playHand().declare(game, opts);
    else s.takeSkat().declare(game, { ...opts, discard: ['H10', 'D10'] });
    s.playOut().expectResult({ won: true, gameValue: value, multiplier: 1, matadors: 0 });
  });
});

describe('win and loss by points', () => {
  it.each<[string, (r: { declarerPoints: number }) => boolean, boolean, boolean]>([
    ['61 points wins', (r) => r.declarerPoints === 61, true, false],
    ['60 points loses', (r) => r.declarerPoints === 60, false, false],
    ['89 points wins without Schneider', (r) => r.declarerPoints === 89, true, false],
    ['90 points wins Schneider', (r) => r.declarerPoints === 90, true, true],
    ['31 points loses without Schneider', (r) => r.declarerPoints === 31, false, false],
    ['30 points loses Schneider', (r) => r.declarerPoints === 30, false, true],
  ])('%s', (_, want, won, schneider) => {
    const r = findGame('grand', want);
    expect({ won: r.won, schneider: r.schneider }).toEqual({ won, schneider });
    expect(r.multiplier).toBe(Math.abs(r.matadors) + 2 + +schneider + +r.schwarz);
  });

  it('60:60 is flagged for the Bock trigger', () => {
    expect(findGame('grand', (r) => r.declarerPoints === 60).sixtySixty).toBe(true);
  });

  it('a declarer without a trick is Schwarz and loses that level too', () => {
    const r = findGame('grand', (r) => r.declarerTricks === 0);
    expect(r).toMatchObject({ won: false, schneider: true, schwarz: true });
    expect(r.multiplier).toBe(Math.abs(r.matadors) + 4);
  });

  it('points of declarer (incl. Skat) and defenders add up to 120', () => {
    const r = findGame('S', () => true);
    expect(r.declarerPoints + r.defenderPoints).toBe(120);
  });
});

describe('announcements', () => {
  it('announced Schneider missed loses, but counts its levels', () => {
    const r = findGame('C', (r) => r.declarerPoints > 30 && r.declarerPoints < 90, { schneider: true });
    expect(r).toMatchObject({ won: false, schneider: false });
    expect(r.multiplier).toBe(Math.abs(r.matadors) + 4);
  });

  it('announced Schneider reached wins', () => {
    const r = findGame('grand', (r) => r.declarerPoints >= 90 && r.declarerTricks < 10, { schneider: true });
    expect(r).toMatchObject({ won: true, schneider: true });
  });

  it('announced Schwarz missed loses with Schneider and Schwarz levels counted', () => {
    const r = findGame('grand', (r) => r.matadors === 2, { schwarz: true });
    expect(r).toMatchObject({ won: false, multiplier: 8, gameValue: 192 });
  });

  it('Null loses with the first trick the declarer takes and ends there', () => {
    const r = findGame('null', (r) => !r.won);
    expect(r.declarerTricks).toBe(1);
    expect(r.tricksPlayed).toBeLessThanOrEqual(10);
  });
});

describe('Überreizt (overbid)', () => {
  const MIT_1: Card[] = ['CJ', 'C7', 'S7', 'S8', 'H7', 'H8', 'D7', 'D8', 'S9', 'H9'];

  it.each<[GameKey, number, number]>([
    ['D', 30, 36],
    ['H', 33, 40],
    ['S', 35, 44],
    ['C', 40, 48],
    ['grand', 80, 96],
  ])('%s mit 1 bid at %i is lost at %i, the next multiple of the base value', (game, bid, lost) => {
    const s = givenDeal({ forehand: MIT_1, skat: ['C8', 'C9'] })
      .biddingWonBy('forehand', bid)
      .takeSkat()
      .declare(game, { discard: ['C8', 'C9'] })
      .playOut();
    s.expectResult({ matadors: 1, overbid: true, won: false, gameValue: lost });
    s.expectDeltas('lossesOnly', { forehand: -2 * lost });
  });

  it('Jacks in the Skat can turn "ohne" into "mit" and make a bid unreachable', () => {
    // bid as Grand Hand ohne 4 (6 × 24 = 144); with Kreuz and Pik jack in the Skat it is only mit 2
    const s = givenDeal({
      forehand: ['CA', 'C10', 'SA', 'S10', 'HA', 'H10', 'DA', 'D10', 'CK', 'SK'],
      skat: ['CJ', 'SJ'],
    })
      .biddingWonBy('forehand', 144)
      .playHand()
      .declare('grand')
      .playOut();
    s.expectResult({ matadors: 2, overbid: true, won: false, gameValue: 144 });
  });

  it('a bid exactly reached is not overbid', () => {
    givenDeal({ forehand: MIT_1, skat: ['C8', 'C9'] })
      .biddingWonBy('forehand', 20)
      .takeSkat()
      .declare('H', { discard: ['C8', 'C9'] })
      .playOut()
      .expectResult({ overbid: false });
  });
});

describe('Kontra, Re and Bock', () => {
  it.each<[string, boolean, boolean, number, number]>([
    ['nothing', false, false, 1, 1],
    ['Kontra', true, false, 1, 2],
    ['Kontra and Re', true, true, 1, 4],
    ['Bock', false, false, 2, 2],
    ['Kontra, Re and Bock', true, true, 2, 8],
  ])('%s: final value = game value × %#', (_, kontra, re, bock, factor) => {
    const s = allTricks('grand', { bock }).playHand().declare('grand');
    if (kontra) s.kontra('middlehand');
    if (re) s.re();
    s.playOut().expectResult({ gameValue: 192, finalValue: 192 * factor, kontra: kontra ? 1 : null, re, bock });
  });
});
