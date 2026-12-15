import { type Card, type Deal, HAND_SIZE, SKAT_SIZE, TOTAL_POINTS, deal, isCard, sumPoints } from './cards.ts';
import { RuleError, type RuleErrorCode } from './errors.ts';
import {
  type Announcements,
  type GameType,
  BID_VALUES,
  SCHNEIDER_POINTS,
  WIN_POINTS,
  baseValue,
  legalCards,
  levelsOf,
  matadors,
  nullValue,
  trickWinner,
} from './rules.ts';

/** 0 = Vorhand, 1 = Mittelhand, 2 = Hinterhand */
export type Seat = 0 | 1 | 2;
export const SEATS: readonly Seat[] = [0, 1, 2];
export const FOREHAND: Seat = 0;
export const MIDDLEHAND: Seat = 1;
export const REARHAND: Seat = 2;
/** players in a hand; further table members sit out */
export const PLAYERS = SEATS.length;

export const isSeat = (n: number): n is Seat => n === 0 || n === 1 || n === 2;
/** the seat `steps` places after `seat`, clockwise */
export const seatAfter = (seat: Seat, steps: number): Seat => SEATS[(((seat + steps) % PLAYERS) + PLAYERS) % PLAYERS]!;

/** Kontra doubles the game value, Re doubles it again */
export const KONTRA_FACTOR = 2;
/** Ramsch: each player without a trick doubles the loss */
export const JUNGFRAU_FACTOR = 2;

/** House-rule details that tables play differently; each can later become a table option. */
export interface RuleVariants {
  /** last moment for Kontra: before any card of the hand, or before the defender's own first card */
  kontraUntil: 'firstCard' | 'ownFirstCard';
  /** last moment for Re: before any card, or (old rule) while the declarer hasn't played since the Kontra and at most once */
  reUntil: 'firstCard' | 'ownSecondCard';
  kontraInNull: boolean;
  /** Schwarz announced (incl. Ouvert): the hand ends, lost, at the first trick the defenders take */
  announcedSchwarzEndsEarly: boolean;
}

export const DEFAULT_VARIANTS: RuleVariants = {
  kontraUntil: 'firstCard',
  reUntil: 'firstCard',
  kontraInNull: false,
  announcedSchwarzEndsEarly: true,
};

export interface HandConfig extends RuleVariants {
  kontra: boolean;
  ramsch: boolean;
  /** Ramsch: each player without a trick doubles the loss */
  jungfrau: boolean;
  /** Ramsch: taking all tricks wins and costs the others 120 */
  durchmarsch: boolean;
  /** 1 normally, 2 during a Bockrunde */
  bock: number;
}

export type Action =
  | { type: 'bid'; value: number }
  | { type: 'hold' }
  | { type: 'pass' }
  | { type: 'takeSkat' }
  | { type: 'playHand' }
  | {
      type: 'declare';
      game: GameType;
      discard?: Card[];
      schneider?: boolean;
      schwarz?: boolean;
      ouvert?: boolean;
    }
  | { type: 'kontra' }
  | { type: 're' }
  | { type: 'play'; card: Card };

export interface LogEntry {
  seat: Seat;
  action: Action;
  at: number;
}

export interface TrickRecord {
  leader: Seat;
  cards: { seat: Seat; card: Card }[];
  winner: Seat;
  points: number;
}

export interface Bidding {
  step: 1 | 2 | 3;
  bidder: Seat;
  listener: Seat | null;
  awaiting: 'bidder' | 'listener';
  value: number;
}

export type Phase = 'bidding' | 'skat' | 'declaring' | 'playing' | 'done';

export interface GameResult {
  kind: 'game';
  declarer: Seat;
  game: GameType;
  announcements: Announcements;
  bid: number;
  won: boolean;
  declarerPoints: number;
  defenderPoints: number;
  declarerTricks: number;
  matadors: number;
  schneider: boolean;
  schwarz: boolean;
  overbid: boolean;
  baseValue: number;
  multiplier: number;
  /** value of the game as on the score sheet before Kontra/Re/Bock */
  gameValue: number;
  kontra: Seat | null;
  re: boolean;
  bock: number;
  /** gameValue × Kontra/Re × Bock */
  finalValue: number;
  sixtySixty: boolean;
  tricksPlayed: number;
}

export interface RamschResult {
  kind: 'ramsch';
  points: [number, number, number];
  tricks: [number, number, number];
  skatTo: Seat;
  losers: Seat[];
  /** number of players without a trick */
  jungfrau: number;
  durchmarsch: Seat | null;
  bock: number;
  /** points each loser loses (Durchmarsch: each other player) */
  loss: number;
}

export interface PassedResult {
  kind: 'passed';
}

export type HandResult = GameResult | RamschResult | PassedResult;

