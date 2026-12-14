import { type HandState, SEATS, apply, toAct } from '@skat/engine';
import { observe } from '../../src/observation.ts';
import type { Bot } from '../../src/player.ts';

/** Plays a hand to its end with one bot per seat; out-of-turn calls (Kontra/Re) are offered before every move. */
export function playOut(s: HandState, bots: readonly [Bot, Bot, Bot], at = 0): HandState {
  while (s.phase !== 'done') {
    for (const seat of SEATS) {
      if (seat === toAct(s)) continue;
      const a = bots[seat].act(observe(s, seat));
      if (a) s = apply(s, seat, a, at);
    }
    const seat = toAct(s);
    if (seat === null) break;
    const a = bots[seat].act(observe(s, seat));
    if (!a) throw new Error(`bot at seat ${seat} did not act in ${s.phase}`);
    s = apply(s, seat, a, at);
  }
  return s;
}
