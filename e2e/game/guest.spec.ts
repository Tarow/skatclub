import { expect, test } from '../support/fixtures.ts';

test('guests join through the shared invite link, play, and need the code to get in', async ({ browser, players }) => {
  const host = await browser.newContext({
    storageState: players[0]!.storageState,
    permissions: ['clipboard-read', 'clipboard-write'],
  });
  const a = await host.newPage();
  const res = await a.request.post('/api/tables', { data: { name: 'Gästetisch' } });
  expect(res.ok(), await res.text()).toBe(true);
  const { id } = (await res.json()) as { id: number };
  await a.goto(`/#/table/${id}`);
  await a.getByRole('button', { name: 'Link teilen' }).click();
  await expect(a.getByRole('button', { name: 'Link kopiert' })).toBeVisible();
  const link = await a.evaluate(() => navigator.clipboard.readText());
  expect(link).toMatch(new RegExp(`#/table/${id}\\?invite=[A-Z0-9]+$`));

  // without the code a guest only sees the error
  const stranger = await (await browser.newContext()).newPage();
  await stranger.goto('/');
  await stranger.getByRole('button', { name: 'Als Gast spielen' }).click();
  await stranger.getByLabel('Name am Tisch').fill('Fremder');
  await stranger.getByRole('button', { name: 'Weiter' }).click();
  await expect(stranger.getByRole('heading', { name: 'Willkommen am Skattisch' })).toBeVisible();
  await stranger.goto(`/#/table/${id}`);
  await expect(stranger.getByText('nur mit dem Einladungscode')).toBeVisible();
  await expect(stranger.getByRole('heading', { name: 'Willkommen am Skattisch' })).toBeVisible();

  const guests = [];
  for (const [i, name] of ['Max', 'Lena'].entries()) {
    const page = await (await browser.newContext()).newPage();
    await page.goto(link);
    await expect(page.getByText('Du bist eingeladen')).toBeVisible();
    await page.getByLabel('Name am Tisch').fill(name);
    await page.getByRole('button', { name: 'Als Gast beitreten' }).click();
    await expect(a.getByText(`${i + 2} von 4`, { exact: true })).toBeVisible();
    // other players see a guest like any member
    await expect(a.getByText(name, { exact: true }).filter({ visible: true }).first()).toBeVisible();
    await expect(a.getByText('(Gast)')).toHaveCount(0);
    guests.push(page);
  }

  await a.getByRole('button', { name: 'Spiel starten' }).click();
  for (const page of [a, ...guests]) await expect(page.getByRole('listbox', { name: 'Deine Karten' })).toBeVisible();

  // a guest's lobby holds just their table, without opening new ones; account screens lead back to it
  const max = guests[0]!;
  await max.goto('/#/stats');
  await expect(max).toHaveURL(/#\/$/);
  await expect(max.getByText('Gästetisch')).toBeVisible();
  await expect(max.getByRole('button', { name: 'Tisch eröffnen' })).toHaveCount(0);

  // signing out as a guest asks first
  await max.getByRole('button', { name: 'Dein Menü' }).filter({ visible: true }).click();
  await max.getByRole('menuitem', { name: 'Abmelden' }).click();
  const dialog = max.getByRole('dialog', { name: 'Als Gast abmelden?' });
  await expect(dialog.getByText('am Tisch Gästetisch')).toBeVisible();
  await dialog.getByRole('button', { name: 'Abmelden' }).click();
  await expect(max.getByRole('heading', { name: 'Anmelden' })).toBeVisible();
});
