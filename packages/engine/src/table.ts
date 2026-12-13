import { type HandConfig, type HandResult, type Seat, DEFAULT_VARIANTS, PLAYERS, SEATS } from './hand.ts';

export interface BockTriggers {
  sixtySixty: boolean;
  kontraLost: boolean;
  value100: boolean;
}

export const SCORING_MODE_IDS = ['lossesOnly', 'opponentsPay'] as const;
export type ScoringModeId = (typeof SCORING_MODE_IDS)[number];

/** the members a table can be limited to: three play, the others sit out in turn */
export const MIN_SEATS = 3;
export const MAX_SEATS = 5;

/** a lost game costs the declarer twice its value */
export const LOST_FACTOR = 2;

export interface TableSettings {
  ramsch: boolean;
  /** absent on tables from before the option, which played with it */
  jungfrau?: boolean;
  /** absent on tables from before the option, which played with it */
  durchmarsch?: boolean;
  kontra: boolean;
  bock: boolean;
  bockTriggers: BockTriggers;
  scoringMode: ScoringModeId;
  /** most members the table takes; tables from before the limit have none */
  seats?: number;
}

export const DEFAULT_SETTINGS: TableSettings = {
  ramsch: true,
  jungfrau: true,
  durchmarsch: true,
  kontra: true,
  bock: true,
  bockTriggers: { sixtySixty: true, kontraLost: false, value100: false },
  scoringMode: 'lossesOnly',
  seats: 4,
};

/** The rules a table's next hand is played with; `bock` is the Bock factor for that hand. */
export function handConfigFor(settings: TableSettings, bock: number): HandConfig {
  return {
    ...DEFAULT_VARIANTS,
    kontra: settings.kontra,
    ramsch: settings.ramsch,
    jungfrau: settings.jungfrau !== false,
    durchmarsch: settings.durchmarsch !== false,
    bock,
  };
}

/** Member indices for one hand: players[0..2] = Vorhand, Mittelhand, Hinterhand. */
export function rotation(memberCount: number, dealer: number): { players: number[]; sittingOut: number[] } {
  if (memberCount < PLAYERS) throw new Error(`Need at least ${PLAYERS} members`);
  const at = (k: number) => (dealer + k) % memberCount;
  // with three members at(3) is the dealer, who then plays Hinterhand
  const players = [at(1), at(2), at(3)];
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

/** Index into the active members (in seat order) of the next dealer: the first one seated after the previous dealer. */
export function nextDealer(activeSeatOrders: readonly number[], previousSeatOrder: number | null): number {
  if (previousSeatOrder === null) return 0;
  const after = activeSeatOrders.findIndex((o) => o > previousSeatOrder);
  return after === -1 ? 0 : after;
}

export const BOCK_FACTOR = 2;

export function bockFactor(settings: TableSettings, bockRemaining: number): number {
  return settings.bock && bockRemaining > 0 ? BOCK_FACTOR : 1;
}

/** A hand uses up one Bock hand; a trigger adds a Bockrunde of one hand per member. Rounds queue up. */
export function bockRemainingAfter(bockRemaining: number, triggered: boolean, members: number): number {
  return Math.max(0, bockRemaining - 1) + (triggered ? members : 0);
}

export interface SeatDelta {
  seat: Seat;
  delta: number;
}

export interface ScoringMode {
  id: ScoringModeId;
  /** which totals are better; deltas are booked so that a higher delta is always better, so loss modes book negatives */
  direction: 'lower' | 'higher';
  score(r: HandResult): SeatDelta[];
}

export const lossesOnly: ScoringMode = {
  id: 'lossesOnly',
  direction: 'lower',
  score(r) {
    if (r.kind === 'game') return r.won ? [] : [{ seat: r.declarer, delta: -LOST_FACTOR * r.finalValue }];
    if (r.kind === 'ramsch') return r.losers.map((seat) => ({ seat, delta: -r.loss }));
    return [];
  },
};

export const opponentsPay: ScoringMode = {
  id: 'opponentsPay',
  direction: 'lower',
  score(r) {
    if (r.kind !== 'game' || !r.won) return lossesOnly.score(r);
    return SEATS.filter((seat) => seat !== r.declarer).map((seat) => ({ seat, delta: -r.finalValue }));
  },
};

export const SCORING_MODES: Record<ScoringModeId, ScoringMode> = { lossesOnly, opponentsPay };

/** Score changes keyed by user id; `players` are the user ids in seat order. */
export function deltasByUser(mode: ScoringModeId, r: HandResult, players: readonly number[]): Record<number, number> {
  const deltas: Record<number, number> = {};
  for (const { seat, delta } of SCORING_MODES[mode].score(r)) {
    const uid = players[seat]!;
    deltas[uid] = (deltas[uid] ?? 0) + delta;
  }
  return deltas;
}
