import type { HandResult, Seat } from './hand.ts';

export interface BockTriggers {
  sixtySixty: boolean;
  kontraLost: boolean;
  value100: boolean;
}

export type ScoringModeId = 'lossesOnly' | 'opponentsPay';

export interface TableSettings {
  ramsch: boolean;
  kontra: boolean;
  bock: boolean;
  bockTriggers: BockTriggers;
  scoringMode: ScoringModeId;
  /** most members the table takes; tables from before the limit have none */
  seats?: number;
}

export const DEFAULT_SETTINGS: TableSettings = {
  ramsch: true,
  kontra: true,
  bock: true,
  bockTriggers: { sixtySixty: true, kontraLost: false, value100: false },
  scoringMode: 'lossesOnly',
  seats: 4,
};

/** Member indices for one hand: players[0..2] = Vorhand, Mittelhand, Hinterhand. */
export function rotation(memberCount: number, dealer: number): { players: number[]; sittingOut: number[] } {
  if (memberCount < 3) throw new Error('Need at least 3 members');
  const at = (k: number) => (dealer + k) % memberCount;
  const players = memberCount === 3 ? [at(1), at(2), at(0)] : [at(1), at(2), at(3)];
  const sittingOut = [...Array(memberCount).keys()].filter((i) => !players.includes(i));
  return { players, sittingOut };
}

export function bockTriggered(r: HandResult, settings: TableSettings): boolean {
  if (!settings.bock || r.kind !== 'game') return false;
  const t = settings.bockTriggers;
  return (
    (t.sixtySixty && r.sixtySixty) ||
    (t.kontraLost && r.kontra !== null && !r.won) ||
    (t.value100 && r.gameValue >= 100)
  );
}

export interface SeatDelta {
  seat: Seat;
  delta: number;
}

export interface ScoringMode {
  id: ScoringModeId;
  name: string;
  score(r: HandResult): SeatDelta[];
}

export const lossesOnly: ScoringMode = {
  id: 'lossesOnly',
  name: 'Verlustpunkte',
  score(r) {
    if (r.kind === 'game') return r.won ? [] : [{ seat: r.declarer, delta: -2 * r.finalValue }];
    if (r.kind === 'ramsch') return r.losers.map((seat) => ({ seat, delta: -r.loss }));
    return [];
  },
};

export const opponentsPay: ScoringMode = {
  id: 'opponentsPay',
  name: 'Gegner zahlen',
  score(r) {
    if (r.kind !== 'game') return lossesOnly.score(r);
    if (!r.won) return [{ seat: r.declarer, delta: -2 * r.finalValue }];
    return ([0, 1, 2] as Seat[]).filter((seat) => seat !== r.declarer).map((seat) => ({ seat, delta: -r.finalValue }));
  },
};

export const SCORING_MODES: Record<ScoringModeId, ScoringMode> = { lossesOnly, opponentsPay };
