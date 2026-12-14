import {
  type Action,
  type Announcements,
  type Bidding,
  type Card,
  type GameType,
  type HandConfig,
  type HandState,
  type Phase,
  type Seat,
  type TrickRecord,
  BID_VALUES,
  SEATS,
  SUITS,
  canKontra,
  canRe,
  legalMoves,
  nullValue,
  toAct,
} from '@skat/engine';

/** Everything one seat may know about a running hand. Bots decide from this only, never from `HandState`. */
export interface Observation {
  seat: Seat;
  config: HandConfig;
  phase: Phase;
  hand: Card[];
  bidding: Bidding;
  bidLog: { seat: Seat; action: Action }[];
  declarer: Seat | null;
  bid: number;
  skatTaken: boolean | null;
  /** the Skat the declarer picked up, known to the declarer only */
  skat: Card[] | null;
  /** the declarer's discard, known to the declarer only */
  discarded: Card[] | null;
  game: GameType | null;
  announcements: Announcements;
  kontra: Seat | null;
  re: boolean;
  tricks: TrickRecord[];
  trick: { seat: Seat; card: Card }[];
  /** the declarer's remaining cards in an Ouvert game */
  ouvert: Card[] | null;
  handCounts: [number, number, number];
  toAct: Seat | null;
  legal: Card[];
  canKontra: boolean;
  canRe: boolean;
}

export function observe(s: HandState, seat: Seat): Observation {
  const isDeclarer = seat === s.declarer;
  return structuredClone({
    seat,
    config: s.config,
    phase: s.phase,
    hand: s.hands[seat],
    bidding: s.bidding,
    bidLog: s.log
      .filter((l) => l.action.type === 'bid' || l.action.type === 'hold' || l.action.type === 'pass')
      .map(({ seat, action }) => ({ seat, action })),
    declarer: s.declarer,
    bid: s.bid,
    skatTaken: s.skatTaken,
    skat: isDeclarer && s.skatTaken ? s.initial.skat : null,
    discarded: isDeclarer ? s.discarded : null,
    game: s.phase === 'playing' || s.phase === 'done' ? s.game : null,
    announcements: s.announcements,
    kontra: s.kontra,
    re: s.re,
    tricks: s.tricks,
    trick: s.trick,
    ouvert: s.announcements.ouvert && s.phase === 'playing' && s.declarer !== null ? s.hands[s.declarer] : null,
    handCounts: [s.hands[0].length, s.hands[1].length, s.hands[2].length],
    toAct: toAct(s),
    legal: legalMoves(s, seat),
    canKontra: canKontra(s, seat),
    canRe: canRe(s, seat),
  });
}

export const nextBid = (o: Observation): number | undefined => BID_VALUES.find((v) => v > o.bidding.value);

/** The cards a seat has played so far, in order. */
export function playedBy(o: Observation, seat: Seat): Card[] {
  return [...o.tricks.flatMap((t) => t.cards), ...o.trick].filter((c) => c.seat === seat).map((c) => c.card);
}

export const allPlayed = (o: Observation): Card[] =>
  [...o.tricks.flatMap((t) => t.cards), ...o.trick].map((c) => c.card);

const DECLARABLE: GameType[] = [
  { kind: 'grand' },
  ...SUITS.map((trump) => ({ kind: 'suit', trump }) as const),
  { kind: 'null' },
];

function pairs<T>(xs: readonly T[]): [T, T][] {
  return xs.flatMap((a, i) => xs.slice(i + 1).map((b) => [a, b] as [T, T]));
}

/** Every action the engine would accept from this seat right now, Kontra/Re included. */
export function legalActions(o: Observation): Action[] {
  const out: Action[] = [];
  if (o.canKontra) out.push({ type: 'kontra' });
  if (o.canRe) out.push({ type: 're' });
  if (o.toAct !== o.seat) return out;
  switch (o.phase) {
    case 'bidding': {
      out.push({ type: 'pass' });
      if (o.bidding.awaiting === 'listener') out.push({ type: 'hold' });
      else {
        const next = nextBid(o);
        if (next !== undefined) out.push({ type: 'bid', value: next });
      }
      break;
    }
    case 'skat':
      out.push({ type: 'takeSkat' }, { type: 'playHand' });
      break;
    case 'declaring': {
      const hand = !o.skatTaken;
      const discards: (Card[] | undefined)[] = hand ? [undefined] : pairs(o.hand);
      for (const game of DECLARABLE) {
        const anns: Partial<Record<'schneider' | 'schwarz' | 'ouvert', boolean>>[] =
          game.kind === 'null'
            ? [{}, { ouvert: true }]
            : hand
              ? [{}, { schneider: true }, { schwarz: true }, { ouvert: true }]
              : [{}];
        for (const ann of anns) {
          if (
            game.kind === 'null' &&
            nullValue({ hand, schneider: false, schwarz: false, ouvert: !!ann.ouvert }) < o.bid
          )
            continue;
          for (const discard of discards) out.push({ type: 'declare', game, discard, ...ann });
        }
      }
      break;
    }
    case 'playing':
      for (const card of o.legal) out.push({ type: 'play', card });
      break;
    case 'done':
      break;
  }
  return out;
}

export const otherSeats = (seat: Seat): Seat[] => SEATS.filter((s) => s !== seat);
