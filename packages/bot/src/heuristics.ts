import {
  type Announcements,
  type Card,
  type GameType,
  type Suit,
  SUITS,
  baseValue,
  levelsOf,
  matadors,
  nullValue,
  rankOf,
  suitOf,
  sumPoints,
} from '@skat/engine';
import { CARDS, POINTS, TRUMP, beats, indexOf, modelOf } from './model.ts';
import { type Observation, allPlayed } from './observation.ts';

export const DECLARABLE: GameType[] = [
  { kind: 'grand' },
  ...SUITS.map((trump) => ({ kind: 'suit', trump }) as const),
  { kind: 'null' },
];

const logistic = (x: number) => 1 / (1 + Math.exp(-x));

/** Value the game would have on the score sheet if won without Schneider, from the declarer's 10 or 12 cards. */
export function gameValue(cards: readonly Card[], game: GameType, ann: Announcements): number {
  if (game.kind === 'null') return nullValue(ann);
  return baseValue(game) * (Math.abs(matadors(cards, game)) + 1 + levelsOf(ann, false, false).length);
}

export const isTrumpCard = (c: Card, g: GameType): boolean => modelOf(g).group[indexOf(c)] === TRUMP;

function bySuit(cards: readonly Card[], g: GameType): Map<Suit, Card[]> {
  const m = new Map<Suit, Card[]>(SUITS.map((s) => [s, []]));
  for (const c of cards) if (g.kind === 'null' || !isTrumpCard(c, g)) m.get(suitOf(c))!.push(c);
  return m;
}

/** Rough worth of a trump-game hand for the declarer; about 7 is a fair game with the Skat still to come. */
function trumpGameScore(cards: readonly Card[], g: GameType): number {
  const trumps = cards.filter((c) => isTrumpCard(c, g)).length;
  let score = g.kind === 'grand' ? 1.6 * trumps : trumps;
  if (cards.includes('CJ')) score += 0.5;
  if (cards.includes('SJ')) score += 0.3;
  for (const [, suit] of bySuit(cards, g)) {
    const ranks = suit.map(rankOf);
    if (!ranks.length) score += g.kind === 'grand' ? 0 : trumps >= 5 ? 0.6 : 0.2;
    else if (ranks.includes('A')) {
      score += 1;
      if (ranks.includes('10')) score += 0.8;
      if (g.kind === 'grand' && suit.length >= 4) score += 0.5 * (suit.length - 3);
    } else if (ranks.includes('10') && suit.length >= 2) score += 0.3;
  }
  return score;
}

/** Null danger: how far each suit's cards stand above the low cards that would protect them. */
export function nullRisk(cards: readonly Card[]): number {
  const m = modelOf({ kind: 'null' });
  let risk = 0;
  for (const [, suit] of bySuit(cards, { kind: 'null' })) {
    const powers = suit.map((c) => m.power[indexOf(c)]!).sort((a, b) => a - b);
    powers.forEach((p, i) => (risk += Math.max(0, p - 2 * i)));
  }
  return risk;
}

/** Heuristic chance to win `game` with these 10 cards, picking up the Skat unless `hand`. */
export function winChance(cards: readonly Card[], game: GameType, hand: boolean, forehand: boolean): number {
  if (game.kind === 'null') return Math.exp(-(hand ? 0.9 : 0.45) * nullRisk(cards));
  const lead = forehand ? 0.3 : 0;
  const skat = hand ? 0 : 0.9;
  if (game.kind === 'grand') return logistic((trumpGameScore(cards, game) + skat + lead - 9) * 1.2);
  return logistic((trumpGameScore(cards, game) + skat + lead - 7.3) * 1.4);
}

/** Pre-skat hand: highest game value worth bidding to, given the minimum win chance; 0 if none. */
export function heuristicBidLimit(cards: readonly Card[], forehand: boolean, threshold: number): number {
  let best = 0;
  for (const game of DECLARABLE) {
    const ann = { hand: false, schneider: false, schwarz: false, ouvert: false };
    if (winChance(cards, game, false, forehand) >= threshold) best = Math.max(best, gameValue(cards, game, ann));
    if (game.kind !== 'null' && winChance(cards, game, true, forehand) >= threshold + 0.1)
      best = Math.max(best, gameValue(cards, game, { ...ann, hand: true }));
  }
  return best;
}

