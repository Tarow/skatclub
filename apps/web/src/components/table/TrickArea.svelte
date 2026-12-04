<script lang="ts">
  import type { Seat } from '@skat/engine';
  import { FADE_MS, FLY_MS, type FlyFrom, flyIn, TRICK_PAUSE_MS } from '../../lib/cardMotion';
  import { TONE_VAR } from '../../lib/seats';
  import { settings } from '../../lib/settings.svelte';
  import { m as msg } from '../../paraglide/messages.js';

  import PlayingCard from '../PlayingCard.svelte';
  import type { Place, TableModel } from './model';

  let { m }: { m: TableModel } = $props();

  const h = $derived(m.h!);
  // after the third card the finished trick stays for a beat, then slides to its winner
  const cards = $derived(h.trick.length ? h.trick : (h.lastTrick?.cards ?? []));
  const collecting = $derived(h.trick.length === 0 && !!h.lastTrick);
  const winner = $derived(collecting ? h.lastTrick!.winner : null);
  const waitingForMe = $derived(m.myTurn && h.phase === 'playing' && !h.trick.some((c) => c.seat === m.you));

  // the three cards lie side by side (left seat, you, right seat), so your empty spot is never covered
  const TILT: Record<Place, number> = { left: -6, bottom: 2, right: 5 };
  const FROM: Record<Place, FlyFrom> = {
    left: { x: -150, y: -170, rot: -25, scale: 0.55 },
    right: { x: 150, y: -170, rot: 25, scale: 0.55 },
    bottom: { x: 0, y: 320, rot: 0, scale: 1 },
  };
  const TO: Record<Place, [string, string]> = {
    left: ['-170px', '-170px'],
    right: ['170px', '-170px'],
    bottom: ['0px', '260px'],
  };
  const arrive = $derived(settings.motionOff ? FADE_MS : FLY_MS);
  const to = $derived(winner !== null ? TO[m.placeOf(winner)] : TO.bottom);
</script>

<div
  class="trick"
  class:collect={collecting}
  class:reduced={settings.motionOff}
  style="--lift-at:{arrive}ms; --collect-at:{arrive + TRICK_PAUSE_MS}ms; --cx:{to[0]}; --cy:{to[1]}"
  role="group"
  aria-label={msg.trick_label()}
  aria-live="polite">
  {#if waitingForMe}
    <div class="slot bottom" aria-hidden="true"><span></span><b>{msg.seat_you()}</b></div>
  {/if}
  {#each cards as tc, i (tc.card)}
    {@const place = m.placeOf(tc.seat as Seat)}
    <div
      class="tc {place}"
      class:win={winner === tc.seat}
      style="--tilt:{TILT[place]}deg; z-index:{i + 1}"
      in:flyIn={{ from: FROM[place] }}>
      <div class="face"><PlayingCard card={tc.card} /></div>
      <span class="bar" style="background:{TONE_VAR[m.seatToneOf(tc.seat)]}"></span>
    </div>
  {/each}
  {#if collecting && h.lastTrick}
    <span class="took">
      {h.lastTrick.winner === m.you
        ? msg.trick_you_take({ points: h.lastTrick.points })
        : msg.trick_player_takes({ name: m.seatName(h.lastTrick.winner), points: h.lastTrick.points })}
    </span>
  {/if}
</div>

<style>
  .trick {
    position: absolute;
    inset: 0;
    --tw: 28%;
    --tg: 3%;
  }
  .tc,
  .slot {
    position: absolute;
    top: calc(50% - var(--tw) * 0.77);
    width: var(--tw);
  }
  .left {
    left: calc(50% - var(--tw) * 1.5 - var(--tg));
  }
  .bottom {
    left: calc(50% - var(--tw) / 2);
  }
  .right {
    left: calc(50% + var(--tw) / 2 + var(--tg));
  }
  /* desktop: the seats sit on the circle's edge, so the row stays clear of their labels */
  @media (min-width: 1024px) {
    .trick {
      --tw: 21%;
      --tg: 2.5%;
    }
  }
  .tc {
    transform: rotate(var(--tilt));
  }
  .face {
    border-radius: 10%;
    box-shadow: var(--sh-soft);
  }
  .face :global(.card) {
    --w: 100%;
  }
  .bar {
    display: block;
    width: 45%;
    height: 6px;
    margin: 9px auto 0;
    border-radius: calc(3px * var(--radius-scale));
    box-shadow: 0 0 0 var(--bw-hair) var(--line);
  }
  .slot span {
    display: block;
    aspect-ratio: var(--card-ratio);
    border: 3px dashed var(--you);
    border-radius: calc(7px * var(--radius-scale));
  }
  .slot b {
    display: block;
    margin-top: 6px;
    text-align: center;
    color: var(--youOnTable);
    background: var(--youOnTableBg);
    box-shadow: 0 0 0 3px var(--youOnTableBg);
    border-radius: calc(4px * var(--radius-scale));
    font-size: var(--fs-xs);
    font-weight: 800;
  }

  .collect .tc {
    animation: collect var(--dur-fly) var(--ease-out) var(--collect-at) forwards;
  }
  .collect .tc.win {
    animation:
      lift var(--dur-ring) var(--ease-out) var(--lift-at) forwards,
      collect var(--dur-fly) var(--ease-out) var(--collect-at) forwards;
  }
  .collect .tc.win .face {
    animation: ring var(--dur-ring) var(--ease-out) var(--lift-at) forwards;
  }
  @keyframes lift {
    to {
      transform: rotate(var(--tilt)) translateY(-8px) scale(1.1);
    }
  }
  @keyframes ring {
    to {
      box-shadow:
        0 0 0 4px var(--onTable),
        var(--sh-lift);
    }
  }
  @keyframes collect {
    to {
      transform: translate(var(--cx), var(--cy)) scale(0.3);
      opacity: 0;
    }
  }
  /* reduced motion: nothing flies or scales, cards fade out where they lie */
  .reduced.collect .tc,
  .reduced.collect .tc.win {
    animation: fade-out 260ms linear var(--collect-at) forwards;
  }
  @keyframes fade-out {
    to {
      opacity: 0;
    }
  }

  .took {
    position: absolute;
    left: 50%;
    top: -20px;
    z-index: 9;
    transform: translateX(-50%);
    padding: 6px 12px;
    border: var(--bw) solid var(--line);
    box-shadow: var(--shadow);
    border-radius: calc(18px * var(--radius-scale));
    background: var(--surface);
    color: var(--ink);
    font-size: 0.875rem;
    font-weight: 900;
    font-family: var(--font-display);
    white-space: nowrap;
    opacity: 0;
    animation: appear 200ms var(--ease-out) var(--lift-at) forwards;
  }
  @keyframes appear {
    to {
      opacity: 1;
    }
  }
</style>
