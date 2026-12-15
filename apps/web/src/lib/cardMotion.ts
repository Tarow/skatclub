import { settings } from './settings.svelte';

export const motion = (ms: number) => (settings.motionOff ? 0 : ms);

/** Trick timing from the design spec. */
export const FLY_MS = 560;
export const FADE_MS = 260;
export const TRICK_PAUSE_MS = 1200;

/** from the third card's arrival until the trick has slid to its winner (the server's bot trick delay covers it) */
export const trickShownMs = () => (settings.motionOff ? 2 * FADE_MS : 2 * FLY_MS) + TRICK_PAUSE_MS;

export interface FlyFrom {
  x: number;
  y: number;
  rot: number;
  scale: number;
}

// cubic-bezier(.2, .9, .3, 1.18): a quick arrival that slightly overshoots, like a card tossed onto the table
function bezier(x1: number, y1: number, x2: number, y2: number) {
  const cx = 3 * x1,
    bx = 3 * (x2 - x1) - cx,
    ax = 1 - cx - bx;
  const cy = 3 * y1,
    by = 3 * (y2 - y1) - cy,
    ay = 1 - cy - by;
  const sx = (t: number) => ((ax * t + bx) * t + cx) * t;
  const sy = (t: number) => ((ay * t + by) * t + cy) * t;
  return (x: number) => {
    let t = x;
    for (let i = 0; i < 8; i++) {
      const d = sx(t) - x;
      const dx = (3 * ax * t + 2 * bx) * t + cx;
      if (Math.abs(d) < 1e-4 || dx === 0) break;
      t -= d / dx;
    }
    return sy(t);
  };
}
const flyEase = bezier(0.2, 0.9, 0.3, 1.18);

/** A played card flies from its seat to where it lands; with reduced motion it fades in where it lands. */
export function flyIn(node: Element, { from }: { from: FlyFrom }) {
  const base = getComputedStyle(node).transform;
  const end = base === 'none' ? '' : base;
  if (settings.motionOff) {
    return { duration: FADE_MS, css: (t: number) => `opacity:${t}` };
  }
  return {
    duration: FLY_MS,
    easing: flyEase,
    css: (t: number, u: number) =>
      `transform: translate(${from.x * u}px, ${from.y * u}px) rotate(${from.rot * u}deg) scale(${1 - (1 - from.scale) * u}) ${end};`,
  };
}
