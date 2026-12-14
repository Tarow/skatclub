import { MIN_SEATS } from '@skat/engine';

/** seats a table offers: its limit, or for tables from before the limit at least enough to start */
export const tableCapacity = (seats: number | undefined, members: number) => seats ?? Math.max(MIN_SEATS, members);

/** `you`, a player colour, or a neutral disc where seat colours carry no meaning (lobby cards). */
export type Tone = 'you' | 'p1' | 'p2' | 'p3' | 'p4' | 'surface';

const PLAYERS: Tone[] = ['p1', 'p2', 'p3', 'p4'];

/**
 * The colour of the n-th other player (0-based, seat order without you): --player1…4 of the active theme.
 * A 3-player table uses the first two, a 5-player table all four.
 */
export const playerColor = (n: number) => `var(--player${(n % PLAYERS.length) + 1})`;

/** Seat colours at a table: you are always --you, the others take the player palette in seat order. */
export function seatTone(memberIds: readonly number[], meId: number, id: number): Tone {
  if (id === meId) return 'you';
  const others = memberIds.filter((m) => m !== meId);
  const i = others.indexOf(id);
  return PLAYERS[(i < 0 ? id : i) % PLAYERS.length]!;
}

/** Outside a table there is no seat order, so the colour is stable per user. */
export function userTone(meId: number, id: number): Tone {
  return id === meId ? 'you' : PLAYERS[id % PLAYERS.length]!;
}

export const TONE_VAR: Record<Tone, string> = {
  you: 'var(--you)',
  p1: playerColor(0),
  p2: playerColor(1),
  p3: playerColor(2),
  p4: playerColor(3),
  surface: 'var(--surface)',
};

/** Letter colour per seat colour; dark everywhere except on the Original theme's ink player. */
export const TONE_TEXT: Record<Tone, string> = {
  you: 'var(--onAccent)',
  p1: 'var(--onPlayer1)',
  p2: 'var(--onPlayer2)',
  p3: 'var(--onPlayer3)',
  p4: 'var(--onPlayer4)',
  surface: 'var(--ink)',
};

/** Bar fills; a white seat is hatched, or its fill vanishes into the white track. */
export const TONE_FILL: Record<Tone, string> = {
  you: TONE_VAR.you,
  p1: 'var(--playerFill1)',
  p2: 'var(--playerFill2)',
  p3: 'var(--playerFill3)',
  p4: 'var(--playerFill4)',
  surface: 'repeating-linear-gradient(135deg, var(--ink) 0 2px, var(--surface) 2px 6px)',
};

const tint = (c: string, pct: number) => `color-mix(in srgb, ${c} ${pct}%, var(--surface))`;

/** Light background for tricks a seat took (game report). */
export const TONE_TINT: Record<Tone, string> = {
  you: tint('var(--you)', 30),
  p1: tint(TONE_VAR.p1, 20),
  p2: tint(TONE_VAR.p2, 20),
  p3: tint(TONE_VAR.p3, 20),
  p4: tint(TONE_VAR.p4, 20),
  surface: tint('var(--ink)', 8),
};

export const initial = (name: string) => name.slice(0, 1).toUpperCase();
