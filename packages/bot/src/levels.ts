/** Every knob that sets a bot's strength. */
export interface LevelConfig {
  /** uniformly random legal moves with random bid limits: a floor to measure against */
  random: boolean;
  /** sampled worlds per card decision; 0 plays by simple rules */
  playWorlds: number;
  /** sampled worlds per game option when bidding and declaring; 0 estimates by rules of thumb */
  gameWorlds: number;
  /**
   * search nodes one card decision (`play`) or one bidding, declaring, Kontra or Re decision (`game`) may spend;
   * past it the worlds solved so far decide, or rules of thumb if there are none
   */
  nodes: { play: number; game: number };
  /** minimum estimated chance to win a game the bot bids for or declares */
  bidThreshold: number;
  /** chance of playing a random legal card instead of the chosen one */
  blunder: number;
  /** softmax temperature over card scores (in games won); 0 always plays the best card */
  temperature: number;
  /** read opponents' bids and the declared game when guessing hidden cards */
  inference: boolean;
  /** a defender says Kontra when the declarer's estimated chance is below this; 0 never */
  kontraBelow: number;
  /** the declarer says Re when the own estimated chance is above this; 1 or more never */
  reAbove: number;
}

export const LEVEL_IDS = ['random', 'beginner', 'club', 'strong'] as const;
export type LevelId = (typeof LEVEL_IDS)[number];

const BASE: LevelConfig = {
  random: false,
  playWorlds: 0,
  gameWorlds: 0,
  bidThreshold: 0.55,
  blunder: 0,
  temperature: 0,
  nodes: { play: 0, game: 0 },
  inference: false,
  kontraBelow: 0,
  reAbove: 1,
};

// Double-dummy estimates assume perfect defence, so they run well below real win rates: the searching levels bid
// from a lower estimate, and Kontra/Re need extreme ones. Thresholds were tuned with tools/arena.
export const LEVELS: Record<LevelId, LevelConfig> = {
  random: { ...BASE, random: true },
  beginner: { ...BASE, blunder: 0.08 },
  club: {
    ...BASE,
    playWorlds: 8,
    gameWorlds: 8,
    nodes: { play: 400_000, game: 1_500_000 },
    bidThreshold: 0.4,
    temperature: 0.05,
  },
  strong: {
    ...BASE,
    playWorlds: 24,
    gameWorlds: 16,
    nodes: { play: 1_500_000, game: 6_000_000 },
    bidThreshold: 0.4,
    inference: true,
    kontraBelow: 0.05,
    reAbove: 0.9,
  },
};
