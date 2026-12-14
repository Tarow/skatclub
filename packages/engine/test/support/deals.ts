import { type Card, type Deal, HAND_SIZE, SKAT_SIZE, dealFrom, fullDeck } from '../../src/cards.ts';
import type { Seat } from '../../src/hand.ts';

export type SeatName = 'forehand' | 'middlehand' | 'rearhand';
export const SEAT: Record<SeatName, Seat> = { forehand: 0, middlehand: 1, rearhand: 2 };
export const SEAT_NAMES: readonly SeatName[] = ['forehand', 'middlehand', 'rearhand'];

export type DealSpec = Partial<Record<SeatName | 'skat', Card[]>>;

/** Completes a partial deal: hands that aren't given are filled with the remaining cards in deck order. */
export function dealOf(spec: DealSpec): Deal {
  const given = Object.values(spec).flat();
  const rest = fullDeck().filter((c) => !given.includes(c));
  const take = (n: number, cards?: Card[]) => cards ?? rest.splice(0, n);
  const skat = take(SKAT_SIZE, spec.skat);
  return dealFrom(
    SEAT_NAMES.map((n) => take(HAND_SIZE, spec[n])),
    skat,
  );
}
