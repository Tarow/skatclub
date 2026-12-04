export type Tone = 'you' | 'seat2' | 'surface' | 'fill';

const OTHERS: Tone[] = ['seat2', 'surface', 'fill'];

/** Seat colours at a table: you are always --you, the others take --seat2, --surface and --fill in seat order. */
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
  you: 'var(--you)',
  seat2: 'var(--seat2)',
  surface: 'var(--surface)',
  fill: 'var(--fill)',
};

/** Text colour on each seat colour. */
export const TONE_TEXT: Record<Tone, string> = {
  you: 'var(--onAccent)',
  seat2: 'var(--onAccent)',
  surface: 'var(--ink)',
  fill: 'var(--onFill)',
};

export const initial = (name: string) => name.slice(0, 1).toUpperCase();