/** Worth of the 10 cards kept after discarding, for comparing discards. */
function keepScore(cards: readonly Card[], g: GameType): number {
  if (g.kind === 'null') return -nullRisk(cards) * 4;
  let v = 3 * cards.filter((c) => isTrumpCard(c, g)).length;
  for (const [, suit] of bySuit(cards, g)) {
    const ranks = suit.map(rankOf);
    if (!ranks.length) v += 2.5;
    else if (ranks.includes('A'))
      v += 3 + (ranks.includes('10') ? 3 : 0) - 1.2 * (suit.length - (ranks.includes('10') ? 2 : 1));
    else v -= (ranks.includes('10') ? 4 : 1) + 1.5 * suit.length;
  }
  return v;
}

/** The most promising discards for `game` from the declarer's 12 cards, best first. */
export function discards(cards: readonly Card[], game: GameType, k: number): [Card, Card][] {
  const scored: { pair: [Card, Card]; v: number }[] = [];
  for (let i = 0; i < cards.length; i++)
    for (let j = i + 1; j < cards.length; j++) {
      const pair: [Card, Card] = [cards[i]!, cards[j]!];
      const rest = cards.filter((c) => c !== pair[0] && c !== pair[1]);
      const pushed = game.kind === 'null' ? 0 : 0.35 * sumPoints(pair);
      scored.push({ pair, v: keepScore(rest, game) + pushed });
    }
  return scored
    .sort((a, b) => b.v - a.v)
    .slice(0, k)
    .map((s) => s.pair);
}

/** A sensible card by simple rules, for the weaker levels. */
export function heuristicCard(o: Observation): Card {
  const g = o.game!;
  const m = modelOf(g);
  const legal = [...o.legal];
  const power = (c: Card) => m.power[indexOf(c)]! + (m.group[indexOf(c)] === TRUMP ? 20 : 0);
  const pts = (c: Card) => POINTS[indexOf(c)]!;
  const lowest = (cs: Card[]) => cs.reduce((a, b) => (pts(b) * 10 + power(b) < pts(a) * 10 + power(a) ? b : a));
  const highest = (cs: Card[]) => cs.reduce((a, b) => (power(b) > power(a) ? b : a));
  const declarer = o.seat === o.declarer;
  const partner = (s: number) => g.kind !== 'ramsch' && s !== o.seat && s !== o.declarer && !declarer;

  if (!o.trick.length) {
    if (g.kind === 'null') return declarer ? legal.reduce((a, b) => (power(b) < power(a) ? b : a)) : lowest(legal);
    const trumps = legal.filter((c) => isTrumpCard(c, g));
    if (declarer && trumps.length >= 3) {
      const top = highest(trumps);
      const seen = new Set([...o.hand, ...allPlayed(o), ...(o.discarded ?? [])]);
      const higherOut = CARDS.some((c) => !seen.has(c) && isTrumpCard(c, g) && power(c) > power(top));
      if (!higherOut) return top;
      // a higher trump is out: draw it with a low trump instead of feeding it an Ace or Ten
      const low = trumps.filter((c) => pts(c) < 10);
      if (low.length) return lowest(low);
    }
    const aces = legal.filter((c) => !isTrumpCard(c, g) && rankOf(c) === 'A');
    if (aces.length && g.kind !== 'ramsch') return aces[0]!;
    const plain = legal.filter((c) => !isTrumpCard(c, g));
    return lowest(plain.length ? plain : legal);
  }

  let best = o.trick[0]!;
  for (const t of o.trick.slice(1)) if (beats(m, indexOf(t.card), indexOf(best.card))) best = t;
  const winners = legal.filter((c) => beats(m, indexOf(c), indexOf(best.card)));
  const losers = legal.filter((c) => !winners.includes(c));
  const last = o.trick.length === 2;

  if (g.kind === 'null') {
    if (declarer) return losers.length ? highest(losers) : highest(legal);
    return best.seat === o.declarer && losers.length ? highest(losers) : lowest(legal);
  }
  if (g.kind === 'ramsch') return losers.length ? highest(losers) : last ? highest(winners) : lowest(winners);
  if (partner(best.seat) || (declarer && best.seat === o.seat)) {
    return losers.length ? losers.reduce((a, b) => (pts(b) > pts(a) ? b : a)) : lowest(legal);
  }
  const trickPoints = o.trick.reduce((n, t) => n + pts(t.card), 0);
  if (winners.length && (last || trickPoints >= 10 || declarer)) {
    const sure = last ? winners : winners.filter((c) => power(c) === Math.max(...winners.map(power)));
    return sure.reduce((a, b) => (power(b) < power(a) ? b : a));
  }
  return lowest(losers.length ? losers : legal);
}
