import { type Card, type Deal, deal, fullDeck } from '../../packages/engine/src/index.ts';

/**
 * Scripted deals for E2E tables. A table named `e2e:<scenario> …` gets the scenario's deals, one per hand
 * (later hands fall back to fixed seeds), so every test is reproducible and tests can run in parallel.
 */
export type SeatName = 'forehand' | 'middlehand' | 'rearhand';
type DealSpec = Partial<Record<SeatName | 'skat', Card[]>>;

const SEAT_NAMES: SeatName[] = ['forehand', 'middlehand', 'rearhand'];

/** Hands that aren't given are filled with the remaining cards in deck order. */
export function dealOf(spec: DealSpec): Deal {
  const given = Object.values(spec).flat();
  const rest = fullDeck().filter((c) => !given.includes(c));
  const take = (n: number, cards?: Card[]) => cards ?? rest.splice(0, n);
  const skat = take(2, spec.skat);
  return { hands: SEAT_NAMES.map((n) => take(10, spec[n])) as Deal['hands'], skat: skat as Deal['skat'] };
}

const FOUR_JACKS_AND_CLUBS: Card[] = ['CJ', 'SJ', 'HJ', 'DJ', 'CA', 'C10', 'CK', 'CQ', 'C9', 'C8'];
/** Null: never takes a trick, whatever anyone plays */
const ALL_LOW: Card[] = ['C7', 'C8', 'C9', 'S7', 'S8', 'S9', 'H7', 'H8', 'D7', 'D8'];
/** Null: loses the first trick when it leads the Ace */
const NULL_LOSER: Card[] = ['CA', 'C7', 'S7', 'S8', 'S9', 'H7', 'H8', 'H9', 'D7', 'D8'];

export const SCENARIOS: Record<string, DealSpec[]> = {
  kreuz: [
    {
      forehand: ['CJ', 'SJ', 'CA', 'C10', 'CK', 'CQ', 'C9', 'SA', 'S10', 'HA'],
      middlehand: ['HJ', 'C8', 'SK', 'SQ', 'S9', 'H10', 'HK', 'DA', 'D10', 'D9'],
      rearhand: ['DJ', 'C7', 'S8', 'S7', 'HQ', 'H9', 'H8', 'H7', 'DK', 'DQ'],
      skat: ['D7', 'D8'],
    },
  ],
  grandhand: [{ forehand: [...FOUR_JACKS_AND_CLUBS.slice(0, 7), 'SA', 'S10', 'HA'], skat: ['S7', 'H7'] }],
  grandouvert: [{ forehand: FOUR_JACKS_AND_CLUBS, skat: ['S7', 'H7'] }],
  schneider: [{ forehand: FOUR_JACKS_AND_CLUBS, skat: ['S7', 'H7'] }],
  schwarzmissed: [{ forehand: [...FOUR_JACKS_AND_CLUBS.slice(0, 9), 'H7'] }],
  nulllost: [{ forehand: NULL_LOSER, skat: ['D9', 'DQ'] }],
  nullouvert: [{ forehand: ALL_LOW, skat: ['H10', 'D10'] }],
  nullouvertlost: [{ forehand: [...ALL_LOW.slice(0, 9), 'DA'], skat: ['H10', 'D10'] }],
  overbid: [{ forehand: ['CJ', 'C7', 'S7', 'S8', 'H7', 'H8', 'D7', 'D8', 'S9', 'H9'], skat: ['C8', 'C9'] }],
  ramsch: [{ forehand: FOUR_JACKS_AND_CLUBS }],
  illegal: [
    {
      forehand: ['CJ', 'S7', 'S8', 'S9', 'SQ', 'SK', 'S10', 'SA', 'H7', 'H8'],
      middlehand: ['C7', 'C8', 'H9', 'HQ', 'HK', 'H10', 'HA', 'D7', 'D8', 'D9'],
      skat: ['SJ', 'HJ'],
    },
  ],
  // three quick lost Null games, each declared by that hand's forehand
  liste: [
    { forehand: NULL_LOSER, skat: ['D9', 'DQ'] },
    { forehand: NULL_LOSER, skat: ['D9', 'DQ'] },
    { forehand: NULL_LOSER, skat: ['D9', 'DQ'] },
  ],
};

export function scriptedDeal(tableName: string, handNo: number): { deal: Deal; seed: number } | null {
  const key = /^e2e:(\S+)/.exec(tableName)?.[1];
  if (!key) return null;
  const spec = SCENARIOS[key]?.[handNo - 1];
  return spec ? { deal: dealOf(spec), seed: 0 } : { deal: deal(1000 + handNo), seed: 1000 + handNo };
}

export const dealFor = (scenario: string, handNo = 1) => dealOf(SCENARIOS[scenario]![handNo - 1]!);
