<script lang="ts">
  import { m } from '../paraglide/messages.js';
  import { type Card, rankOf, suitOf } from '@skat/engine';
  import type { CourtRank } from '../lib/courts';
  import { cardName, DECKS, type DeckId } from '../lib/deck';
  import { settings } from '../lib/settings.svelte';
  import CourtArt from './CourtArt.svelte';
  import SuitIcon from './SuitIcon.svelte';

  type Size = 'xs' | 'sm' | 'md';
  let {
    card = null,
    size = 'md',
    playable = false,
    selected = false,
    off = false,
    picking = false,
    ariaLabel,
    deck: deckOverride,
    onclick,
    onkeydown,
  }: {
    card?: Card | null;
    size?: Size;
    playable?: boolean;
    selected?: boolean;
    /** blocked: not playable right now, but the index stays readable */
    off?: boolean;
    /** under the finger while sliding along the hand */
    picking?: boolean;
    /** accessible name instead of the card name */
    ariaLabel?: string;
    /** render in a specific deck instead of the user setting */
    deck?: DeckId;
    onclick?: () => void;
    onkeydown?: (e: KeyboardEvent) => void;
  } = $props();

  // pip centres (x, y in % of the pip area), like a printed deck
  const FRENCH_PIPS: Record<string, [number, number][]> = {
    '7': [
      [0, 5],
      [100, 5],
      [50, 26],
      [0, 46],
      [100, 46],
      [0, 95],
      [100, 95],
    ],
    '8': [
      [0, 5],
      [100, 5],
      [50, 26],
      [0, 46],
      [100, 46],
      [50, 67],
      [0, 95],
      [100, 95],
    ],
    '9': [
      [0, 0],
      [100, 0],
      [0, 33.3],
      [100, 33.3],
      [50, 50],
      [0, 66.7],
      [100, 66.7],
      [0, 100],
      [100, 100],
    ],
    '10': [
      [0, 0],
      [100, 0],
      [50, 16.7],
      [0, 33.3],
      [100, 33.3],
      [0, 66.7],
      [100, 66.7],
      [50, 83.3],
      [0, 100],
      [100, 100],
    ],
  };
  // the German pattern stacks its signs in two columns, with extra signs on the centre line
  const COL4: [number, number][] = [
    [0, 0],
    [100, 0],
    [0, 33.3],
    [100, 33.3],
    [0, 66.7],
    [100, 66.7],
    [0, 100],
    [100, 100],
  ];
  const GERMAN_PIPS: Record<string, [number, number][]> = {
    '7': FRENCH_PIPS['7']!,
    '8': COL4,
    '9': [...COL4, [50, 50]],
    '10': [...COL4, [50, 16.7], [50, 83.3]],
  };

  const deck = $derived(deckOverride ? DECKS[deckOverride] : settings.deck);
  const pips = $derived(deck.id === 'german' ? GERMAN_PIPS : FRENCH_PIPS);
  const suit = $derived(card ? suitOf(card) : null);
  const rank = $derived(card ? rankOf(card) : null);
  const label = $derived(rank ? deck.ranks[rank].label : '');
  const court = $derived(rank === 'J' || rank === 'Q' || rank === 'K');
  const name = $derived(card ? cardName(card, deck) : m.card_face_down());
  // Karo/Schellen tabs are light enough to need ink text
  const tabInk = $derived(suit === 'D' && deck.id === 'french');
</script>

