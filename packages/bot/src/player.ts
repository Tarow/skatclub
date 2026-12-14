import { type Action, type Card, type GameType, BID_VALUES, FOREHAND, baseValue, nullValue, rng } from '@skat/engine';
import {
  type GameOption,
  type SearchOptions,
  NO_ANN,
  biddingOptions,
  cardScores,
  declareOptions,
  declarerWinChance,
  expectedValue,
} from './evaluate.ts';
import { DECLARABLE, discards, gameValue, heuristicBidLimit, heuristicCard, winChance } from './heuristics.ts';
import { type LevelConfig, type LevelId, LEVELS } from './levels.ts';
import { type Observation, legalActions, nextBid, playedBy } from './observation.ts';

/** games worth a closer look, by rules of thumb */
const SHORTLIST = 3;
const RAMSCH_SEARCH_FROM = 3;

/**
 * A computer player for one seat. Feed it the seat's observation after every change; it answers with its next
 * action (Kontra/Re included, which may come out of turn) or null when it has nothing to do.
 */
export class Bot {
  readonly level: LevelConfig;
  private readonly random: () => number;
  /** per-hand memo: the pre-skat estimate and which out-of-turn calls were already considered */
  private handKey = '';
  private options: GameOption[] | null = null;
  private limit: number | null = null;
  private considered = new Set<string>();

  constructor(level: LevelId | LevelConfig, seed: number) {
    this.level = typeof level === 'string' ? LEVELS[level] : level;
    this.random = rng(seed);
  }

  act(o: Observation): Action | null {
    this.newHand(o);
    if (this.level.random) return this.randomAction(o);
    if (o.canRe && this.once('re', o) && this.wantsRe(o)) return { type: 're' };
    if (o.canKontra && this.once('kontra', o) && this.wantsKontra(o)) return { type: 'kontra' };
    if (o.toAct !== o.seat) return null;
    switch (o.phase) {
      case 'bidding':
        return this.bidding(o);
      case 'skat':
        return { type: this.playsHand(o) ? 'playHand' : 'takeSkat' };
      case 'declaring':
        return this.declare(o);
      case 'playing':
        return { type: 'play', card: this.card(o) };
      case 'done':
        return null;
    }
  }

  private newHand(o: Observation) {
    // the cards dealt to this seat identify the hand
    const key = `${o.seat}:${dealt(o).sort().join()}`;
    if (key === this.handKey) return;
    this.handKey = key;
    this.options = null;
    this.limit = null;
    this.considered.clear();
  }

  private once(what: string, o: Observation): boolean {
    const key = `${what}:${o.tricks.length}:${o.trick.length}`;
    if (this.considered.has(key)) return false;
    this.considered.add(key);
    return true;
  }

  private search(kind: 'play' | 'game'): SearchOptions {
    const worlds = kind === 'play' ? this.level.playWorlds : this.level.gameWorlds;
    return { worlds, inference: this.level.inference, random: this.random, budget: { nodes: this.level.nodes[kind] } };
  }

  // --- bidding -------------------------------------------------------------------------------------------------

  private bidLimit(o: Observation): number {
    if (this.limit !== null) return this.limit;
    const t = this.level.bidThreshold;
    const forehand = o.seat === FOREHAND;
    if (this.level.gameWorlds) {
      const discard = (cards: Card[], g: GameType) => discards(cards, g, 1)[0]!;
      this.options = biddingOptions(o, shortlist(o.hand, forehand), discard, this.search('game'));
    }
    if (!this.options) return (this.limit = heuristicBidLimit(o.hand, forehand, t));
    const ok = this.options.filter((x) => x.win >= t + (x.hand ? 0.1 : 0));
    return (this.limit = ok.reduce((v, x) => Math.max(v, x.value), 0));
  }

  private bidding(o: Observation): Action {
    const limit = this.bidLimit(o);
    if (o.bidding.awaiting === 'listener') return { type: o.bidding.value <= limit ? 'hold' : 'pass' };
    const next = nextBid(o);
    return next !== undefined && next <= limit ? { type: 'bid', value: next } : { type: 'pass' };
  }

  private playsHand(o: Observation): boolean {
    const forehand = o.seat === FOREHAND;
    const fits = (x: { value: number }) => x.value >= o.bid;
    if (this.level.gameWorlds && !this.options) this.bidLimit(o);
    if (!this.options) {
      return DECLARABLE.some(
        (g) =>
          winChance(o.hand, g, true, forehand) >= 0.8 &&
          fits({ value: gameValue(o.hand, g, { ...NO_ANN, hand: true }) }),
      );
    }
    const best = (hand: boolean) =>
      Math.max(-Infinity, ...this.options!.filter((x) => x.hand === hand && fits(x)).map(expectedValue));
    return (
      best(true) > best(false) && this.options!.some((x) => x.hand && fits(x) && x.win >= this.level.bidThreshold + 0.1)
    );
  }

  // --- declaring -----------------------------------------------------------------------------------------------