export interface HandState {
  seed: number;
  config: HandConfig;
  initial: Deal;
  hands: [Card[], Card[], Card[]];
  skat: Card[];
  phase: Phase;
  bidding: Bidding;
  declarer: Seat | null;
  bid: number;
  skatTaken: boolean | null;
  discarded: Card[] | null;
  game: GameType | null;
  announcements: Announcements;
  kontra: Seat | null;
  re: boolean;
  kontraAtCard: number;
  trick: { seat: Seat; card: Card }[];
  tricks: TrickRecord[];
  log: LogEntry[];
  result: HandResult | null;
  startedAt: number;
  endedAt: number | null;
}

export const NO_ANN: Readonly<Announcements> = { hand: false, schneider: false, schwarz: false, ouvert: false };

export function newHand(seed: number, config: HandConfig, at = Date.now()): HandState {
  return newHandFromDeal(deal(seed), config, at, seed);
}

/** `seed` is only recorded; pass the one that produced the deal, if any. */
export function newHandFromDeal(d: Deal, config: HandConfig, at = Date.now(), seed = 0): HandState {
  assertValidDeal(d);
  d = structuredClone(d);
  return {
    seed,
    config,
    initial: structuredClone(d),
    hands: d.hands,
    skat: [...d.skat],
    phase: 'bidding',
    bidding: { step: 1, bidder: MIDDLEHAND, listener: FOREHAND, awaiting: 'bidder', value: 0 },
    declarer: null,
    bid: 0,
    skatTaken: null,
    discarded: null,
    game: null,
    announcements: { ...NO_ANN },
    kontra: null,
    re: false,
    kontraAtCard: 0,
    trick: [],
    tricks: [],
    log: [],
    result: null,
    startedAt: at,
    endedAt: null,
  };
}

function assertValidDeal(d: Deal) {
  const all = [...d.hands.flat(), ...d.skat];
  // deals can come from outside the type system (scripted E2E deals), so the shape is checked at runtime
  const sizesOk = d.hands.every((h) => h.length === HAND_SIZE) && all.length === PLAYERS * HAND_SIZE + SKAT_SIZE;
  if (!sizesOk || new Set(all).size !== all.length || !all.every(isCard)) throw new Error('Invalid deal');
}

function cardsPlayed(s: HandState): number {
  return s.tricks.length * PLAYERS + s.trick.length;
}

function playLeader(s: HandState): Seat {
  return s.tricks.at(-1)?.winner ?? FOREHAND;
}

/** Seat whose move it is (Kontra/Re are out-of-turn and not covered). */
export function toAct(s: HandState): Seat | null {
  switch (s.phase) {
    case 'bidding':
      return s.bidding.awaiting === 'bidder' ? s.bidding.bidder : s.bidding.listener;
    case 'skat':
    case 'declaring':
      return s.declarer;
    case 'playing':
      return seatAfter(playLeader(s), s.trick.length);
    case 'done':
      return null;
  }
}

function playedBy(s: HandState, seat: Seat): number {
  let n = s.tricks.filter((t) => t.cards.some((c) => c.seat === seat)).length;
  if (s.trick.some((c) => c.seat === seat)) n++;
  return n;
}

export function canKontra(s: HandState, seat: Seat): boolean {
  if (!s.config.kontra || s.phase !== 'playing' || s.declarer === null || seat === s.declarer || s.kontra !== null)
    return false;
  if (s.game?.kind === 'null' && !s.config.kontraInNull) return false;
  return s.config.kontraUntil === 'firstCard' ? cardsPlayed(s) === 0 : playedBy(s, seat) === 0;
}

export function canRe(s: HandState, seat: Seat): boolean {
  if (s.phase !== 'playing' || seat !== s.declarer || s.kontra === null || s.re) return false;
  if (s.config.reUntil === 'firstCard') return cardsPlayed(s) === 0;
  const sinceKontra = [...s.tricks.flatMap((t) => t.cards), ...s.trick]
    .slice(s.kontraAtCard)
    .some((c) => c.seat === seat);
  return !sinceKontra && playedBy(s, seat) <= 1;
}

export function legalMoves(s: HandState, seat: Seat): Card[] {
  if (s.phase !== 'playing' || toAct(s) !== seat) return [];
  return legalCards(
    s.hands[seat],
    s.trick.map((t) => t.card),
    s.game!,
  );
}

function fail(code: RuleErrorCode): never {
  throw new RuleError(code);
}

