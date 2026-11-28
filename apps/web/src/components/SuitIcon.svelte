<script lang="ts">
  import type { Suit } from '@skat/engine';
  import type { DeckId } from '../lib/deck';
  import { DECKS } from '../lib/deck';

  let {
    suit,
    deck = 'french',
    size = '1em',
    color,
    cut = 'var(--card-face, #fafaf7)',
    rotate = false,
  }: {
    suit: Suit;
    deck?: DeckId;
    size?: string;
    /** overrides the suit colour, e.g. for monochrome UI use */
    color?: string;
    /** colour for engraved details (German suits), usually the background behind the icon */
    cut?: string;
    rotate?: boolean;
  } = $props();

  const fill = $derived(color ?? DECKS[deck].suits[suit].color);
</script>

<svg viewBox="0 0 24 24" width={size} height={size} class:rotate aria-hidden="true" style="--fill:{fill}; --cut:{cut}">
  {#if suit === 'H'}
    <path class="f" d="M12 21.4s-8-4.9-10.1-9.7C.4 8.2 2.6 3.8 6.7 3.8c2.3 0 3.8 1.3 5.3 3.4 1.5-2.1 3-3.4 5.3-3.4 4.1 0 6.3 4.4 4.8 7.9-2.1 4.8-10.1 9.7-10.1 9.7z" />
  {:else if deck === 'french'}
    {#if suit === 'D'}
      <path class="f" d="M12 1.6c2.2 3.6 5 7 8.4 10.4-3.4 3.4-6.2 6.8-8.4 10.4-2.2-3.6-5-7-8.4-10.4C7 8.6 9.8 5.2 12 1.6z" />
    {:else if suit === 'S'}
      <path class="f" d="M12 1.8s-9 6.3-9 11.7c0 2.9 2.3 4.8 4.8 4.8 1.5 0 2.7-.6 3.4-1.5-.3 2.1-1.2 3.8-2.8 5.2h7.2c-1.6-1.4-2.5-3.1-2.8-5.2.7.9 1.9 1.5 3.4 1.5 2.5 0 4.8-1.9 4.8-4.8 0-5.4-9-11.7-9-11.7z" />
    {:else}
      <g class="f">
        <circle cx="12" cy="6.9" r="4.5" />
        <circle cx="6.5" cy="13.5" r="4.5" />
        <circle cx="17.5" cy="13.5" r="4.5" />
        <path d="M10.6 11.4h2.8l1.9 10.9H8.7z" />
      </g>
    {/if}
  {:else if suit === 'C'}
    <!-- Eichel: acorn with textured cup -->
    <path class="f" d="M11.2 1.4c1-.4 2 .1 2.1 1l-.2 2h-1.9z" />
    <path class="f" d="M4.7 10.2C4.7 6.4 8 4 12 4s7.3 2.4 7.3 6.2c0 .7-.5 1.2-1.2 1.2H5.9c-.7 0-1.2-.5-1.2-1.2z" />
    <path class="f" d="M6.5 12.3h11c0 5.3-2.4 9.9-5.5 10.4-3.1-.5-5.5-5.1-5.5-10.4z" />
    <path class="c" d="M7.4 7.3l1.6 3M10.4 5.6l1 4.6M13.6 5.6l-1 4.6M16.6 7.3l-1.6 3M5.8 8.8h12.4" stroke-width="0.7" />
    <path class="c" d="M9.6 14.4c-.2 2.4.4 4.6 1.6 6" stroke-width="0.8" stroke-linecap="round" />
  {:else if suit === 'S'}
    <!-- Grün: leaf with veins -->
    <path class="f" d="M12 1.5c5.6 4 7.9 8.3 7.5 12.4-.4 3.8-3.4 5.8-6.6 6v2.6h-1.8v-2.6c-3.2-.2-6.2-2.2-6.6-6C4.1 9.8 6.4 5.5 12 1.5z" />
    <path class="c" d="M12 4.6v14.6M12 9.2 8.6 7.1M12 9.2l3.4-2.1M12 12.8 7.3 10.3M12 12.8l4.7-2.5M12 16.3l-4.1-2.1M12 16.3l4.1-2.1" stroke-width="0.75" stroke-linecap="round" />
  {:else}
    <!-- Schellen: hawk bell with band and slot -->
    <circle class="f" cx="12" cy="3.4" r="1.9" />
    <circle class="f" cx="12" cy="13.2" r="8.6" />
    <path class="c" d="M3.9 11.2c5.2 1.7 11 1.7 16.2 0" stroke-width="1" />
    <path class="c" d="M3.6 13.4c5.4 1.7 11.4 1.7 16.8 0" stroke-width="0.6" />
    <path class="c" d="M9 17.8h6" stroke-width="1.5" stroke-linecap="round" />
    <circle class="c-f" cx="12" cy="19.6" r="0.9" />
  {/if}
</svg>

<style>
  svg {
    display: block;
    flex: none;
    overflow: visible;
  }
  .rotate {
    transform: rotate(180deg);
  }
  .f {
    fill: var(--fill);
  }
  .c {
    fill: none;
    stroke: var(--cut);
  }
  .c-f {
    fill: var(--cut);
  }
</style>
