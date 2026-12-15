<script lang="ts">
  import { type Card, isCard } from '@skat/engine';
  import { flip } from 'svelte/animate';
  import { cubicOut } from 'svelte/easing';
  import { MediaQuery } from 'svelte/reactivity';
  import { innerHeight } from 'svelte/reactivity/window';
  import { fly } from 'svelte/transition';
  import { motion } from '../../lib/cardMotion';
  import { cardName } from '../../lib/deck';
  import { displayHand, settings } from '../../lib/settings.svelte';
  import { socket } from '../../lib/socket.svelte';
  import { m } from '../../paraglide/messages.js';

  import PlayingCard from '../../components/cards/PlayingCard.svelte';
  import type { TableModel } from './model';

  let {
    model,
    discard = $bindable(),
    selected = $bindable(),
    pushed = false,
  }: {
    model: TableModel;
    discard: Card[];
    selected: Card | null;
    /** the two cards are pushed: the declaration shows the ten that are left */
    pushed?: boolean;
  } = $props();

  const h = $derived(model.h!);
  const cards = $derived(
    displayHand(pushed ? h.hand.filter((c) => !discard.includes(c)) : h.hand, h.game ?? undefined),
  );
  const choosing = $derived(model.myTurn && h.phase === 'declaring' && h.skatTaken === true);
  const playing = $derived(model.myTurn && h.phase === 'playing');

  let width = $state(0);
  // phone: 64px cards on a 32px step (tighter with 12 cards); wide: 80px cards side by side, 90% while holding the skat,
  // growing with the window height on desktop so big screens get big cards;
  // the desktop bar shares its row with label and play button, so its hand can be narrower than 760px
  const desktop = new MediaQuery('min-width: 1024px');
  const wide = $derived(width >= 760 || desktop.current);
  const full = $derived(
    desktop.current ? Math.min(150, Math.max(80, Math.round((innerHeight.current ?? 0) * 0.11))) : 80,
  );
  const cw = $derived(wide ? (cards.length > 10 ? Math.round(full * 0.9) : full) : 64);
  const maxStep = $derived(wide ? cw + (cards.length > 10 ? 8 : 10) : cw / 2);
  const step = $derived(cards.length > 1 ? Math.max(18, Math.min(maxStep, (width - cw) / (cards.length - 1))) : 0);
  const cols = $derived(cards.length > 1 ? `repeat(${cards.length - 1}, ${step}px) ${cw}px` : `${cw}px`);

  const hints = $derived(settings.highlightPlayable);
  $effect(() => {
    if (!playing || (hints && selected && !h.legal.includes(selected))) selected = null;
  });

  function select(c: Card) {
    if (choosing) click(c);
    else if (playing && (!hints || h.legal.includes(c))) selected = c;
  }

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

  function label(c: Card) {
    const name = cardName(c, settings.deck);
    if (!hints || !playing) return name;
    return h.legal.includes(c) ? m.card_playable({ card: name }) : m.card_not_playable({ card: name });
  }

  function keydown(e: KeyboardEvent) {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
    const el = e.currentTarget;
    if (!(el instanceof HTMLElement)) return;
    const all = [...(el.closest('.hand')?.querySelectorAll<HTMLElement>('[role=option]') ?? [])];
    const i = all.indexOf(el) + (e.key === 'ArrowRight' ? 1 : -1);
    all[Math.max(0, Math.min(all.length - 1, i))]?.focus();
    e.preventDefault();
  }

  // phone: with ten cards only ~30px of each shows, so a finger slides along the hand and releasing picks the card under it
  let slide: { start: Card | null; at: Card | null } | null = $state(null);
  const cardAt = (x: number, y: number): Card | undefined => {
    const c = document.elementFromPoint(x, y)?.closest<HTMLElement>('[data-card]')?.dataset.card;
    return isCard(c) ? c : undefined;
  };
  function down(e: PointerEvent) {
    if (e.pointerType === 'mouse' || (!playing && !choosing)) return;
    const c = cardAt(e.clientX, e.clientY) ?? null;
    slide = { start: c, at: c };
  }
  function move(e: PointerEvent) {
    if (!slide) return;
    const c = cardAt(e.clientX, e.clientY);
    if (c && cards.includes(c)) slide.at = c;
  }
  function up() {
    // a release on the card it started on is an ordinary tap, which the click handler takes
    if (slide?.at && slide.at !== slide.start) select(slide.at);
    slide = null;
  }
</script>

<div
  class="hand"
  class:sliding={slide !== null}
  bind:clientWidth={width}
  role="listbox"
  tabindex="-1"
  aria-label={m.hand_label()}
  aria-multiselectable={choosing || undefined}
  style="--cw:{cw}px; --cw-full:{full}px; grid-template-columns:{cols}"
  onpointerdown={down}
  onpointermove={move}
  onpointerup={up}
  onpointercancel={() => (slide = null)}>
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
        picking={slide?.at === c && slide.at !== slide.start}
        ariaLabel={label(c)}
        onclick={() => click(c)}
        onkeydown={keydown} />
    </div>
  {/each}
</div>

<style>
  .hand {
    display: grid;
    justify-content: center;
    width: 100%;
    /* room for a lifted card (24% of its height) */
    padding-top: 24px;
    touch-action: pan-y;
  }
  /* desktop cards are taller, so the lift needs more room */
  @media (min-width: 1024px) {
    .hand {
      padding-top: calc(var(--cw) * 0.4);
      /* keeps the bar's height once the last card is played, so the table doesn't jump */
      min-height: calc(var(--cw-full) * 0.4 + var(--cw-full) / (var(--card-ratio)));
    }
  }
  .slot :global(.card) {
    --w: var(--cw);
  }
</style>
