import type { BotLevel } from '@skat/api';
import { m } from '../paraglide/messages.js';

export const BOT_LEVEL_NAME: Record<BotLevel, () => string> = {
  beginner: m.bot_level_beginner,
  club: m.bot_level_club,
  strong: m.bot_level_strong,
};
