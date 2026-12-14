<script lang="ts">
  import type { Suit } from '@skat/engine';
  import { DECKS, type DeckId, suitTone } from '../../lib/deck';
  import SuitGlyph from './SuitGlyph.svelte';

  let {
    suit,
    deck,
    size = '1em',
    cut,
    rotate = false,
  }: {
    suit: Suit;
    deck: DeckId;
    size?: string;
    /** colour for engraved details (German suits), usually the background behind the icon */
    cut: string;
    rotate?: boolean;
  } = $props();

  const fill = $derived(DECKS[deck].suits[suit].color);
  const tone = $derived(suitTone(suit, deck));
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
