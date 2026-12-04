import {
  BID_VALUES,
  type Card,
  type ClientMessage,
  type GameType,
  type HandView,
  SUITS,
  type Suit,
  type TableView,
  suitOf,
} from '@skat/engine';
import type { Client } from './client.ts';

/** mulberry32: the same seed gives the same games on a fresh database */
export function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const isJack = (c: Card) => c.endsWith('J');

/** Plays like a casual club player: random but plausible bids, games, Kontra and cards. */
export class Bots {
  private limits = new Map<string, number>();

  constructor(private random: () => number) {}

  private pick<T>(xs: readonly T[]): T {
    return xs[Math.floor(this.random() * xs.length)]!;
  }

  /** how high this player goes in this hand; 0 means they pass. Some hands nobody bids, which makes a Ramsch. */
  private limit(t: TableView, userId: number) {
    const hand = `${t.id}:${t.handNo}:${t.dealer}`;
    if (!this.limits.has(hand)) this.limits.set(hand, this.random() < 0.15 ? 1 : 0);
    const key = `${hand}:${userId}`;
    // squared: mostly low bids, which leaves room for Null
    if (!this.limits.has(key))
      this.limits.set(
        key,
        this.limits.get(hand) || this.random() < 0.25 ? 0 : BID_VALUES[Math.floor(this.random() ** 2 * 12)]!,
      );
    return this.limits.get(key)!;
  }

  private game(h: HandView): { game: GameType; discard?: Card[] } {
    const cards = h.hand;
    const hand = h.skatTaken === false;
    const discard = hand
      ? undefined
      : [...cards]
          .filter((c) => !isJack(c))
          .sort(() => this.random() - 0.5)
          .slice(0, 2);
    const nullLimit = hand ? 35 : 23;
    if (h.bid <= nullLimit && this.random() < 0.4) return { game: { kind: 'null' }, discard };
    if (cards.filter(isJack).length >= 2 && this.random() < 0.35) return { game: { kind: 'grand' }, discard };
    const kept = cards.filter((c) => !discard?.includes(c) && !isJack(c));
    const count = (s: Suit) => kept.filter((c) => suitOf(c) === s).length;
    const trump = [...SUITS].sort((a, b) => count(b) - count(a))[0]!;
    return { game: { kind: 'suit', trump }, discard };
  }

  decide(t: TableView, userId: number): ClientMessage {
    const h = t.hand!;
    if (h.phase === 'bidding') {
      const max = this.limit(t, userId);
      const b = h.bidding;
      if (b.awaiting === 'bidder') {
        const next = BID_VALUES.find((v) => v > b.value);
        return next !== undefined && next <= max
          ? { type: 'action', action: { type: 'bid', value: next } }
          : { type: 'action', action: { type: 'pass' } };
      }
      return { type: 'action', action: { type: b.value <= max ? 'hold' : 'pass' } };
    }
    if (h.phase === 'skat') return { type: 'action', action: { type: this.random() < 0.15 ? 'playHand' : 'takeSkat' } };
    if (h.phase === 'declaring') {
      const { game, discard } = this.game(h);
      const schneider = h.skatTaken === false && game.kind !== 'null' && this.random() < 0.15;
      return { type: 'action', action: { type: 'declare', game, discard, schneider } };
    }
    if (h.canRe && this.random() < 0.5) return { type: 'action', action: { type: 're' } };
    if (h.canKontra && this.random() < 0.2) return { type: 'action', action: { type: 'kontra' } };
    return { type: 'action', action: { type: 'play', card: this.pick(h.legal) } };
  }
}

/** Sends a message and waits until the sender got an answer and, unless it was an error, everyone saw the update. */
export async function send(sender: Client, m: ClientMessage, all: Client[]): Promise<boolean> {
  const before = all.map((c) => c.seq);
  const errors = sender.errors.length;
  await sender.send(m);
  await sender.until(() => sender.seq > before[all.indexOf(sender)]!);
  if (sender.errors.length > errors) return false;
  await Promise.all(all.map((c, i) => c.until(() => c.seq > before[i]!)));
  return true;
}

/**
 * Lets the bots act until `stop` holds or the hand is over. Members are all connected, so any of
 * their views shows the whole table.
 */
export async function play(bots: Bots, clients: Client[], stop: (t: TableView) => boolean = () => false) {
  const byId = new Map(clients.map((c) => [c.account.id, c]));
  for (let guard = 0; guard < 500; guard++) {
    const t = clients[0]!.view!;
    const h = t.hand;
    if (!h || h.phase === 'done' || stop(t)) return t;
    const c = byId.get(t.players[h.toAct!]!)!;
    const m = bots.decide(c.view!, c.account.id);
    if (await send(c, m, clients)) continue;
    // a game the bid does not cover (e.g. Null below it) is played as Grand instead
    if (m.type === 'action' && m.action.type === 'declare')
      await send(c, { type: 'action', action: { ...m.action, game: { kind: 'grand' }, schneider: false } }, clients);
    else throw new Error(`${c.account.name}: ${c.errors.at(-1)} for ${JSON.stringify(m)}`);
  }
  throw new Error('hand did not finish');
}
