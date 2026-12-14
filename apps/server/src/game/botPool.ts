import { randomInt } from 'node:crypto';
import type { BotLevel } from '@skat/api';
import { Bot, type LevelId, type Observation } from '@skat/bot';
import type { Action } from '@skat/engine';

// every level offered to players must be one the bot package knows
const LEVEL: Record<BotLevel, LevelId> = { beginner: 'beginner', club: 'club', strong: 'strong' };

/** One bot per seat key (table and bot user); a bot keeps what it worked out during a hand, like its bid limit. */
export class BotPool {
  private bots = new Map<string, Bot>();

  think(key: string, level: BotLevel, obs: Observation): Action | null {
    let bot = this.bots.get(key);
    if (!bot) this.bots.set(key, (bot = new Bot(LEVEL[level], randomInt(2 ** 31))));
    return bot.act(obs);
  }

  /** drops the bots whose key starts with `prefix`, e.g. those of a closed table */
  forget(prefix: string) {
    for (const k of this.bots.keys()) if (k.startsWith(prefix)) this.bots.delete(k);
  }
}

export interface ThinkRequest {
  id: number;
  key: string;
  level: BotLevel;
  obs: Observation;
}
export type ToWorker = ThinkRequest | { forget: string };
export type FromWorker = { id: number; action: Action | null } | { id: number; error: string };