{#snippet index(flip: boolean)}
  <span class="index" class:flip>
    <span class="tab" class:ink={tabInk} class:ten={rank === '10'}>{label}</span>
    <span class="idx-suit"><SuitIcon suit={suit!} deck={deck.id} size="100%" cut="var(--card-face)" /></span>
  </span>
{/snippet}

{#snippet face()}
  <span class="surface">
    {#if court}
      <span class="art {deck.id}"><CourtArt deck={deck.id} suit={suit!} rank={rank as CourtRank} /></span>
    {:else if rank === 'A' && deck.id === 'german'}
      <!-- the Daus (from "deuce") carries two signs -->
      <span class="daus">
        <SuitIcon suit={suit!} deck={deck.id} size="100%" cut="var(--card-face)" />
        <SuitIcon suit={suit!} deck={deck.id} size="100%" cut="var(--card-face)" />
      </span>
    {:else if rank === 'A'}
      <span class="ace"><SuitIcon suit={suit!} deck={deck.id} size="100%" cut="var(--card-face)" /></span>
    {:else}
      <span class="pips">
        {#each pips[rank!] ?? [] as [x, y], i (i)}
          <!-- pip centres stay inside 25–75 % × 12–88 % of the area, clear of the corner indices -->
          <span class="pip" style="left:{25 + x / 2}%; top:{12 + y * 0.76}%">
            <SuitIcon suit={suit!} deck={deck.id} size="100%" rotate={y > 50} cut="var(--card-face)" />
          </span>
        {/each}
      </span>
    {/if}
    {@render index(false)}
    {@render index(true)}
  </span>
{/snippet}

{#if !card}
  <div class="card back {size}" role="img" aria-label={name}><span class="surface"></span></div>
{:else if onclick}
  <button
    type="button"
    role="option"
    class="card face {size}"
    class:playable
    class:selected
    class:off
    class:picking
    style="--suit:{deck.suits[suit!].color}"
    aria-label={ariaLabel ?? name}
    aria-selected={selected}
    aria-disabled={off || undefined}
    data-card={card}
    {onclick}
    {onkeydown}>
    {@render face()}
  </button>
{:else}
  <div
    class="card face {size}"
    class:off
    style="--suit:{deck.suits[suit!].color}"
    role="img"
    aria-label={name}
    data-card={card}>
    {@render face()}
  </div>
{/if}

<style>
  .card {
    --w: var(--card-w-md);
    container-type: inline-size;
    position: relative;
    /* keeps the indices' z-index inside the card, or they paint over the overlapping neighbour */
    isolation: isolate;
    display: block;
    flex: none;
    width: var(--w);
    aspect-ratio: var(--card-ratio);
    padding: 0;
    border: 0;
    background: none;
    font-family: var(--font-card);
    --suit-kreuz: var(--card-ink);
    --suit-pik: var(--card-pik);
    line-height: 1;
    text-align: left;
    user-select: none;
    -webkit-tap-highlight-color: transparent;
    transition:
      transform var(--dur-lift) var(--ease-out),
      filter var(--dur-lift),
      opacity var(--dur-lift);
  }
  /* the frame lives on an inner element, so its cqw units measure this card rather than an ancestor */
  .surface {
    position: absolute;
    inset: 0;
    overflow: hidden;
    border: max(1px, 1cqw) solid var(--card-ink);
    border-radius: 10cqw;
    background: var(--card-face);
    box-shadow: 0 max(2px, 3.5cqw) 0 var(--card-ink);
  }
  /* static cards would animate their cqw-sized shadow while their container settles */
  button.face .surface {
    transition: box-shadow var(--dur-lift) var(--ease-out);
  }
  .xs {
    --w: var(--card-w-xs);
  }
  .sm {
    --w: var(--card-w-sm);
  }

  .index {
    position: absolute;
    left: 4cqw;
    top: 4.5cqw;
    z-index: 1;
    width: 23cqw;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 1.5cqw;
  }
  .index.flip {
    left: auto;
    top: auto;
    right: 4cqw;
    bottom: 4.5cqw;
    transform: rotate(180deg);
  }
  .tab {
    width: 100%;
    padding: 2.5cqw 0 1.5cqw;
    border-radius: 4cqw;
    background: var(--suit);
    color: var(--card-face);
    font-size: 27cqw;
    font-weight: 800;
    font-stretch: 85%;
    line-height: 0.95;
    text-align: center;
  }
  .tab.ten {
    font-size: 22cqw;
    letter-spacing: -0.07em;
  }
  .tab.ink {
    color: var(--card-ink);
  }
  .idx-suit {
    display: block;
    width: 19cqw;
    aspect-ratio: 1;
  }

  .pips {
    position: absolute;
    inset: 13% 25cqw;
  }
  .pip {
    position: absolute;
    width: 17cqw;
    aspect-ratio: 1;
    transform: translate(-50%, -50%);
  }
  .ace {
    position: absolute;
    left: 50%;
    top: 50%;
    width: 44cqw;
    transform: translate(-50%, -50%);
  }
  .daus {
    position: absolute;
    left: 50%;
    top: 50%;
    width: 38cqw;
    display: grid;
    transform: translate(-50%, -50%);
  }
  .daus > :global(svg + svg) {
    margin-top: -14%;
  }

  /* French: framed panel between the indices; German: the figure fills the card */
  .art {
    position: absolute;
    inset: 11% 24cqw;
  }
  .art.german {
    inset: 4% 8%;
  }

  .back .surface::after {
    content: '';
    position: absolute;
    inset: 4cqw;
    border-radius: 4cqw;
    background: radial-gradient(circle, var(--card-back-disc) 0 16cqw, transparent 16.5cqw), var(--card-back);
  }

  button.face {
    cursor: pointer;
  }
  /* ringed cards drop the hard base shadow, or it paints over the bottom of the ring */
  .playable .surface {
    box-shadow: 0 0 0 max(2px, 2.5cqw) var(--you);
  }
  /* selected: lifted above its neighbours, --you ring inside an outline in the container's focus colour */
  .selected {
    z-index: 3;
    transform: translateY(-24%);
  }
  .selected .surface {
    box-shadow:
      0 0 0 max(2px, 3.5cqw) var(--you),
      0 0 0 max(4px, 7cqw) var(--card-focus, var(--ink)),
      0 10px 18px rgb(0 0 0 / 0.28);
  }
  .picking {
    z-index: 4;
    transform: scale(1.08);
    transition-duration: 100ms;
  }
  .selected.picking {
    transform: translateY(-24%) scale(1.08);
  }
  /* faded but readable: no grey layer over the index */
  .off {
    opacity: 0.5;
    filter: grayscale(0.6);
  }
  button.off {
    cursor: default;
  }
  /* keeps the hit area where the card was, so a lifted card does not slip away from the pointer */
  .selected::before {
    content: '';
    position: absolute;
    inset: 0 0 -25% 0;
  }
  /* --ink on light surfaces; table-coloured containers set --card-focus to --onTable */
  button.face:focus-visible {
    outline: none;
  }
  button.face:focus-visible .surface {
    outline: 3px solid var(--card-focus, var(--ink));
    outline-offset: 4px;
  }
  button.face.playable:focus-visible:not(.selected) .surface {
    box-shadow: 0 0 0 max(2px, 3.5cqw) var(--you);
  }
</style>
