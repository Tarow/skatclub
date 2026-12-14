import { describe, expect, it } from 'vitest';
import { type Card, rng, sumPoints } from '../src/cards.ts';
import { type RamschResult, canKontra } from '../src/hand.ts';
import { seegerFabian } from '../src/table.ts';
import { fromSeed, givenDeal } from './support/scenario.ts';

const MONSTER: Card[] = ['CJ', 'SJ', 'HJ', 'DJ', 'CA', 'C10', 'SA', 'S10', 'HA', 'H10'];

/** First seeded Ramsch (random but reproducible play) whose result matches. */
function findRamsch(want: (r: RamschResult) => boolean, config = {}): RamschResult {
  for (let seed = 1; seed <= 5000; seed++) {
    const r = rng(seed);
    const s = fromSeed(seed, { ramsch: true, ...config })
      .allPass()
      .playOut((legal) => legal[Math.floor(r() * legal.length)]!);
    if (want(s.ramsch)) return s.ramsch;
  }
  throw new Error('no matching seed');
}

describe('Ramsch', () => {
  it('has no declarer and no Kontra', () => {
    const s = fromSeed(11, { ramsch: true }).allPass();
    expect(s.state.declarer).toBeNull();
    expect(canKontra(s.state, 1)).toBe(false);
  });

  it('the Skat goes to the winner of the last trick', () => {
    const s = fromSeed(11, { ramsch: true }).allPass();
    const skatPoints = sumPoints(s.state.skat);
    s.playOut();
    const r = s.ramsch;
    const trickPoints = s.state.tricks.filter((t) => t.winner === r.skatTo).reduce((n, t) => n + t.points, 0);
    expect(r.skatTo).toBe(s.state.tricks[9]!.winner);
    expect(r.points[r.skatTo]).toBe(trickPoints + skatPoints);
    expect(r.points.reduce((a, b) => a + b)).toBe(120);
  });

  it('the player with the most points loses that many', () => {
    const r = findRamsch((r) => r.jungfrau === 0 && r.losers.length === 1);
    expect(r.loss).toBe(Math.max(...r.points));
    expect(r.points[r.losers[0]!]).toBe(r.loss);
  });

  it('a tie for the most points makes every tied player lose', () => {
    const r = findRamsch((r) => r.losers.length > 1);
    for (const p of r.losers) expect(r.points[p]).toBe(Math.max(...r.points));
  });

  it('Seeger-Fabian: only the players with the most points write them as minus points', () => {
    const r = findRamsch((r) => r.jungfrau === 0 && r.durchmarsch === null);
    expect(seegerFabian.score(r, 3)).toEqual({
      seats: r.losers.map((seat) => ({ seat, delta: -Math.max(...r.points) })),
      sittingOut: 0,
    });
  });

  it('Jungfrau: each player without a trick doubles the loss', () => {
    const r = findRamsch((r) => r.jungfrau === 1);
    expect(r.loss).toBe(2 * Math.max(...r.points));
    expect(r.tricks.filter((n) => n === 0)).toHaveLength(1);
  });

  it('without the Jungfrau rule a player without a trick changes nothing', () => {
    const r = findRamsch((r) => r.tricks.includes(0), { jungfrau: false });
    expect(r.jungfrau).toBe(0);
    expect(r.loss).toBe(Math.max(...r.points));
  });

  it('Durchmarsch: all tricks cost each other player 120, ignoring Jungfrau', () => {
    givenDeal({ forehand: MONSTER }, { ramsch: true })
      .allPass()
      .playOut()
      .expectResult({ durchmarsch: 0, losers: [1, 2], jungfrau: 0, loss: 120 })
      .expectDeltas('lossesOnly', { middlehand: -120, rearhand: -120 })
      .expectDeltas('seegerFabian', { forehand: 120 });
  });

  it('without Durchmarsch all tricks just lose all 120 points, doubled per Jungfrau', () => {
    givenDeal({ forehand: MONSTER }, { ramsch: true, durchmarsch: false })
      .allPass()
      .playOut()
      .expectResult({ durchmarsch: null, losers: [0], jungfrau: 2, loss: 480 });
    givenDeal({ forehand: MONSTER }, { ramsch: true, durchmarsch: false, jungfrau: false })
      .allPass()
      .playOut()
      .expectResult({ losers: [0], jungfrau: 0, loss: 120 });
  });

  it('Bock doubles the loss', () => {
    givenDeal({ forehand: MONSTER }, { ramsch: true, bock: 2 })
      .allPass()
      .playOut()
      .expectResult({ bock: 2, loss: 240 })
      .expectDeltas('opponentsPay', { middlehand: -240, rearhand: -240 })
      .expectDeltas('seegerFabian', { forehand: 240 }, 4);
  });
});
