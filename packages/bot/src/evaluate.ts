import {
  type Announcements,
  type Card,
  type GameType,
  type Seat,
  FOREHAND,
  SCHNEIDER_POINTS,
  WIN_POINTS,
  HAND_SIZE,
} from '@skat/engine';
import { gameValue, heuristicBidLimit, winChance } from './heuristics.ts';
import { POINTS, TRUMP, cardsOf, indexOf, maskOf, modelOf, pointsOf, popcount } from './model.ts';
import { type Observation, otherSeats, playedBy } from './observation.ts';
import { type World, sampleWorld } from './sampler.ts';
import { type Budget, type Goal, OUT_OF_BUDGET, type Position, Solver, advance } from './solver.ts';

const SEATS3 = [0, 1, 2] as const;
/** weight of reaching (or preventing) Schneider next to winning the game */
const SCHNEIDER_WEIGHT = 0.3;
const SCHNEIDER_FROM_TRICK = 4;
export const NO_ANN: Announcements = { hand: false, schneider: false, schwarz: false, ouvert: false };

function goalFor(o: Observation, w: World): Goal {
  const g = o.game!;
  if (g.kind === 'ramsch')
    return {
      counted: SEATS3.map((s) => s === o.seat),
      maximizer: SEATS3.map((s) => s !== o.seat),
      unit: 'points',
      lastTrickBonus: pointsOf(w.skat),
    };
  const d = o.declarer!;
  const decl = SEATS3.map((s) => s === d);
  if (g.kind === 'null') return { counted: decl, maximizer: decl.map((x) => !x), unit: 'tricks', lastTrickBonus: 0 };
  return { counted: decl, maximizer: decl, unit: o.announcements.schwarz ? 'tricks' : 'points', lastTrickBonus: 0 };
}

function position(o: Observation, w: World): Position {
  const leader = o.trick[0]?.seat ?? o.tricks.at(-1)?.winner ?? FOREHAND;
  return { hands: w.hands, trick: o.trick.map((t) => indexOf(t.card)), leader };
}

/** What the counted side already has: points or tricks, the declarer's Skat included. */
function collected(o: Observation, w: World, goal: Goal): number {
  let n = 0;
  for (const t of o.tricks) if (goal.counted[t.winner]) n += goal.unit === 'points' ? t.points : 1;
  if (o.game!.kind !== 'ramsch' && goal.unit === 'points') n += pointsOf(w.skat);
  return n;
}

/**
 * From the viewpoint of `o.seat`, how good the outcome is after the counted side gains `have` and the rest is played
 * double-dummy from `pos`: +1 for a won game (or a Ramsch kept low), plus a smaller weight for Schneider.
 */
function outcome(o: Observation, s: Solver, goal: Goal, pos: Position, have: number): number {
  const g = o.game!;
  if (g.kind === 'ramsch') {
    let bad = 0;
    for (const t of [31, 46, 61]) if (s.atLeast(pos, t - have)) bad++;
    return -bad / 3;
  }
  const declarer = o.seat === o.declarer;
  let won: boolean;
  let schneider = false;
  if (g.kind === 'null') won = have === 0 && !s.atLeast(pos, 1);
  else if (goal.unit === 'tricks') {
    // announced Schwarz: every trick, so the declarer must not have lost one yet
    const remaining = (popcount(pos.hands[0] | pos.hands[1] | pos.hands[2]) + pos.trick.length) / 3;
    won = have + remaining === HAND_SIZE && s.atLeast(pos, remaining);
  } else {
    const need = o.announcements.schneider ? SCHNEIDER_POINTS : WIN_POINTS;
    won = s.atLeast(pos, need - have);
    // Schneider rarely decides a card early on, and the extra search would double the cost of the opening tricks
    if (won && !o.announcements.schneider && o.tricks.length >= SCHNEIDER_FROM_TRICK)
      schneider = s.atLeast(pos, SCHNEIDER_POINTS - have);
  }
  const u = (won ? 1 : 0) + (schneider ? SCHNEIDER_WEIGHT : 0);
  return declarer ? u : -u;
}

export interface SearchOptions {
  worlds: number;
  inference: boolean;
  random: () => number;
  budget: Budget;
}