/** Applies an action, returning a new state. Throws RuleError on illegal actions. */
export function apply(prev: HandState, seat: Seat, action: Action, at = Date.now()): HandState {
  const phase = prev.phase;
  if (phase === 'done') fail('hand_over');
  const s: HandState = structuredClone(prev);
  if (action.type === 'kontra') {
    if (!canKontra(s, seat)) fail('kontra_not_allowed');
    s.kontra = seat;
    s.kontraAtCard = cardsPlayed(s);
  } else if (action.type === 're') {
    if (!canRe(s, seat)) fail('re_not_allowed');
    s.re = true;
  } else {
    if (toAct(s) !== seat) fail('not_your_turn');
    switch (phase) {
      case 'bidding':
        doBidding(s, seat, action);
        break;
      case 'skat':
        doSkat(s, action);
        break;
      case 'declaring':
        doDeclare(s, action);
        break;
      case 'playing':
        doPlay(s, seat, action);
        break;
    }
  }
  s.log.push({ seat, action, at });
  if (s.phase === 'done') s.endedAt = at;
  return s;
}

/**
 * Bidding in up to three rounds: 1. Middlehand bids to Forehand, 2. Rearhand bids to the survivor,
 * 3. if nobody has bid yet, the survivor may open at 18 or pass.
 */
function doBidding(s: HandState, seat: Seat, a: Action) {
  const b = s.bidding;
  const asBidder = b.awaiting === 'bidder';
  switch (a.type) {
    case 'bid':
      if (!asBidder) fail('must_hold_or_pass');
      if (!BID_VALUES.includes(a.value) || a.value <= b.value) fail('invalid_bid');
      b.value = a.value;
      if (b.step === 3) becomeDeclarer(s, seat);
      else b.awaiting = 'listener';
      return;
    case 'hold':
      if (asBidder) fail('must_bid_or_pass');
      b.awaiting = 'bidder';
      return;
    case 'pass':
      return pass(s);
    default:
      fail('still_bidding');
  }
}

function pass(s: HandState) {
  const b = s.bidding;
  if (b.step === 3) return allPassed(s);
  const survivor = b.awaiting === 'bidder' ? b.listener! : b.bidder;
  if (b.step === 1) startRound(b, 2, REARHAND, survivor);
  else if (b.value > 0) becomeDeclarer(s, survivor);
  else startRound(b, 3, survivor, null);
}

function startRound(b: Bidding, step: Bidding['step'], bidder: Seat, listener: Seat | null) {
  Object.assign(b, { step, bidder, listener, awaiting: 'bidder' });
}

function becomeDeclarer(s: HandState, seat: Seat) {
  s.declarer = seat;
  s.bid = s.bidding.value;
  s.phase = 'skat';
}

function allPassed(s: HandState) {
  if (!s.config.ramsch) {
    s.phase = 'done';
    s.result = { kind: 'passed' };
    return;
  }
  s.game = { kind: 'ramsch' };
  s.phase = 'playing';
}

function doSkat(s: HandState, a: Action) {
  if (a.type === 'takeSkat') {
    s.skatTaken = true;
    s.hands[s.declarer!].push(...s.skat);
    s.skat = [];
    s.phase = 'declaring';
  } else if (a.type === 'playHand') {
    s.skatTaken = false;
    s.announcements.hand = true;
    s.phase = 'declaring';
  } else {
    fail('take_skat_or_hand');
  }
}

function doDeclare(s: HandState, a: Action) {
  if (a.type !== 'declare') fail('declare_game');
  const d = s.declarer!;
  const g = a.game;
  if (g.kind === 'ramsch') fail('invalid_game');
  const hand = s.announcements.hand;
  const ann: Announcements = {
    hand,
    schneider: !!(a.schneider || a.schwarz || a.ouvert),
    schwarz: !!(a.schwarz || a.ouvert),
    ouvert: !!a.ouvert,
  };
  if (g.kind === 'null') {
    ann.schneider = ann.schwarz = false;
    if (nullValue(ann) < s.bid) fail('null_below_bid');
  } else if ((ann.schneider || ann.ouvert) && !hand) {
    fail('announcement_hand_only');
  }
  if (s.skatTaken) {
    const dis = a.discard ?? [];
    if (dis.length !== 2 || dis[0] === dis[1] || !dis.every((c) => s.hands[d].includes(c))) fail('discard_two');
    s.hands[d] = s.hands[d].filter((c) => !dis.includes(c));
    s.discarded = [...dis];
  } else if (a.discard?.length) {
    fail('no_discard_in_hand');
  }
  s.game = g;
  s.announcements = ann;
  s.phase = 'playing';
}

function doPlay(s: HandState, seat: Seat, a: Action) {
  if (a.type !== 'play') fail('play_a_card');
  if (!legalMoves(s, seat).includes(a.card)) fail('illegal_card');
  s.hands[seat] = s.hands[seat].filter((c) => c !== a.card);
  s.trick.push({ seat, card: a.card });
  if (s.trick.length < PLAYERS) return;
  const w = trickWinner(
    s.trick.map((t) => t.card),
    s.game!,
  );
  const rec: TrickRecord = {
    leader: s.trick[0]!.seat,
    cards: s.trick,
    winner: s.trick[w]!.seat,
    points: sumPoints(s.trick.map((t) => t.card)),
  };
  s.tricks.push(rec);
  s.trick = [];
  if (s.tricks.length === HAND_SIZE || decidedEarly(s, rec)) {
    s.phase = 'done';
    s.result = s.game!.kind === 'ramsch' ? ramschResult(s) : gameResult(s);
  }
}

