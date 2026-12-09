import type { ScoringModeId } from '@skat/engine';
import { m } from '../paraglide/messages.js';

const NAME: Record<ScoringModeId, () => string> = {
  lossesOnly: m.scoring_losses_only,
  opponentsPay: m.scoring_opponents_pay,
};

export const scoringName = (id: ScoringModeId) => NAME[id]();

// the engine books losses as negative deltas; the Liste shows them as positive Verlustpunkte
export const lossPoints = (delta: number) => -delta || 0;
/** place for a total among all totals: fewer Verlustpunkte is better in every scoring mode, ties share a place */
export const placeIn = (deltas: readonly number[], mine: number) =>
  1 + deltas.filter((d) => lossPoints(d) < lossPoints(mine)).length;
export const lossEntry = (delta: number) => `+${lossPoints(delta)}`;
