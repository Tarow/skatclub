import { type ScoringModeId, SCORING_MODES, SCORING_MODE_IDS } from '@skat/engine';
import { m } from '../paraglide/messages.js';
import { numFmt } from './format';

export type Direction = (typeof SCORING_MODES)[ScoringModeId]['direction'];

const NAME: Record<ScoringModeId, () => string> = {
  lossesOnly: m.scoring_losses_only,
  opponentsPay: m.scoring_opponents_pay,
};

export const scoringName = (id: ScoringModeId) => NAME[id]();

/**
 * A scoring mode's line colour in the own stats. It belongs to the scoring mode, never to its rank, so a filter never repaints
 * the others; check a new colour against the existing ones for colour-blind separation before adding it.
 */
const COLOR: Record<ScoringModeId, string> = {
  lossesOnly: 'var(--mode-1)',
  opponentsPay: 'var(--mode-2)',
};

export const scoringColor = (id: ScoringModeId) => COLOR[id];
export const scoringDirection = (id: ScoringModeId): Direction => SCORING_MODES[id].direction;
export const scoringOrder = (id: ScoringModeId) => SCORING_MODE_IDS.indexOf(id);

// the engine books losses as negative deltas; the score sheet shows them as positive loss points
export const lossPoints = (delta: number) => -delta || 0;
/** place for a total among all totals: fewer loss points is better in every scoring mode, ties share a place */
export const placeIn = (deltas: readonly number[], mine: number) =>
  1 + deltas.filter((d) => lossPoints(d) < lossPoints(mine)).length;
export const lossEntry = (delta: number) => `+${lossPoints(delta)}`;

/** a total as its scoring mode counts it: loss points without a sign, plus points with one ("+620", "−80", "0") */
export function scoreText(direction: Direction, delta: number): string {
  const n = Math.round(delta);
  if (direction === 'lower') return numFmt().format(lossPoints(n));
  return `${n > 0 ? '+' : n < 0 ? '−' : ''}${numFmt().format(Math.abs(n))}`;
}
