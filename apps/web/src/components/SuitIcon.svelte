<script lang="ts">
  import type { Suit } from '@skat/engine';
  import type { DeckId } from '../lib/deck';
  import { DECKS, suitTone } from '../lib/deck';
  import SuitGlyph from './SuitGlyph.svelte';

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
  const tone = $derived(color ?? suitTone(suit, deck));
</script>

<svg viewBox="0 0 24 24" width={size} height={size} class:rotate aria-hidden="true">
  <SuitGlyph {suit} {deck} {fill} {tone} {cut} />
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
</style>
