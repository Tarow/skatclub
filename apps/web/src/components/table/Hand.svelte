<script lang="ts">
  import type { Card } from '@skat/engine';
  import { flip } from 'svelte/animate';
  import { cubicOut } from 'svelte/easing';
  import { MediaQuery } from 'svelte/reactivity';
  import { fly } from 'svelte/transition';
  import { motion } from '../../lib/cardMotion';
  import { displayHand, settings } from '../../lib/settings.svelte';
  import { socket } from '../../lib/socket.svelte';
  import { m as msg } from '../../paraglide/messages.js';

  import PlayingCard from '../PlayingCard.svelte';
  import type { TableModel } from './model';

  let {
    m,
    discard = $bindable(),
    selected = $bindable(),
  }: { m: TableModel; discard: Card[]; selected: Card | null } = $props();

  const h = $derived(m.h!);
  const cards = $derived(displayHand(h.hand, h.game ?? undefined));
  const choosing = $derived(m.myTurn && h.phase === 'declaring' && h.skatTaken === true);
  const playing = $derived(m.myTurn && h.phase === 'playing');

  let width = $state(0);
  // phone: 64px cards on a 32px step (tighter with 12 cards); desktop: 80px cards side by side, 72px while holding the skat;
  // the desktop bar shares its row with label and play button, so its hand can be narrower than 760px
  const desktop = new MediaQuery('min-width: 1024px');
  const wide = $derived(width >= 760 || desktop.current);
  const cw = $derived(wide ? (cards.length > 10 ? 72 : 80) : 64);
  const maxStep = $derived(wide ? cw + (cards.length > 10 ? 8 : 10) : cw / 2);
  const step = $derived(cards.length > 1 ? Math.max(18, Math.min(maxStep, (width - cw) / (cards.length - 1))) : 0);
  const cols = $derived(cards.length > 1 ? `repeat(${cards.length - 1}, ${step}px) ${cw}px` : `${cw}px`);

  const hints = $derived(settings.highlightPlayable);
  $effect(() => {
    if (!playing || (hints && selected && !h.legal.includes(selected))) selected = null;
  });

  function click(c: Card) {
    if (choosing) {
      if (discard.includes(c)) discard = discard.filter((x) => x !== c);
      else if (discard.length < 2) discard = [...discard, c];
    } else if (playing && (!hints || h.legal.includes(c))) {
      // without highlighting any card can be selected; the play button stays disabled for an illegal one
      if (settings.doubleTap && selected === c) {
        if (h.legal.includes(c)) socket.act({ type: 'play', card: c });
      } else selected = selected === c ? null : c;
    }
  }
</script>

<div
  class="hand"
  bind:clientWidth={width}
  role="group"
  aria-label={msg.hand_label()}
  style="--cw:{cw}px; grid-template-columns:{cols}">
  {#each cards as c, i (c)}
    <div
      class="slot"
      animate:flip={{ duration: motion(300), easing: cubicOut }}
      in:fly={{ y: 60, duration: motion(420), delay: motion(Math.min(i, 11) * 45), easing: cubicOut, opacity: 0 }}>
      <PlayingCard
        card={c}
        playable={hints && !choosing && playing && h.legal.includes(c) && selected !== c}
        selected={choosing ? discard.includes(c) : selected === c}
        off={hints && playing && !h.legal.includes(c)}
        onclick={() => click(c)} />
    </div>
  {/each}
</div>

<style>
  .hand {
    display: grid;
    justify-content: center;
    width: 100%;
    padding-top: 22px;
  }
  .slot :global(.card) {
    --w: var(--cw);
  }
</style>
