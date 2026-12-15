import {
  type Action,
  type Card,
  type GameType,
  type HandConfig,
  type HandState,
  type Seat,
  type SeatView,
  type TrickRecord,
  BID_VALUES,
  SEATS,
  SUITS,
  nullValue,
  seatView,
} from '@skat/engine';

/**
 * Everything one seat may know about a running hand. Bots decide from this only, never from `HandState`.
 * Beyond the seat's view it holds what a careful player remembers: the own Skat and discard, and every trick.
 */
export interface Observation extends SeatView {
  seat: Seat;
  config: HandConfig;
  /** the Skat the declarer picked up, known to the declarer only */
  skat: Card[] | null;
  /** the declarer's discard, known to the declarer only */
  discarded: Card[] | null;
  tricks: TrickRecord[];
}

export function observe(s: HandState, seat: Seat): Observation {
  const isDeclarer = seat === s.declarer;
  return structuredClone({
    ...seatView(s, seat),
    seat,
    config: s.config,
    skat: isDeclarer && s.skatTaken ? s.initial.skat : null,
    discarded: isDeclarer ? s.discarded : null,
    tricks: s.tricks,
  });
}

export const nextBid = (o: Observation): number | undefined => BID_VALUES.find((v) => v > o.bidding.value);

/** The cards a seat has played so far, in order. */
export function playedBy(o: Observation, seat: Seat): Card[] {
  return [...o.tricks.flatMap((t) => t.cards), ...o.trick].filter((c) => c.seat === seat).map((c) => c.card);
}

export const allPlayed = (o: Observation): Card[] =>
  [...o.tricks.flatMap((t) => t.cards), ...o.trick].map((c) => c.card);

/** the games a declarer may announce */
export const DECLARABLE: GameType[] = [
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
