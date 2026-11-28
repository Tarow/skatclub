<script lang="ts">
  import type { Seat } from '@skat/engine';
  import { receiveFrom } from '../../lib/cardMotion';
  import PlayingCard from '../PlayingCard.svelte';
  import type { Place, TableModel } from './model';

  let { m }: { m: TableModel } = $props();

  const h = $derived(m.h!);
  // after the third card the finished trick stays briefly, then slides to its winner
  const cards = $derived(h.trick.length ? h.trick : (h.lastTrick?.cards ?? []));
  const collecting = $derived(h.trick.length === 0 && !!h.lastTrick);
  const winnerPlace = $derived(h.lastTrick ? m.placeOf(h.lastTrick.winner) : 'bottom');
  const FROM: Record<Place, { x: number; y: number }> = {
    left: { x: -220, y: -80 },
    right: { x: 220, y: -80 },
    bottom: { x: 0, y: 220 },
  };
  const TO: Record<Place, string> = {
    left: '--to-x:-34vw; --to-y:-12vh',
    right: '--to-x:34vw; --to-y:-12vh',
    bottom: '--to-x:0; --to-y:30vh',
  };
</script>

<div class="trick" aria-label="Stich" aria-live="polite">
    <div class="pile" class:collect={collecting} style={collecting ? TO[winnerPlace] : ''}>
      {#each cards as tc (tc.card)}
        <div class="tc {m.placeOf(tc.seat as Seat)}" in:receiveFrom={{ key: tc.card, from: FROM[m.placeOf(tc.seat as Seat)] }}>
          <PlayingCard card={tc.card} size="md" />
        </div>
      {/each}
    </div>
  {#if collecting && h.lastTrick}
    <span class="took">Stich an {m.seatName(h.lastTrick.winner)}</span>
  {/if}
</div>

<style>
  .trick {
    position: relative;
    width: 15rem;
    height: 12.5rem;
  }
  .pile {
    position: absolute;
    inset: 0;
  }
  .collect {
    animation: collect var(--dur-4) var(--ease-in-out) 1.1s forwards;
  }
  @keyframes collect {
    to {
      transform: translate(var(--to-x), var(--to-y)) scale(0.45);
      opacity: 0;
    }
  }
  .tc {
    position: absolute;
    left: 50%;
    top: 50%;
  }
  .tc.bottom {
    transform: translate(-50%, -22%) rotate(2deg);
    z-index: 3;
  }
  .tc.left {
    transform: translate(-108%, -72%) rotate(-10deg);
  }
  .tc.right {
    transform: translate(8%, -72%) rotate(9deg);
  }
  .took {
    position: absolute;
    left: 50%;
    bottom: -1.75rem;
    transform: translateX(-50%);
    white-space: nowrap;
    font-size: var(--fs-sm);
    color: var(--c-on-felt-2);
    animation: fade-out var(--dur-3) ease 1.5s forwards;
  }
  @keyframes fade-out {
    to {
      opacity: 0;
    }
  }
  @media (max-width: 760px) {
    .trick {
      width: 11rem;
      height: 9.5rem;
    }
    .trick :global(.card) {
      --w: 3.9rem;
    }
  }
</style>