  private declare(o: Observation): Action {
    const hand = !o.skatTaken;
    const allowed = DECLARABLE.filter((g) => g.kind !== 'null' || nullValue({ ...NO_ANN, hand }) >= o.bid);
    const scored = hand ? this.handOptions(o, allowed) : this.skatOptions(o, allowed);
    const evOf = (x: GameOption) => {
      if (x.value >= o.bid) return expectedValue(x);
      // overbid: lost at the next multiple of the base value that reaches the bid
      const base = baseValue(x.game) || 1;
      return -2 * Math.ceil(o.bid / base) * base;
    };
    const best = scored.reduce((a, b) => (evOf(b) > evOf(a) ? b : a));
    return { type: 'declare', game: best.game, discard: best.discard };
  }

  private handOptions(o: Observation, allowed: GameType[]): GameOption[] {
    const forehand = o.seat === FOREHAND;
    if (this.level.gameWorlds && !this.options) this.bidLimit(o);
    if (this.options) {
      const hand = this.options.filter((x) => x.hand && allowed.some((g) => sameGame(g, x.game)));
      if (hand.length) return hand;
    }
    return allowed.map((game) => ({
      game,
      hand: true,
      win: winChance(o.hand, game, true, forehand),
      value: gameValue(o.hand, game, { ...NO_ANN, hand: true }),
    }));
  }

  private skatOptions(o: Observation, allowed: GameType[]): GameOption[] {
    const forehand = o.seat === FOREHAND;
    const k = this.level.gameWorlds ? 2 : 1;
    const candidates = allowed.flatMap((game) => discards(o.hand, game, k).map((discard) => ({ game, discard })));
    const rough = candidates.map((c) => {
      const kept = o.hand.filter((x) => !c.discard.includes(x));
      return {
        ...c,
        hand: false,
        win: winChance(kept, c.game, true, forehand),
        value: gameValue(o.hand, c.game, NO_ANN),
      };
    });
    if (!this.level.gameWorlds) return rough;
    const top = [...rough].sort((a, b) => expectedValue(b) - expectedValue(a)).slice(0, SHORTLIST * k);
    return declareOptions(o, top, this.search('game')) ?? rough;
  }

  // --- play ----------------------------------------------------------------------------------------------------

  private card(o: Observation): Card {
    if (o.legal.length === 1) return o.legal[0]!;
    if (this.level.blunder && this.random() < this.level.blunder) return this.pick(o.legal);
    // Ramsch is searched paranoid against both others, which is too costly while most cards are out
    if (!this.level.playWorlds || (o.game?.kind === 'ramsch' && o.tricks.length < RAMSCH_SEARCH_FROM))
      return heuristicCard(o);
    const scores = cardScores(o, this.search('play'));
    if (!scores) return heuristicCard(o);
    const t = this.level.temperature;
    if (t > 0) {
      const top = Math.max(...scores.values());
      const weights = [...scores].map(([c, v]) => [c, Math.exp((v - top) / t)] as const);
      let x = this.random() * weights.reduce((n, [, w]) => n + w, 0);
      for (const [c, w] of weights) if ((x -= w) < 0) return c;
    }
    const top = Math.max(...scores.values());
    const best = [...scores].filter(([, v]) => v >= top - 1e-9).map(([c]) => c);
    const preferred = heuristicCard(o);
    return best.includes(preferred) ? preferred : best[0]!;
  }

  private wantsKontra(o: Observation): boolean {
    if (!this.level.kontraBelow || !this.level.gameWorlds) return false;
    const p = declarerWinChance(o, this.search('game'));
    return p !== null && p < this.level.kontraBelow;
  }

  private wantsRe(o: Observation): boolean {
    if (this.level.reAbove >= 1 || !this.level.gameWorlds) return false;
    const p = declarerWinChance(o, this.search('game'));
    return p !== null && p > this.level.reAbove;
  }

  // --- random --------------------------------------------------------------------------------------------------

  private pick<T>(xs: readonly T[]): T {
    return xs[Math.floor(this.random() * xs.length)]!;
  }

  private randomAction(o: Observation): Action | null {
    if (o.toAct !== o.seat) return null;
    if (o.phase === 'bidding') {
      this.limit ??= this.random() < 0.5 ? 0 : BID_VALUES[Math.floor(this.random() ** 2 * 10)]!;
      return this.bidding(o);
    }
    const options = legalActions(o).filter(
      (a) =>
        a.type !== 'kontra' && a.type !== 're' && !(a.type === 'declare' && (a.schneider || a.schwarz || a.ouvert)),
    );
    return options.length ? this.pick(options) : null;
  }
}

function dealt(o: Observation): Card[] {
  const skat = o.skat ?? [];
  return [...o.hand, ...playedBy(o, o.seat), ...(o.discarded ?? [])].filter((c) => !skat.includes(c));
}

const sameGame = (a: GameType, b: GameType) =>
  a.kind === b.kind && (a.kind !== 'suit' || (b.kind === 'suit' && a.trump === b.trump));

/** the game variants worth simulating for a pre-skat hand; Hand games only when they look close */
function shortlist(cards: readonly Card[], forehand: boolean): { game: GameType; hand: boolean }[] {
  const out = DECLARABLE.map((game) => ({ game, p: winChance(cards, game, false, forehand) }))
    .sort((a, b) => b.p - a.p)
    .slice(0, SHORTLIST)
    .filter((x, i) => i === 0 || x.p >= 0.1)
    .map(({ game }) => ({ game, hand: false }));
  for (const game of DECLARABLE) if (winChance(cards, game, true, forehand) >= 0.3) out.push({ game, hand: true });
  return out;
}