/**
 * Runs `each` for up to `worlds` sampled worlds until the node budget is spent; a world cut short is dropped.
 * Returns how many worlds were completed, or 0 if too few to go by.
 */
function forWorlds(opt: SearchOptions, sample: () => World, each: (w: World) => void): number {
  for (let i = 0; i < opt.worlds; i++) {
    try {
      each(sample());
    } catch (e) {
      if (e !== OUT_OF_BUDGET) throw e;
      // a handful of worlds is noise, not an estimate
      return i >= Math.ceil(opt.worlds / 4) ? i : 0;
    }
  }
  return opt.worlds;
}

/** Average outcome per legal card over sampled worlds (Perfect Information Monte Carlo); null if none got solved. */
export function cardScores(o: Observation, opt: SearchOptions): Map<Card, number> | null {
  const m = modelOf(o.game!);
  const scores = new Map<Card, number>(o.legal.map((c) => [c, 0]));
  const accept = plausible(o, opt.inference);
  const done = forWorlds(
    opt,
    () => sampleWorld(o, opt.random, accept, FIT_TRIES),
    (w) => {
      const goal = goalFor(o, w);
      const solver = new Solver(m, goal, opt.budget);
      const pos = position(o, w);
      const have = collected(o, w, goal);
      const row = o.legal.map((c) => {
        const next = advance(m, goal, pos, indexOf(c));
        return outcome(o, solver, goal, next.pos, have + next.gained);
      });
      o.legal.forEach((c, i) => scores.set(c, scores.get(c)! + row[i]!));
    },
  );
  if (!done) return null;
  for (const [c, v] of scores) scores.set(c, v / done);
  return scores;
}

/** The declarer's chance to win from the current position, as seen by `o.seat`; null if none got solved. */
export function declarerWinChance(o: Observation, opt: SearchOptions): number | null {
  const m = modelOf(o.game!);
  const accept = plausible(o, true);
  let wins = 0;
  const done = forWorlds(
    opt,
    () => sampleWorld(o, opt.random, accept, FIT_TRIES),
    (w) => {
      const goal = goalFor(o, w);
      const u = outcome(o, new Solver(m, goal, opt.budget), goal, position(o, w), collected(o, w, goal));
      if (Math.abs(u) >= 1) wins++;
    },
  );
  return done ? wins / done : null;
}

/** how likely, by the rules of thumb, a world's declarer hand must make the declared game to count as plausible */
const DECLARER_FIT = 0.6;
/** rejection sampling tries before a world that does not fit is taken anyway */
const FIT_TRIES = 100;

/**
 * Soft filter for worlds: the declarer's cards must fit the declared game, and with `readBids` every other seat's
 * cards must fit what it bid. Without this a declarer looks like a random hand, far weaker than real ones.
 */
function plausible(o: Observation, readBids: boolean): (w: World) => boolean {
  const g = o.game;
  return (w) => {
    for (const s of otherSeats(o.seat)) {
      const initial = [...cardsOf(w.hands[s]), ...playedBy(o, s)];
      if (s === o.declarer && g && g.kind !== 'ramsch' && !declarerFits(o, w, initial, g)) return false;
      const offered = bidOf(o, s);
      if (
        readBids &&
        offered > 0 &&
        s !== o.declarer &&
        heuristicBidLimit(initial, s === FOREHAND, 0.3) < offered * 0.8
      )
        return false;
    }
    return true;
  };
}

function declarerFits(o: Observation, w: World, own: Card[], g: GameType): boolean {
  const forehand = o.declarer === FOREHAND;
  if (!o.skatTaken) return winChance(own, g, true, forehand) >= DECLARER_FIT;
  return winChance(quickDiscard([...own, ...cardsOf(w.skat)], g), g, true, forehand) >= DECLARER_FIT;
}

/** The 12 cards less a cheap guess at the discard, the two least useful cards; it runs in the sampling loop. */
function quickDiscard(twelve: Card[], g: GameType): Card[] {
  const m = modelOf(g);
  const worth = (c: Card) => {
    const i = indexOf(c);
    if (g.kind === 'null') return -m.power[i]!;
    return (m.group[i] === TRUMP ? 100 : 0) + m.power[i]! + POINTS[i]!;
  };
  return [...twelve].sort((a, b) => worth(b) - worth(a)).slice(0, HAND_SIZE);
}

