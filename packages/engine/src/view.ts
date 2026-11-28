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

export interface HandView {
  phase: Phase;
  you: Seat | null;
  hand: Card[];
  handCounts: [number, number, number];
  skat: Card[] | null;
  bidding: Bidding;
  bidLog: { seat: Seat; action: Action }[];
  declarer: Seat | null;
  bid: number;
  skatTaken: boolean | null;
  game: GameType | null;
  announcements: Announcements;
  kontra: Seat | null;
  re: boolean;
  trick: { seat: Seat; card: Card }[];
  lastTrick: TrickRecord | null;
  tricksWon: [number, number, number];
  toAct: Seat | null;
  legal: Card[];
  canKontra: boolean;
  canRe: boolean;
  ouvert: Card[] | null;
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
    phase: s.phase,
    you,
    hand: you === null ? [] : s.hands[you],
    handCounts: [s.hands[0].length, s.hands[1].length, s.hands[2].length],
    skat: done ? s.initial.skat : isDeclarer && s.phase === 'declaring' && s.skatTaken ? s.initial.skat : null,
    bidding: s.bidding,
    bidLog: s.log
      .filter((l) => ['bid', 'hold', 'pass'].includes(l.action.type))
      .map(({ seat, action }) => ({ seat, action })),
    declarer: s.declarer,
    bid: s.bid,
    skatTaken: s.skatTaken,
    game: s.phase === 'playing' || done ? s.game : null,
    announcements: s.announcements,
    kontra: s.kontra,
    re: s.re,
    trick: s.trick,
    lastTrick: s.tricks.at(-1) ?? null,
    tricksWon,
    toAct: toAct(s),
    legal: you === null ? [] : legalMoves(s, you),
    canKontra: you !== null && canKontra(s, you),
    canRe: you !== null && canRe(s, you),
    ouvert: s.announcements.ouvert && s.phase === 'playing' && s.declarer !== null ? s.hands[s.declarer] : null,
    result: s.result,
    reveal: done
      ? { hands: s.initial.hands, skat: s.initial.skat, discarded: s.discarded, tricks: s.tricks }
      : null,
  };
}
