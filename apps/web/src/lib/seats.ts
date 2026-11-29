export type Tone = 'you' | 'tomato' | 'white' | 'ink';

const OTHERS: Tone[] = ['tomato', 'white', 'ink'];

/** Seat colours at a table: you are always yellow, the others take tomato, white and ink in seat order. */
export function seatTone(memberIds: readonly number[], meId: number, id: number): Tone {
  if (id === meId) return 'you';
  const others = memberIds.filter((m) => m !== meId);
  const i = others.indexOf(id);
  return OTHERS[(i < 0 ? id : i) % OTHERS.length]!;
}

/** Outside a table there is no seat order, so the tone is stable per user. */
export function userTone(meId: number, id: number): Tone {
  return id === meId ? 'you' : OTHERS[id % OTHERS.length]!;
}

export const TONE_VAR: Record<Tone, string> = {
  you: 'var(--c-you)',
  tomato: 'var(--c-tomato)',
  white: 'var(--c-white)',
  ink: 'var(--c-ink)',
};

export const initial = (name: string) => name.slice(0, 1).toUpperCase();
