<script lang="ts">
  import { type Card, rankOf, suitOf } from '@skat/engine';
  import type { CourtRank } from '../lib/courts';
  import { cardName, DECKS, type DeckId } from '../lib/deck';
  import CourtArt from './CourtArt.svelte';
  import { settings } from '../lib/settings.svelte';
  import SuitIcon from './SuitIcon.svelte';

  type Size = 'xs' | 'sm' | 'md' | 'lg';
  let {
    card = null,
    size = 'md',
    playable = false,
    selected = false,
    dim = false,
    style = '',
    deck: deckOverride,
    onclick,
  }: {
    card?: Card | null;
    size?: Size;
    playable?: boolean;
    selected?: boolean;
    dim?: boolean;
    style?: string;
    /** render in a specific deck instead of the user setting */
    deck?: DeckId;
    onclick?: () => void;
  } = $props();

  // pip positions (x, y in % of the pip area) for the number cards, like a printed deck
  const FRENCH_PIPS: Record<string, [number, number][]> = {
    '7': [[0, 0], [100, 0], [50, 25], [0, 50], [100, 50], [0, 100], [100, 100]],
    '8': [[0, 0], [100, 0], [50, 25], [0, 50], [100, 50], [50, 75], [0, 100], [100, 100]],
    '9': [[0, 0], [100, 0], [0, 33.3], [100, 33.3], [50, 50], [0, 66.7], [100, 66.7], [0, 100], [100, 100]],
    '10': [[0, 0], [100, 0], [50, 16.7], [0, 33.3], [100, 33.3], [0, 66.7], [100, 66.7], [50, 83.3], [0, 100], [100, 100]],
  };
  // the German pattern stacks its signs in two columns, with extra signs on the centre line
  const COL4: [number, number][] = [[0, 0], [100, 0], [0, 33.3], [100, 33.3], [0, 66.7], [100, 66.7], [0, 100], [100, 100]];
  const GERMAN_PIPS: Record<string, [number, number][]> = {
    '7': [[0, 0], [100, 0], [50, 25], [0, 50], [100, 50], [0, 100], [100, 100]],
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
  const compact = $derived(size === 'xs' || size === 'sm');
  const name = $derived(card ? cardName(card, deck) : 'Verdeckte Karte');
</script>

{#snippet face()}
  {#if court && !compact}
    <span class="art {deck.id}"><CourtArt deck={deck.id} suit={suit!} rank={rank as CourtRank} /></span>
  {/if}
  <span class="index">
    <span class="rank">{label}</span>
    <SuitIcon suit={suit!} deck={deck.id} size="0.74em" />
  </span>
  {#if !compact}
    <span class="index flip">
      <span class="rank">{label}</span>
      <SuitIcon suit={suit!} deck={deck.id} size="0.74em" />
    </span>
  {/if}

  {#if court}
    {#if compact}
      <span class="court"><CourtArt deck={deck.id} suit={suit!} rank={rank as CourtRank} crop /></span>
    {/if}
  {:else if rank === 'A' && deck.id === 'german' && !compact}
    <!-- the Daus (from "deuce") carries two signs -->
    <span class="daus">
      <SuitIcon suit={suit!} deck={deck.id} size="100%" />
      <SuitIcon suit={suit!} deck={deck.id} size="100%" />
    </span>
  {:else if rank === 'A' || compact}
    <span class="solo" class:ace={rank === 'A'}>
      <SuitIcon suit={suit!} deck={deck.id} size="100%" />
    </span>
  {:else}
    <span class="pips">
      {#each pips[rank!] ?? [] as [x, y], i (i)}
        <span class="pip" style="left:{x}%; top:{y}%">
          <SuitIcon suit={suit!} deck={deck.id} size="100%" rotate={y > 50} />
        </span>
      {/each}
    </span>
  {/if}
{/snippet}

{#if !card}
  <div class="card back {size}" {style} role="img" aria-label={name}>
    <span class="emblem" aria-hidden="true"></span>
  </div>
{:else if onclick}
  <button
    type="button"
    class="card face {size}"
    class:playable
    class:selected
    class:dim
    style="--suit:{deck.suits[suit!].color}; {style}"
    aria-label={name}
    aria-pressed={selected}
    data-card={card}
    {onclick}
  >
    {@render face()}
  </button>
{:else}
  <div class="card face {size}" class:dim style="--suit:{deck.suits[suit!].color}; {style}" role="img" aria-label={name} data-card={card}>
    {@render face()}
  </div>
{/if}

<style>
  .card {
    --w: var(--card-w-md);
    --card-face: var(--c-paper);
    position: relative;
    display: block;
    flex: none;
    width: var(--w);
    aspect-ratio: var(--card-ratio);
    padding: 0;
    border: 0;
    border-radius: calc(var(--w) * var(--card-radius));
    font-family: var(--font);
    font-size: calc(var(--w) * 0.19);
    line-height: 1;
    text-align: left;
    user-select: none;
    -webkit-tap-highlight-color: transparent;
  }
  .xs { --w: var(--card-w-xs); }
  .sm { --w: var(--card-w-sm); }
  .lg { --w: var(--card-w-lg); }

  .face {
    color: var(--suit);
    background: linear-gradient(180deg, #fffefb, var(--card-face) 60%, #f3f1ea);
    box-shadow: var(--sh-card);
  }
  .face::after {
    content: '';
    position: absolute;
    inset: calc(var(--w) * 0.035);
    border-radius: calc(var(--w) * 0.075);
    box-shadow: inset 0 0 0 0.5px rgb(32 39 34 / 0.09);
    pointer-events: none;
  }

  .index {
    position: absolute;
    top: 6.5%;
    left: 7%;
    display: grid;
    justify-items: center;
    gap: 0.14em;
  }
  .index.flip {
    top: auto;
    left: auto;
    bottom: 6.5%;
    right: 7%;
    transform: rotate(180deg);
  }
  .rank {
    font-weight: var(--fw-heavy);
    letter-spacing: -0.06em;
    font-size: 1em;
  }
  .compact-like,
  .xs .index,
  .sm .index {
    top: 7%;
    left: 10%;
  }
  .xs .index {
    font-size: 1.15em;
  }

  .pips {
    position: absolute;
    inset: 19% 35%;
  }
  .pip {
    position: absolute;
    width: calc(var(--w) * 0.165);
    aspect-ratio: 1;
    transform: translate(-50%, -50%);
  }

  .solo {
    position: absolute;
    left: 50%;
    top: 54%;
    width: 46%;
    transform: translate(-50%, -50%);
  }
  .solo.ace {
    width: 52%;
  }
  .md .solo.ace,
  .lg .solo.ace {
    top: 50%;
    width: 58%;
  }
  .xs .solo {
    top: 62%;
    width: 44%;
  }

  .daus {
    position: absolute;
    left: 50%;
    top: 50%;
    width: 46%;
    display: grid;
    transform: translate(-50%, -50%);
  }
  .daus > :global(svg + svg) {
    margin-top: -14%;
  }

  /* French: framed panel clear of the corner indices; German: the figure fills the card */
  .art {
    position: absolute;
    inset: 17.8% 22%;
  }
  .art.german {
    inset: 4% 10%;
  }
  .art ~ .index {
    z-index: 1;
  }

  .court {
    position: absolute;
    inset: 32% 10% 6%;
    overflow: hidden;
    border-radius: calc(var(--w) * 0.04);
    box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--suit) 35%, transparent);
  }

  .back {
    background:
      repeating-linear-gradient(45deg, rgb(198 166 107 / 0.09) 0 1px, transparent 1px 7px),
      repeating-linear-gradient(-45deg, rgb(198 166 107 / 0.09) 0 1px, transparent 1px 7px),
      radial-gradient(120% 90% at 50% 30%, var(--c-felt-700), var(--c-felt-900));
    box-shadow:
      inset 0 0 0 calc(var(--w) * 0.045) var(--c-paper),
      inset 0 0 0 calc(var(--w) * 0.045 + 1px) rgb(32 39 34 / 0.25),
      inset 0 0 0 calc(var(--w) * 0.085) var(--c-felt-900),
      inset 0 0 0 calc(var(--w) * 0.085 + 0.8px) var(--c-gold-deep),
      var(--sh-card);
  }
  .emblem {
    position: absolute;
    left: 50%;
    top: 50%;
    width: 34%;
    aspect-ratio: 1;
    transform: translate(-50%, -50%) rotate(45deg);
    border: 1px solid rgb(198 166 107 / 0.65);
    background: var(--c-felt-900);
  }
  .emblem::after {
    content: '';
    position: absolute;
    inset: 26%;
    background: rgb(198 166 107 / 0.7);
  }
  .xs .emblem,
  .sm .emblem {
    width: 28%;
  }

  button.face {
    cursor: default;
    transition:
      transform var(--dur-2) var(--ease-out),
      box-shadow var(--dur-2) var(--ease-out),
      filter var(--dur-2);
  }
  button.face.playable {
    cursor: pointer;
    transform: var(--fan, translate(0)) translateY(calc(var(--w) * -0.05));
  }
  /* keeps the hit area where the card was, so a lifted card does not slip away from the pointer */
  button.face.playable::before {
    content: '';
    position: absolute;
    inset: 0 0 calc(var(--w) * -0.4) 0;
  }
  @media (hover: hover) {
    button.face.playable:hover {
      transform: var(--fan, translate(0)) translateY(calc(var(--w) * -0.14));
      box-shadow: var(--sh-card-lift);
    }
  }
  button.face.selected,
  button.face.selected:hover {
    transform: var(--fan, translate(0)) translateY(calc(var(--w) * -0.24));
    box-shadow:
      0 0 0 2px var(--c-gold),
      var(--sh-card-lift);
  }
  .dim {
    filter: brightness(0.86) saturate(0.7) contrast(0.92);
  }
</style>
