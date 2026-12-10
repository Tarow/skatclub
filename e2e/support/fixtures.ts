import { type BrowserContextOptions, test as base, expect } from '@playwright/test';
import type { TableSettings } from '../../packages/engine/src/index.ts';
import { TablePage } from './pages.ts';

type StorageState = Exclude<BrowserContextOptions['storageState'], string | undefined>;

interface Player {
  name: string;
  storageState: StorageState;
}

/** A started table with three players, in join order: the host deals hand 1, so `b` is its forehand. */
export interface Table {
  id: number;
  /** host, rearhand in hand 1 */
  a: TablePage;
  /** forehand in hand 1 */
  b: TablePage;
  /** middlehand in hand 1 */
  c: TablePage;
  all: TablePage[];
  /** plays first legal cards for whoever is to act until every player sees the result */
  playOut(): Promise<void>;
}

const SETTINGS: TableSettings = {
  ramsch: false,
  kontra: true,
  bock: false,
  bockTriggers: { sixtySixty: false, kontraLost: false, value100: false },
  scoringMode: 'lossesOnly',
  seats: 3,
};

export const test = base.extend<
  { table: (scenario: string, settings?: Partial<TableSettings>) => Promise<Table> },
  { players: Player[] }
>({
  // sign-ups are rate-limited per address, so each worker registers its three players once
  players: [
    async ({ playwright }, use, info) => {
      const baseURL = info.project.use.baseURL!;
      const tag = `${info.workerIndex}${Date.now().toString(36).slice(-4)}`;
      const players: Player[] = [];
      for (const n of ['anna', 'ben', 'cora']) {
        const name = `${n}${tag}`;
        const ctx = await playwright.request.newContext({ baseURL, extraHTTPHeaders: { origin: baseURL } });
        const res = await ctx.post('/api/auth/sign-up/email', {
          data: { username: name, email: `${name}@e2e.test`, password: 'e2e-secret-1' },
        });
        expect(res.ok(), await res.text()).toBe(true);
        players.push({ name, storageState: await ctx.storageState() });
        await ctx.dispose();
      }
      await use(players);
    },
    { scope: 'worker' },
  ],

  table: async ({ browser, players }, use) => {
    const contexts: Awaited<ReturnType<typeof browser.newContext>>[] = [];
    await use(async (scenario, settings = {}) => {
      const pages: TablePage[] = [];
      for (const p of players) {
        const ctx = await browser.newContext({ storageState: p.storageState });
        contexts.push(ctx);
        pages.push(new TablePage(await ctx.newPage(), p.name));
      }
      const [a, b, c] = pages as [TablePage, TablePage, TablePage];
      const res = await a.page.request.post('/api/tables', {
        data: { name: `e2e:${scenario}`, settings: { ...SETTINGS, ...settings } },
      });
      expect(res.ok(), await res.text()).toBe(true);
      const { id } = (await res.json()) as { id: number };
      // joining in a fixed order fixes the seats
      for (const [i, p] of pages.entries()) {
        await p.page.goto(`/#/table/${id}`);
        await expect(a.page.getByText(`${i + 1} von 3`, { exact: true })).toBeVisible();
      }
      const start = a.page.getByRole('button', { name: 'Spiel starten' });
      await expect(start).toBeEnabled();
      await start.click();
      for (const p of pages) await expect(p.hand).toBeVisible();

      const playOut = async () => {
        for (let guard = 0; guard < 40; guard++) {
          // an object, so the assignments inside the retried callback are not narrowed away
          const turn: { next: TablePage | null } = { next: null };
          await expect(async () => {
            if (await a.headline.isVisible()) return;
            for (const p of pages) if (await p.yourTurn.isVisible()) turn.next = p;
            expect(turn.next, 'someone is to act').not.toBeNull();
          }).toPass();
          if (!turn.next) break;
          await turn.next.playAnyLegal();
        }
        for (const p of pages) await expect(p.headline).toBeVisible();
      };
      return { id, a, b, c, all: pages, playOut };
    });
    for (const ctx of contexts) await ctx.close();
  },
});

export { expect };
