import type { Card } from './cards.ts';
import {
  type Action,
  type Bidding,
  type HandResult,
  type HandState,
  type Phase,
  type Seat,
  type TrickRecord,
  canKontra,
  canRe,
  legalMoves,
  toAct,
} from './hand.ts';
import type { Announcements, GameType } from './rules.ts';

/**
 * What a seat may know about a running hand; `null` is a spectator. The one place that decides visibility: the
 * players' view and the bots' observation both build on it and only add what they need.
 */
export interface SeatView {
  phase: Phase;
  hand: Card[];
  handCounts: [number, number, number];
  bidding: Bidding;
  bidLog: { seat: Seat; action: Action }[];
  declarer: Seat | null;
  bid: number;
  skatTaken: boolean | null;
  /** hidden until the game is declared */
  game: GameType | null;
  announcements: Announcements;
  kontra: Seat | null;
  re: boolean;
  trick: { seat: Seat; card: Card }[];
  toAct: Seat | null;
  legal: Card[];
  canKontra: boolean;
  canRe: boolean;
  /** the declarer's remaining cards in an Ouvert game */
  ouvert: Card[] | null;
}

export function seatView(s: HandState, seat: Seat | null): SeatView {
  return {
    phase: s.phase,
    hand: seat === null ? [] : s.hands[seat],
    handCounts: [s.hands[0].length, s.hands[1].length, s.hands[2].length],
    bidding: s.bidding,
    bidLog: s.log
      .filter((l) => l.action.type === 'bid' || l.action.type === 'hold' || l.action.type === 'pass')
      .map(({ seat, action }) => ({ seat, action })),
    declarer: s.declarer,
    bid: s.bid,
    skatTaken: s.skatTaken,
    game: s.phase === 'playing' || s.phase === 'done' ? s.game : null,
    announcements: s.announcements,
    kontra: s.kontra,
    re: s.re,
    trick: s.trick,
    toAct: toAct(s),
    legal: seat === null ? [] : legalMoves(s, seat),
    canKontra: seat !== null && canKontra(s, seat),
    canRe: seat !== null && canRe(s, seat),
    ouvert: s.announcements.ouvert && s.phase === 'playing' && s.declarer !== null ? s.hands[s.declarer] : null,
  };
}

/** What the web app shows a player or spectator. */
export interface HandView extends SeatView {
  you: Seat | null;
  /** the declarer sees the Skat while discarding; everyone once the hand is over */
  skat: Card[] | null;
  lastTrick: TrickRecord | null;
  tricksWon: [number, number, number];
  result: HandResult | null;
  /** full information once the hand is over */
  reveal: { hands: Card[][]; skat: Card[]; discarded: Card[] | null; tricks: TrickRecord[] } | null;
}

export function handView(s: HandState, you: Seat | null): HandView {
  const tricksWon: [number, number, number] = [0, 0, 0];
  for (const t of s.tricks) tricksWon[t.winner]++;
  const done = s.phase === 'done';
  const isDeclarer = you !== null && you === s.declarer;
  return {
    ...seatView(s, you),
    you,
    skat: done || (isDeclarer && s.phase === 'declaring' && s.skatTaken) ? s.initial.skat : null,
    lastTrick: s.tricks.at(-1) ?? null,
    tricksWon,
    result: s.result,
    reveal: done ? { hands: s.initial.hands, skat: s.initial.skat, discarded: s.discarded, tricks: s.tricks } : null,
  };
}
