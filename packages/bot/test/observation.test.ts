import { describe, expect, it } from 'vitest';
import { type Card, type HandState, type Seat, DEFAULT_VARIANTS, SEATS, apply, newHand, toAct } from '@skat/engine';
import { Bot, legalActions, observe } from '../src/index.ts';

/** Cards a seat may know while the hand runs. */
function visibleTo(s: HandState, seat: Seat): Set<Card> {
  const v = new Set<Card>(s.hands[seat]);
  for (const t of [...s.tricks.flatMap((t) => t.cards), ...s.trick]) v.add(t.card);
  if (s.announcements.ouvert && s.phase === 'playing') for (const c of s.hands[s.declarer!]) v.add(c);
  if (seat === s.declarer && s.skatTaken) for (const c of [...s.initial.skat, ...(s.discarded ?? [])]) v.add(c);
  return v;
}

describe('observe', () => {
  it('shows no hidden card, and every action the bots choose is among the legal ones', { timeout: 30_000 }, () => {
    for (let seed = 1; seed <= 150; seed++) {
      const config = {
        ...DEFAULT_VARIANTS,
        kontra: true,
        ramsch: seed % 2 === 0,
        jungfrau: true,
        durchmarsch: true,
        bock: 1,
      };
      let s = newHand(seed, config, 0);
      const bots = SEATS.map((seat) => new Bot(seed % 3 ? 'random' : 'beginner', seed * 3 + seat));
      while (s.phase !== 'done') {
        for (const seat of SEATS) {
          const o = observe(s, seat);
          const json = JSON.stringify(o);
          const seen = visibleTo(s, seat);
          for (const c of [...s.hands.flat(), ...s.skat, ...(s.discarded ?? [])])
            if (!seen.has(c)) expect(json, `seat ${seat} sees ${c} in ${s.phase}`).not.toContain(`"${c}"`);
        }
        const seat = toAct(s)!;
        const o = observe(s, seat);
        const a = bots[seat]!.act(o)!;
        if (a.type !== 'declare') expect(legalActions(o)).toContainEqual(a);
        s = apply(s, seat, a, 0);
      }
    }
  });
});
