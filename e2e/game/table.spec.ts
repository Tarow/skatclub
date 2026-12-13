import { expect, test } from '../support/fixtures.ts';
import { forehandWins, type TablePage } from '../support/pages.ts';

test('all pass with Ramsch on: Ramsch is played; a Durchmarsch costs the others 120', async ({ table }) => {
  const t = await table('ramsch', { ramsch: true });
  await t.c.pass();
  await t.a.pass();
  await t.b.page.getByRole('button', { name: 'Einpassen' }).click();
  await t.playOut();
  for (const p of t.all) {
    await expect(p.headline).toHaveText(`${t.b.name} gewinnt`);
    await expect(p.summary).toContainText('Durchmarsch');
    await expect(p.standing(t.a.name)).toContainText('120');
    await expect(p.standing(t.c.name)).toContainText('120');
  }
});

test('an illegal card is blocked in the UI and rejected by the server when the UI is bypassed', async ({ table }) => {
  const t = await table('illegal');
  await forehandWins(t);
  await t.b.playHand();
  await t.b.declare('Grand');
  await t.b.play('H7');

  // Middlehand holds hearts, so the Kreuz 7 must not be played
  await expect(t.c.yourTurn).toBeVisible();
  await expect(t.c.card('C7')).toHaveAttribute('aria-disabled', 'true');
  await t.c.card('C7').click({ force: true });
  await expect(t.c.card('C7')).toHaveAttribute('aria-selected', 'false');
  await expect(t.c.page.getByRole('button', { name: 'Karte spielen' }).filter({ visible: true })).toBeDisabled();

  const code = await t.c.page.evaluate(
    (tableId) =>
      new Promise<string>((resolve) => {
        const ws = new WebSocket(`${location.origin.replace(/^http/, 'ws')}/ws`);
        ws.onopen = () => {
          ws.send(JSON.stringify({ type: 'join', tableId }));
          ws.send(JSON.stringify({ type: 'action', action: { type: 'play', card: 'C7' } }));
        };
        ws.onmessage = (e) => {
          const m = JSON.parse(String(e.data)) as { type: string; code?: string };
          if (m.type === 'error') resolve(m.code!);
        };
      }),
    t.id,
  );
  expect(code).toBe('illegal_card');
  await expect(t.c.card('C7')).toBeVisible();
  await t.c.play('H9');
});

test('Score sheet over three games: running totals and the deal moving round the table', async ({ table }) => {
  const t = await table('scoresheet');
  const { a, b, c } = t;
  // hand 1 is dealt by a, hand 2 by b, hand 3 by c: forehand, middlehand, rearhand move one seat each time
  const hands: { fh: TablePage; mh: TablePage; rh: TablePage; hand: boolean }[] = [
    { fh: b, mh: c, rh: a, hand: true },
    { fh: c, mh: a, rh: b, hand: false },
    { fh: a, mh: b, rh: c, hand: true },
  ];
  for (const [i, { fh, mh, rh, hand }] of hands.entries()) {
    if (i > 0) await a.nextGame();
    // Middlehand speaks first
    await expect(mh.yourTurn).toBeVisible();
    for (const p of [fh, rh]) await expect(p.page.getByRole('button', { name: '18 sagen' })).toHaveCount(0);
    await forehandWins({ a: rh, b: fh, c: mh });
    if (hand) await fh.playHand();
    else {
      await fh.takeSkat();
      await fh.discard('D9', 'DQ');
    }
    await fh.declare('Null');
    await fh.play('CA');
    await t.playOut();
  }
  for (const p of t.all) {
    await expect(p.standing(a.name)).toContainText('70');
    await expect(p.standing(b.name)).toContainText('70');
    await expect(p.standing(c.name)).toContainText('46');
  }
});
