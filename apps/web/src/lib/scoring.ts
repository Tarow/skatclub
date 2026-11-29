import type { ScoringModeId } from '@skat/engine';
import { m } from '../paraglide/messages.js';

const NAME: Record<ScoringModeId, () => string> = {
  lossesOnly: m.scoring_losses_only,
  opponentsPay: m.scoring_opponents_pay,
};

export const scoringName = (id: ScoringModeId) => NAME[id]();
