import { type Browser, type Page, expect, test } from '@playwright/test';

async function register(browser: Browser, name: string): Promise<Page> {
  const page = await (await browser.newContext()).newPage();
  await page.goto('/');
  await page.getByRole('button', { name: 'Registrieren' }).click();
  await page.getByLabel('Benutzername').fill(name);
  await page.getByLabel('E-Mail').fill(`${name}@e2e.test`);
  await page.getByLabel('Passwort', { exact: true }).fill('e2e-secret-1');
  await page.getByLabel('Passwort wiederholen').fill('e2e-secret-1');
  await page.getByRole('button', { name: 'Konto anlegen' }).click();
  await expect(page.getByRole('button', { name: 'Tisch eröffnen' })).toBeVisible();
  return page;
}

test('three players register, meet at a table and pass a hand in', async ({ browser }) => {
  const [anna, ben, cora] = (await Promise.all(['anna', 'ben', 'cora'].map((n) => register(browser, n)))) as [
    Page,
    Page,
    Page,
  ];

  await anna.getByRole('button', { name: 'Tisch eröffnen' }).click();
  await anna.getByLabel('Name des Tisches').fill('E2E-Tisch');
  await anna.getByText('Ramsch', { exact: true }).click();
  await anna.getByRole('button', { name: 'Tisch eröffnen' }).click();
  await expect(anna).toHaveURL(/#\/table\/\d+/);
  const tableUrl = anna.url();

  for (const p of [ben, cora]) await p.goto(tableUrl);
  const start = anna.getByRole('button', { name: 'Spiel starten' });
  await expect(start).toBeEnabled();
  await start.click();

  // everyone passes when it's their turn, so the hand is "eingepasst"
  const pages = [anna, ben, cora];
  await expect(async () => {
    for (const p of pages) {
      const pass = p.getByRole('button', { name: /^(Passe|Einpassen)$/ });
      if (await pass.isVisible()) await pass.click();
    }
    await expect(anna.getByText('Eingepasst').first()).toBeVisible({ timeout: 500 });
  }).toPass({ timeout: 15_000 });
});

test('the env admin signs in and sees the user list', async ({ browser, page }) => {
  await register(browser, 'dora');
  await page.goto('/');
  await page.getByLabel('Benutzername').fill('chef');
  await page.getByLabel('Passwort', { exact: true }).fill('e2e-admin-pass');
  await page.getByRole('button', { name: 'Anmelden' }).click();
  await page.goto('/#/admin');
  await expect(page.getByRole('button', { name: /^dora @dora/ })).toBeVisible();
  await page.getByRole('button', { name: 'Dein Menü' }).click();
  await page.getByRole('menuitem', { name: 'Abmelden' }).click();
  await expect(page.getByRole('button', { name: 'Anmelden' })).toBeVisible();
});