/** Null: the declarer took a trick. Announced Schwarz: the defenders took one. */
function decidedEarly(s: HandState, last: TrickRecord): boolean {
  const g = s.game!;
  if (g.kind === 'null') return last.winner === s.declarer;
  if (g.kind === 'ramsch') return false;
  return s.config.announcedSchwarzEndsEarly && s.announcements.schwarz && last.winner !== s.declarer;
}

function gameResult(s: HandState): GameResult {
  const d = s.declarer!;
  const g = s.game!;
  const ann = s.announcements;
  const own = s.tricks.filter((t) => t.winner === d);
  const skatCards = s.skatTaken ? s.discarded! : s.initial.skat;
  const ownTrickPoints = own.reduce((n, t) => n + t.points, 0);
  const declarerPoints = ownTrickPoints + sumPoints(skatCards);
  const defenderPoints = s.tricks.reduce((n, t) => n + t.points, 0) - ownTrickPoints;
  const declarerTricks = own.length;
  const kontraFactor = (s.kontra !== null ? KONTRA_FACTOR : 1) * (s.re ? KONTRA_FACTOR : 1);

  let won: boolean;
  let mat = 0;
  let base: number;
  let multiplier = 1;
  let gameValue: number;
  let schneider = false;
  let schwarz = false;
  let overbid = false;

  if (g.kind === 'null') {
    won = declarerTricks === 0;
    base = gameValue = nullValue(ann);
  } else {
    mat = matadors([...s.initial.hands[d], ...s.initial.skat], g);
    base = baseValue(g);
    // after an early end the unplayed cards decide nothing, and the announced levels are counted anyway
    const complete = s.tricks.length === HAND_SIZE;
    schneider = complete && (declarerPoints >= SCHNEIDER_POINTS || declarerPoints <= TOTAL_POINTS - SCHNEIDER_POINTS);
    schwarz = complete && (declarerTricks === HAND_SIZE || declarerTricks === 0);
    won = declarerPoints >= WIN_POINTS;
    if (ann.schneider && declarerPoints < SCHNEIDER_POINTS) won = false;
    if (ann.schwarz && declarerTricks < HAND_SIZE) won = false;
    multiplier = Math.abs(mat) + 1 + levelsOf(ann, schneider, schwarz).length;
    gameValue = base * multiplier;
    if (gameValue < s.bid) {
      overbid = true;
      won = false;
      gameValue = Math.ceil(s.bid / base) * base;
    }
  }

  return {
    kind: 'game',
    declarer: d,
    game: g,
    announcements: { ...ann },
    bid: s.bid,
    won,
    declarerPoints,
    defenderPoints,
    declarerTricks,
    matadors: mat,
    schneider,
    schwarz,
    overbid,
    baseValue: base,
    multiplier,
    gameValue,
    kontra: s.kontra,
    re: s.re,
    bock: s.config.bock,
    finalValue: gameValue * kontraFactor * s.config.bock,
    sixtySixty: g.kind !== 'null' && s.tricks.length === HAND_SIZE && declarerPoints === TOTAL_POINTS / 2,
    tricksPlayed: s.tricks.length,
  };
}

function ramschResult(s: HandState): RamschResult {
  const points: [number, number, number] = [0, 0, 0];
  const tricks: [number, number, number] = [0, 0, 0];
  for (const t of s.tricks) {
    points[t.winner] += t.points;
    tricks[t.winner]++;
  }
  const skatTo = s.tricks.at(-1)!.winner;
  points[skatTo] += sumPoints(s.skat);
  const bock = s.config.bock;
  const durch = s.config.durchmarsch ? (SEATS.find((p) => tricks[p] === HAND_SIZE) ?? null) : null;
  if (durch !== null) {
    return {
      kind: 'ramsch',
      points,
      tricks,
      skatTo,
      losers: SEATS.filter((p) => p !== durch),
      jungfrau: 0,
      durchmarsch: durch,
      bock,
      loss: TOTAL_POINTS * bock,
    };
  }
  const max = Math.max(...points);
  const jungfrau = s.config.jungfrau ? tricks.filter((n) => n === 0).length : 0;
  return {
    kind: 'ramsch',
    points,
    tricks,
    skatTo,
    losers: SEATS.filter((p) => points[p] === max),
    jungfrau,
    durchmarsch: null,
    bock,
    loss: max * JUNGFRAU_FACTOR ** jungfrau * bock,
  };
}
