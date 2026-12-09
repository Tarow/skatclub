import type { Card } from '../../packages/engine/src/index.ts';
import { dealFor } from '../support/deals.ts';
import { expect, test } from '../support/fixtures.ts';
import { forehandWins } from '../support/pages.ts';

const sorted = (cards: Card[]) => [...cards].sort();
const none = (seen: Card[], hidden: Card[]) => seen.filter((c) => hidden.includes(c));

test('Null: the first trick the declarer takes ends the hand, and everyone sees the loss', async ({ table }) => {
  const t = await table('nulllost');
  await forehandWins(t);
  await t.b.playHand();
  await t.b.declare('Null');
  await t.b.play('CA');
  await t.playOut();
  for (const p of t.all) {
    await expect(p.headline).toHaveText(`${t.b.name} verliert`);
    await expect(p.summary).toContainText('Null Hand');
    await expect(p.standing(t.b.name)).toContainText('70');
  }
});

test.describe('Null Ouvert', () => {
  const [, middlehand, rearhand] = dealFor('nullouvert').hands;
  const declarerHand = dealFor('nullouvert').hands[0];

  test('opponents see the open hand live; nobody sees other hidden cards, on screen or on the wire', async ({
    table,
  }) => {
    const t = await table('nullouvert');
    const { a, b, c } = t;
    await forehandWins(t);
    await b.takeSkat();
    await b.discard('H10', 'D10');
    await b.declare('Null', { ouvert: true });

    // every opponent sees the declarer's whole hand, laid open
    for (const p of [a, c]) {
      await expect(p.openCards()).toHaveCount(10);
      expect(sorted(await p.openCardList())).toEqual(sorted(declarerHand));
    }
    // opponents never see each other's cards, the declarer sees neither of theirs
    expect(none(await a.visibleCards(), middlehand)).toEqual([]);
    expect(none(await c.visibleCards(), rearhand)).toEqual([]);
    expect(none(await b.visibleCards(), [...middlehand, ...rearhand])).toEqual([]);

    // the open hand follows the declarer's plays
    await b.play('C7');
    for (const p of [a, c]) {
      await expect(p.openCards()).toHaveCount(9);
      expect(await p.openCardList()).not.toContain('C7');
    }

    // a reload brings back the same view, Ouvert included
    await a.page.reload();
    await expect(a.openCards()).toHaveCount(9);
    expect(sorted(await a.handCards())).toEqual(sorted(rearhand));
    expect(none(await a.visibleCards(), middlehand)).toEqual([]);

    await t.playOut();
    for (const p of t.all) {
      await expect(p.headline).toHaveText(`${b.name} gewinnt`);
      await expect(p.summary).toContainText('Null Ouvert');
      // the frames were really captured, and they carried the open hand
      expect(p.frames.some((f) => f.includes('"ouvert":["'))).toBe(true);
      expect(p.leakedCards()).toEqual([]);
    }
  });

  test('lost when the declarer takes a trick, seen by everyone', async ({ table }) => {
    const t = await table('nullouvertlost');
    await forehandWins(t);
    await t.b.takeSkat();
    await t.b.discard('H10', 'D10');
    await t.b.declare('Null', { ouvert: true });
    for (const p of [t.a, t.c]) await expect(p.openCards()).toHaveCount(10);
    await t.b.play('DA');
    await t.playOut();
    for (const p of t.all) {
      await expect(p.headline).toHaveText(`${t.b.name} verliert`);
      await expect(p.standing(t.b.name)).toContainText('92');
      expect(p.leakedCards()).toEqual([]);
    }
  });

  test('Hand: the Skat is never picked up and stays hidden from everyone', async ({ table }) => {
    const t = await table('nullouvert');
    const skat: Card[] = ['H10', 'D10'];
    await forehandWins(t);
    await t.b.playHand();
    await t.b.declare('Null', { ouvert: true });
    for (const p of [t.a, t.c]) await expect(p.openCards()).toHaveCount(10);
    for (const p of t.all) expect(none(await p.visibleCards(), skat)).toEqual([]);
    await t.playOut();
    for (const p of t.all) {
      await expect(p.headline).toHaveText(`${t.b.name} gewinnt`);
      await expect(p.summary).toContainText('Null Hand Ouvert');
      await expect(p.summary).toContainText('59');
      expect(p.leakedCards()).toEqual([]);
    }
  });
});