/** Highest value a seat bid or held. */
export function bidOf(o: Observation, seat: Seat): number {
  let v = 0;
  let current = 0;
  for (const l of o.bidLog) {
    if (l.action.type === 'bid') current = l.action.value;
    if (l.seat === seat && (l.action.type === 'bid' || l.action.type === 'hold')) v = Math.max(v, current);
  }
  return v;
}

export interface GameOption {
  game: GameType;
  hand: boolean;
  discard?: [Card, Card];
  /** chance to win, double-dummy over sampled worlds */
  win: number;
  /** game value if won without Schneider */
  value: number;
}

/** Declarer's options with 12 known cards after picking up the Skat; null if no world got solved. */
export function declareOptions(
  o: Observation,
  candidates: { game: GameType; discard: [Card, Card] }[],
  opt: SearchOptions,
): GameOption[] | null {
  const wins = candidates.map(() => 0);
  const done = forWorlds(
    opt,
    () => sampleWorld(o, opt.random),
    (w) => {
      const row = candidates.map(({ game, discard }) => {
        const hands: World['hands'] = [...w.hands];
        hands[o.seat] = maskOf(o.hand) & ~maskOf(discard);
        return solveFromStart(game, o.seat, hands, maskOf(discard), opt.budget);
      });
      row.forEach((won, i) => (wins[i]! += won ? 1 : 0));
    },
  );
  if (!done) return null;
  return candidates.map(({ game, discard }, i) => ({
    game,
    hand: false,
    discard,
    win: wins[i]! / done,
    value: gameValue(o.hand, game, NO_ANN),
  }));
}

/**
 * Pre-skat estimate for game variants, picking up the Skat (with a heuristic discard) or not.
 * Values are medians over the worlds, as the Skat can change the matadors. Null if no world got solved.
 */
export function biddingOptions(
  o: Observation,
  variants: { game: GameType; hand: boolean }[],
  discardFor: (cards: Card[], g: GameType) => [Card, Card],
  opt: SearchOptions,
): GameOption[] | null {
  const wins = variants.map(() => 0);
  const values: number[][] = variants.map(() => []);
  const done = forWorlds(
    opt,
    () => sampleWorld(o, opt.random),
    (w) => {
      const skat = cardsOf(w.skat);
      const row = variants.map(({ game, hand }) => {
        const hands: World['hands'] = [...w.hands];
        let away = w.skat;
        if (!hand) {
          away = maskOf(discardFor([...o.hand, ...skat], game));
          hands[o.seat] = (maskOf(o.hand) | w.skat) & ~away;
        }
        return solveFromStart(game, o.seat, hands, away, opt.budget);
      });
      row.forEach((won, i) => {
        wins[i]! += won ? 1 : 0;
        values[i]!.push(gameValue([...o.hand, ...skat], variants[i]!.game, { ...NO_ANN, hand: variants[i]!.hand }));
      });
    },
  );
  if (!done) return null;
  return variants.map(({ game, hand }, i) => {
    const v = values[i]!.sort((a, b) => a - b);
    return { game, hand, win: wins[i]! / done, value: v[Math.floor(v.length / 2)]! };
  });
}

/** Whether the declarer wins the whole hand double-dummy; `away` holds the Skat cards counted for the declarer. */
function solveFromStart(game: GameType, declarer: Seat, hands: World['hands'], away: number, budget: Budget): boolean {
  const decl = SEATS3.map((s) => s === declarer);
  const pos: Position = { hands, trick: [], leader: FOREHAND };
  if (game.kind === 'null') {
    const goal: Goal = { counted: decl, maximizer: decl.map((x) => !x), unit: 'tricks', lastTrickBonus: 0 };
    return !new Solver(modelOf(game), goal, budget).atLeast(pos, 1);
  }
  const goal: Goal = { counted: decl, maximizer: decl, unit: 'points', lastTrickBonus: 0 };
  return new Solver(modelOf(game), goal, budget).atLeast(pos, WIN_POINTS - pointsOf(away));
}

/** Expected score of an option for the declarer: lost games cost double. */
export const expectedValue = (x: { win: number; value: number }): number => x.win * x.value - (1 - x.win) * 2 * x.value;
