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

/** Bar fills; a white seat is hatched, or its fill vanishes into the white track. */
export const TONE_FILL: Record<Tone, string> = {
  ...TONE_VAR,
  surface: 'repeating-linear-gradient(135deg, var(--ink) 0 2px, var(--surface) 2px 6px)',
};

/** Light background for tricks a seat took (Spielbericht); white seats get a grey tint against the white rows. */
export const TONE_TINT: Record<Tone, string> = {
  you: 'color-mix(in srgb, var(--you) 30%, var(--surface))',
  seat2: 'color-mix(in srgb, var(--seat2) 16%, var(--surface))',
  surface: 'color-mix(in srgb, var(--ink) 8%, var(--surface))',
  fill: 'color-mix(in srgb, var(--fill) 12%, var(--surface))',
};

export const initial = (name: string) => name.slice(0, 1).toUpperCase();
