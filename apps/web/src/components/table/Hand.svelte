<script lang="ts">
  import { type Card, sortHand } from '@skat/engine';
  import { fly } from 'svelte/transition';
  import { cubicOut } from 'svelte/easing';
  import { motion, sendCard } from '../../lib/cardMotion';
  import { socket } from '../../lib/socket.svelte';
  import PlayingCard from '../PlayingCard.svelte';
  import type { TableModel } from './model';

  let { m, discard = $bindable() }: { m: TableModel; discard: Card[] } = $props();

  const h = $derived(m.h!);
  const cards = $derived(sortHand(h.hand, h.game ?? undefined));
  const choosing = $derived(m.myTurn && h.phase === 'declaring' && h.skatTaken === true);
  const playing = $derived(m.myTurn && h.phase === 'playing');

  function fan(i: number, n: number) {
    const off = i - (n - 1) / 2;
    return `--fan: rotate(${off * 1.6}deg) translateY(${Math.abs(off) ** 2 * 0.7}px); transform: var(--fan); --i:${i}`;
  }

  function click(c: Card) {
    if (choosing) {
      discard = discard.includes(c) ? discard.filter((x) => x !== c) : discard.length < 2 ? [...discard, c] : discard;
    } else if (playing && h.legal.includes(c)) {
      socket.act({ type: 'play', card: c });
    }
  }
</script>

<div class="hand" class:active={playing || choosing} aria-label="Deine Karten" style="--n:{cards.length}">
  {#each cards as c, i (c)}
    <div
      class="slot"
      in:fly={{ y: 60, duration: motion(420), delay: motion(Math.min(i, 11) * 45), easing: cubicOut, opacity: 0 }}
      out:sendCard={{ key: c }}
    >
      <PlayingCard
        card={c}
        size="lg"
        style={fan(i, cards.length)}
        playable={choosing || (playing && h.legal.includes(c))}
        selected={discard.includes(c)}
        dim={playing && !h.legal.includes(c)}
        onclick={() => click(c)}
      />
    </div>
  {/each}
</div>

<style>
  .hand {
    --w: var(--card-w-lg);
    min-width: 0;
    display: flex;
    justify-content: center;
    width: 100%;
    max-width: calc(var(--w) * 0.66 * (var(--n) - 1) + var(--w));
    margin: 0 auto;
    padding-top: calc(var(--w) * 0.3);
  }
  .slot {
    flex: 0 1 calc(var(--w) * 0.66);
    min-width: 0;
  }
  .slot:last-child {
    flex: none;
  }
  .slot :global(.card) {
    transform-origin: 50% 130%;
  }
  @media (max-width: 760px) {
    .hand {
      --w: 3.6rem;
      width: calc(100% - 1rem);
      padding-top: 1rem;
    }
    .hand :global(.card) {
      --w: 3.6rem;
    }
  }
</style>
