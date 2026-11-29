import { type Card, type Deal, deal, sumPoints } from './cards.ts';
import {
  type Announcements,
  type GameType,
  BID_VALUES,
  baseValue,
  legalCards,
  matadors,
  nullValue,
  trickWinner,
} from './rules.ts';

/** 0 = Vorhand, 1 = Mittelhand, 2 = Hinterhand */
export type Seat = 0 | 1 | 2;
export const SEATS: readonly Seat[] = [0, 1, 2];

export interface HandConfig {
  kontra: boolean;
  ramsch: boolean;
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

export class RuleError extends Error {}

const NO_ANN: Announcements = { hand: false, schneider: false, schwarz: false, ouvert: false };

export function newHand(seed: number, config: HandConfig, at = Date.now()): HandState {
  const d = deal(seed);
  return {
    seed,
    config,
    initial: { hands: [[...d.hands[0]], [...d.hands[1]], [...d.hands[2]]], skat: [...d.skat] },
    hands: d.hands,
    skat: [...d.skat],
    phase: 'bidding',
    bidding: { step: 1, bidder: 1, listener: 0, awaiting: 'bidder', value: 0 },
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

export function cardsPlayed(s: HandState): number {
  return s.tricks.length * 3 + s.trick.length;
}

export function playLeader(s: HandState): Seat {
  return s.tricks.length ? s.tricks[s.tricks.length - 1]!.winner : 0;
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
      return (((playLeader(s) as number) + s.trick.length) % 3) as Seat;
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
  return (
    s.config.kontra &&
    s.phase === 'playing' &&
    s.declarer !== null &&
    seat !== s.declarer &&
    s.kontra === null &&
    playedBy(s, seat) === 0
  );
}

export function canRe(s: HandState, seat: Seat): boolean {
  if (s.phase !== 'playing' || seat !== s.declarer || s.kontra === null || s.re) return false;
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

function fail(msg: string): never {
  throw new RuleError(msg);
}

/** Applies an action, returning a new state. Throws RuleError on illegal actions. */
export function apply(prev: HandState, seat: Seat, action: Action, at = Date.now()): HandState {
  const s: HandState = structuredClone(prev);
  if (action.type === 'kontra') {
    if (!canKontra(s, seat)) fail('Kontra ist jetzt nicht erlaubt');
    s.kontra = seat;
    s.kontraAtCard = cardsPlayed(s);
  } else if (action.type === 're') {
    if (!canRe(s, seat)) fail('Re ist jetzt nicht erlaubt');
    s.re = true;
  } else {
    if (toAct(s) !== seat) fail('Du bist nicht dran');
    switch (s.phase) {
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
      default:
        fail('Das Spiel ist vorbei');
    }
  }
  s.log.push({ seat, action, at });
  if (s.phase === 'done') s.endedAt = at;
  return s;
}

function doBidding(s: HandState, seat: Seat, a: Action) {
  const b = s.bidding;
  const asBidder = b.awaiting === 'bidder';
  if (a.type === 'bid') {
    if (!asBidder) fail('Du musst halten oder passen');
    if (!BID_VALUES.includes(a.value) || a.value <= b.value) fail('Ungültiger Reizwert');
    b.value = a.value;
    if (b.step === 3) return becomeDeclarer(s, seat);
    b.awaiting = 'listener';
  } else if (a.type === 'hold') {
    if (asBidder) fail('Du musst reizen oder passen');
    b.awaiting = 'bidder';
  } else if (a.type === 'pass') {
    if (b.step === 3) return allPassed(s);
    const survivor = asBidder ? b.listener! : b.bidder;
    if (b.step === 1) {
      Object.assign(b, { step: 2, bidder: 2, listener: survivor, awaiting: 'bidder' });
    } else if (b.value > 0) {
      becomeDeclarer(s, survivor);
    } else {
      Object.assign(b, { step: 3, bidder: survivor, listener: null, awaiting: 'bidder' });
    }
  } else {
    fail('Es wird noch gereizt');
  }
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
  const d = s.declarer!;
  if (a.type === 'takeSkat') {
    s.skatTaken = true;
    s.hands[d].push(...s.skat);
    s.skat = [];
    s.phase = 'declaring';
  } else if (a.type === 'playHand') {
    s.skatTaken = false;
    s.announcements.hand = true;
    s.phase = 'declaring';
  } else {
    fail('Nimm den Skat oder spiel Hand');
  }
}

function doDeclare(s: HandState, a: Action) {
  if (a.type !== 'declare') fail('Sag ein Spiel an');
  const d = s.declarer!;
  const g = a.game;
  if (g.kind === 'ramsch') fail('Ungültiges Spiel');
  const hand = s.announcements.hand;
  const ann: Announcements = {
    hand,
    schneider: !!(a.schneider || a.schwarz || a.ouvert),
    schwarz: !!(a.schwarz || a.ouvert),
    ouvert: !!a.ouvert,
  };
  if (g.kind === 'null') {
    ann.schneider = ann.schwarz = false;
    if (nullValue(ann) < s.bid) fail('Der Nullwert liegt unter deinem Reizwert');
  } else if ((ann.schneider || ann.ouvert) && !hand) {
    fail('Schneider, Schwarz und Ouvert gehen nur im Handspiel');
  }
  if (s.skatTaken) {
    const dis = a.discard ?? [];
    if (dis.length !== 2 || dis[0] === dis[1] || !dis.every((c) => s.hands[d].includes(c)))
      fail('Drück genau zwei deiner Karten');
    s.hands[d] = s.hands[d].filter((c) => !dis.includes(c));
    s.discarded = [...dis];
  } else if (a.discard?.length) {
    fail('Im Handspiel wird nicht gedrückt');
  }
  s.game = g;
  s.announcements = ann;
  s.phase = 'playing';
}

function doPlay(s: HandState, seat: Seat, a: Action) {
  if (a.type !== 'play') fail('Spiel eine Karte aus');
  if (!legalMoves(s, seat).includes(a.card)) fail('Diese Karte darfst du nicht spielen');
  s.hands[seat] = s.hands[seat].filter((c) => c !== a.card);
  s.trick.push({ seat, card: a.card });
  if (s.trick.length < 3) return;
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
  const nullLost = s.game!.kind === 'null' && rec.winner === s.declarer;
  if (s.tricks.length === 10 || nullLost) {
    s.phase = 'done';
    s.result = s.game!.kind === 'ramsch' ? ramschResult(s) : gameResult(s);
  }
}

function gameResult(s: HandState): GameResult {
  const d = s.declarer!;
  const g = s.game!;
  const ann = s.announcements;
  const own = s.tricks.filter((t) => t.winner === d);
  const skatCards = s.skatTaken ? s.discarded! : s.initial.skat;
  const declarerPoints = own.reduce((n, t) => n + t.points, 0) + sumPoints(skatCards);
  const played = s.tricks.reduce((n, t) => n + t.points, 0);
  const defenderPoints = played + sumPoints(skatCards) - declarerPoints;
  const declarerTricks = own.length;
  const kontraFactor = (s.kontra !== null ? 2 : 1) * (s.re ? 2 : 1);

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
    schneider = declarerPoints >= 90 || declarerPoints <= 30;
    schwarz = declarerTricks === 10 || declarerTricks === 0;
    won = declarerPoints >= 61;
    if (ann.schneider && declarerPoints < 90) won = false;
    if (ann.schwarz && declarerTricks < 10) won = false;
    multiplier =
      Math.abs(mat) +
      1 +
      [ann.hand, schneider || ann.schneider, ann.schneider, schwarz || ann.schwarz, ann.schwarz, ann.ouvert].filter(
        Boolean,
      ).length;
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
    sixtySixty: g.kind !== 'null' && declarerPoints === 60,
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
  const skatTo = s.tricks[9]!.winner;
  points[skatTo] += sumPoints(s.skat);
  const bock = s.config.bock;
  const durch = SEATS.find((p) => tricks[p] === 10) ?? null;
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
      loss: 120 * bock,
    };
  }
  const max = Math.max(...points);
  const jungfrau = tricks.filter((n) => n === 0).length;
  return {
    kind: 'ramsch',
    points,
    tricks,
    skatTo,
    losers: SEATS.filter((p) => points[p] === max),
    jungfrau,
    durchmarsch: null,
    bock,
    loss: max * 2 ** jungfrau * bock,
  };
}
