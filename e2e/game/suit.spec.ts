import type { Card } from '../../packages/engine/src/index.ts';
import { expect, test } from '../support/fixtures.ts';
import { forehandWins } from '../support/pages.ts';

test('Kreuz: bidding, Skat pickup, discard, declaration and ten tricks; everyone sees the score', async ({ table }) => {
  const t = await table('kreuz');
  const { a, b, c, all } = t;
  await forehandWins(t);

  await b.takeSkat();
  await expect(b.card('D7')).toBeVisible();
  await b.discard('D7', 'D8');
  await b.declare('Kreuz');

  const tricks = [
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
  ];
  const order = [b, c, a];
  for (const trick of tricks)
    for (const [i, card] of (trick.split(' ') as Card[]).entries()) await order[i]!.play(card);

  for (const p of all) {
    await expect(p.headline).toHaveText(`${b.name} gewinnt`);
    await expect(p.summary).toContainText('Kreuz mit 2');
    await expect(p.summary).toContainText('12 × 5 = 60');
    // Verlustpunkte: a won game books nothing
    await expect(p.standing(b.name)).toContainText('0');
  }
});

test('Grand Hand: the Skat is not picked up and Hand counts in the value', async ({ table }) => {
  const t = await table('grandhand');
  await forehandWins(t);
  await t.b.playHand();
  await t.b.declare('Grand');
  await expect(t.b.hand.locator('[data-card]')).toHaveCount(10);
  await t.playOut();
  for (const p of t.all) {
    await expect(p.headline).toHaveText(`${t.b.name} gewinnt`);
    await expect(p.summary).toContainText('Grand Hand mit 4');
    await expect(p.summary).toContainText('Hand 6');
    await expect(p.summary).toContainText('24 × 8 = 192');
  }
});

test('Grand Ouvert: the open hand is shown to everyone, Schwarz is implied', async ({ table }) => {
  const t = await table('grandouvert');
  await forehandWins(t);
  await t.b.playHand();
  await t.b.declare('Grand', { ouvert: true });
  for (const p of [t.a, t.c]) await expect(p.openCards()).toHaveCount(10);
  await t.b.play('CJ');
  for (const p of [t.a, t.c]) await expect(p.openCards()).toHaveCount(9);
  await t.playOut();
  for (const p of t.all) {
    await expect(p.headline).toHaveText(`${t.b.name} gewinnt`);
    await expect(p.summary).toContainText('Schwarz angesagt');
    await expect(p.summary).toContainText('24 × 11 = 264');
  }
  for (const p of t.all) expect(p.leakedCards()).toEqual([]);
});

test('Schneider announced and reached', async ({ table }) => {
  const t = await table('schneider');
  await forehandWins(t);
  await t.b.playHand();
  await t.b.declare('Grand', { schneider: true });
  await t.playOut();
  for (const p of t.all) {
    await expect(p.headline).toHaveText(`${t.b.name} gewinnt`);
    await expect(p.summary).toContainText('Schneider angesagt');
    await expect(p.summary).toContainText('24 × 9 = 216');
  }
});

test('Schwarz announced and missed: lost at the first trick the defenders take', async ({ table }) => {
  const t = await table('schwarzmissed');
  await forehandWins(t);
  await t.b.playHand();
  await t.b.declare('Grand', { schwarz: true });
  await t.b.play('H7');
  await t.playOut();
  for (const p of t.all) {
    await expect(p.headline).toHaveText(`${t.b.name} verliert`);
    await expect(p.summary).toContainText('24 × 10 = 240');
    await expect(p.standing(t.b.name)).toContainText('480');
  }
});

test('Überreizt: Karo mit 1 bid at 30 is lost at 36', async ({ table }) => {
  const t = await table('overbid');
  await forehandWins(t, 30);
  await t.b.takeSkat();
  await t.b.discard('C8', 'C9');
  await t.b.declare('Karo');
  await t.playOut();
  for (const p of t.all) {
    await expect(p.headline).toHaveText(`${t.b.name} verliert`);
    await expect(p.summary).toContainText('Überreizt · gereizt 30');
    await expect(p.summary).toContainText('9 × 4 = 36');
    await expect(p.standing(t.b.name)).toContainText('72');
  }
});
