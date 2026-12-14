import { describe, expect, it } from 'vitest';
import { type HandConfig, DEFAULT_VARIANTS, newHand } from '@skat/engine';
import { Bot, LEVEL_IDS, LEVELS } from '../src/index.ts';
import { playOut } from './support/playOut.ts';

const config = (seed: number): HandConfig => ({
  ...DEFAULT_VARIANTS,
  kontra: true,
  ramsch: seed % 2 === 0,
  jungfrau: true,
  durchmarsch: true,
  kontraInNull: seed % 3 === 0,
  kontraUntil: seed % 4 === 0 ? 'ownFirstCard' : 'firstCard',
  reUntil: seed % 5 === 0 ? 'ownSecondCard' : 'firstCard',
  bock: 1,
});

describe('bots', () => {
  for (const id of LEVEL_IDS) {
    // the searching levels with small budgets: same code paths, a fraction of the time
    const level = LEVELS[id].playWorlds ? { ...LEVELS[id], nodes: { play: 20_000, game: 60_000 } } : LEVELS[id];
    const hands = LEVELS[id].playWorlds ? 6 : 200;
    it(`${id} plays complete legal hands`, { timeout: 30_000 }, () => {
      for (let seed = 1; seed <= hands; seed++) {
        const bots = [0, 1, 2].map((i) => new Bot(level, seed * 3 + i)) as [Bot, Bot, Bot];
        expect(playOut(newHand(seed, config(seed), 0), bots).phase).toBe('done');
      }
    });
  }
});
