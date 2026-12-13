import { type ScoringModeId, SCORING_MODES, SCORING_MODE_IDS } from '@skat/engine';
import { m } from '../paraglide/messages.js';
import { numFmt } from './format';

export type Direction = (typeof SCORING_MODES)[ScoringModeId]['direction'];

const NAME: Record<ScoringModeId, () => string> = {
  lossesOnly: m.scoring_losses_only,
  opponentsPay: m.scoring_opponents_pay,
  seegerFabian: m.scoring_seeger_fabian,
};

export const scoringName = (id: ScoringModeId) => NAME[id]();

const DESCRIPTION: Record<ScoringModeId, () => string> = {
  lossesOnly: m.scoring_losses_only_desc,
  opponentsPay: m.scoring_opponents_pay_desc,
  seegerFabian: m.scoring_seeger_fabian_desc,
};

/** one line on how the scoring mode counts, for picking it */
export const scoringDescription = (id: ScoringModeId) => DESCRIPTION[id]();
export const directionHint = (direction: Direction) => (direction === 'lower' ? m.st_lower() : m.st_higher());

/**
 * A scoring mode's line colour in the own stats. It belongs to the scoring mode, never to its rank, so a filter never repaints
 * the others; check a new colour against the existing ones for colour-blind separation before adding it.
 */
const COLOR: Record<ScoringModeId, string> = {
  lossesOnly: 'var(--mode-1)',
  opponentsPay: 'var(--mode-2)',
  seegerFabian: 'var(--mode-3)',
};

export const scoringColor = (id: ScoringModeId) => COLOR[id];
export const scoringDirection = (id: ScoringModeId): Direction => SCORING_MODES[id].direction;
export const scoringOrder = (id: ScoringModeId) => SCORING_MODE_IDS.indexOf(id);

// the engine books losses as negative deltas; the score sheet shows them as positive loss points
export const lossPoints = (delta: number) => -delta || 0;
/** place for a total among all totals: a higher delta is better in every scoring mode, ties share a place */
export const placeIn = (deltas: readonly number[], mine: number) => 1 + deltas.filter((d) => d > mine).length;

const signed = (n: number) => `${n > 0 ? '+' : n < 0 ? '−' : ''}${numFmt().format(Math.abs(n))}`;

/** a total as its scoring mode counts it: loss points without a sign, plus points with one ("+620", "−80", "0") */
export function scoreText(direction: Direction, delta: number): string {
  const n = Math.round(delta);
  return direction === 'lower' ? numFmt().format(lossPoints(n)) : signed(n);
}

/** one hand's entry on the score sheet: loss points are added up ("+48"), plus points go either way ("+98", "−146") */
export const entryText = (direction: Direction, delta: number) =>
  direction === 'lower' ? `+${numFmt().format(lossPoints(delta))}` : signed(delta);
