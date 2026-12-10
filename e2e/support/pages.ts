import { type Locator, type Page, expect } from '@playwright/test';
import { type Card, isCard } from '../../packages/engine/src/index.ts';

const CARD = /"([CSHD](?:10|[789QKAJ]))"/g;

const cardsOf = (values: (string | undefined)[]): Card[] => values.filter(isCard);

/** One player's browser at the table, with every WebSocket frame the server sent to it. */
export class TablePage {
  readonly frames: string[] = [];

  constructor(
    readonly page: Page,
    readonly name: string,
  ) {
    page.on('websocket', (ws) => ws.on('framereceived', ({ payload }) => this.frames.push(String(payload))));
  }

  // --- bidding panel

  private button(name: string | RegExp) {
    return this.page.getByRole('button', { name, exact: typeof name === 'string' }).filter({ visible: true });
  }
  async bid(value: number) {
    const main = this.button(`${value} sagen`);
    if (await main.count()) await main.click();
    else
      await this.page
        .getByRole('group', { name: 'höher' })
        .getByRole('button', { name: String(value) })
        .click();
  }
  hold = () => this.button(/^Ja, \d+$/).click();
  pass = () => this.button('Passe').click();
  // the skat on the felt and the panel button both take it
  takeSkat = () => this.button('Skat aufnehmen').first().click();
  playHand = () => this.button('Hand spielen').click();

  // --- hand

  get hand(): Locator {
    return this.page.getByRole('listbox', { name: 'Deine Karten' });
  }
  card(c: Card) {
    return this.hand.locator(`[data-card="${c}"]`);
  }
  async handCards(): Promise<Card[]> {
    return cardsOf(await this.hand.locator('[data-card]').evaluateAll((els) => els.map((e) => e.dataset.card)));
  }
  async discard(a: Card, b: Card) {
    await this.card(a).click();
    await this.card(b).click();
    await this.button('Drücken & weiter').click();
  }

  async declare(game: string, opts: { schneider?: boolean; schwarz?: boolean; ouvert?: boolean } = {}) {
    await this.page
      .getByRole('radiogroup', { name: 'Spielart' })
      .getByRole('radio', { name: new RegExp(`^${game}`) })
      .click();
    for (const ann of ['schneider', 'schwarz', 'ouvert'] as const)
      if (opts[ann])
        await this.page.getByRole('checkbox', { name: ann[0]!.toUpperCase() + ann.slice(1) }).check({ force: true });
    await this.button(new RegExp(`^${game} ansagen`)).click();
  }

  // --- playing

  get yourTurn(): Locator {
    return this.page.getByText('Du bist dran', { exact: true }).first();
  }
  async play(c: Card) {
    const before = await this.hand.locator('[data-card]').count();
    await this.card(c).click();
    await expect(this.card(c)).toHaveAttribute('aria-selected', 'true');
    await this.button(/ spielen$/).click();
    // the card that ends the hand replaces the table with the Abrechnung
    await expect(async () => {
      const left = await this.hand.locator('[data-card]').count();
      expect(left === before - 1 || (await this.headline.isVisible())).toBe(true);
    }).toPass();
  }
  async playAnyLegal() {
    const legal = this.hand.locator('[role=option][data-card]:not([aria-disabled="true"])').first();
    const card = await legal.getAttribute('data-card');
    if (!isCard(card)) throw new Error(`no playable card in the hand, got ${card}`);
    await this.play(card);
  }
  openCards(): Locator {
    return this.page.locator('[aria-label^="Offene Karten von"] [data-card]');
  }
  async openCardList(): Promise<Card[]> {
    return cardsOf(await this.openCards().evaluateAll((els) => els.map((e) => e.dataset.card)));
  }
  /** every card face rendered anywhere on the page */
  async visibleCards(): Promise<Card[]> {
    return cardsOf(await this.page.locator('[data-card]').evaluateAll((els) => els.map((e) => e.dataset.card)));
  }

  // --- result

  get headline(): Locator {
    return this.page.getByRole('heading', { name: /(gewinnt|verliert|verlieren|Eingepasst)$/ });
  }
  get summary(): Locator {
    return this.page.locator('.summary-card');
  }
  standing(name: string): Locator {
    return this.page.getByRole('list', { name: 'Liste' }).getByRole('listitem').filter({ hasText: name });
  }
  nextGame = () => this.button('Nächstes Spiel').click();

  /** Cards a running hand's frames mention beyond what this player may see; [] means nothing leaked. */
  leakedCards(): string[] {
    const leaks = new Set<string>();
    for (const raw of this.frames) {
      const msg = JSON.parse(raw) as { type: string; table?: { hand: HandFrame | null } };
      const h = msg.table?.hand;
      if (msg.type !== 'table' || !h || h.phase === 'done') continue;
      const allowed = new Set<string>([
        ...h.hand,
        ...(h.ouvert ?? []),
        ...(h.skat ?? []),
        ...h.trick.map((t) => t.card),
        ...(h.lastTrick?.cards.map((t) => t.card) ?? []),
      ]);
      for (const [, c] of JSON.stringify(h).matchAll(CARD)) if (!allowed.has(c!)) leaks.add(c!);
    }
    return [...leaks];
  }
}

interface HandFrame {
  phase: string;
  hand: string[];
  ouvert: string[] | null;
  skat: string[] | null;
  trick: { card: string }[];
  lastTrick: { cards: { card: string }[] } | null;
}

/** Forehand (`b` in hand 1) wins the bidding at `value`: Middlehand bids up, Forehand holds, both others pass. */
export async function forehandWins(t: { a: TablePage; b: TablePage; c: TablePage }, value = 18) {
  const steps = [18, 20, 22, 23, 24, 27, 30, 33, 35, 36, 40, 44, 45, 46, 48, 50, 54, 55, 59, 60];
  // bid in jumps of at most four ladder steps, the most the panel offers at once
  const path: number[] = [];
  let i = steps.indexOf(value);
  while (i >= 0) {
    path.unshift(steps[i]!);
    i -= 5;
  }
  for (const v of path) {
    await t.c.bid(v);
    await t.b.hold();
  }
  await t.c.pass();
  await t.a.pass();
}
