<script lang="ts">
  import type { Snippet } from 'svelte';
  import { onDestroy } from 'svelte';

  let { children, scale = 2 }: { children: Snippet; scale?: number } = $props();

  const HOVER_DELAY = 180;
  const GAP = 8;

  // hover previews while the mouse stays on the cards; a click or tap pins the view until dismissed
  let mode = $state<'closed' | 'hover' | 'pinned'>('closed');
  let trigger: HTMLButtonElement;
  let pop: HTMLDivElement;
  let scaled: HTMLDivElement;
  let hoverTimer: ReturnType<typeof setTimeout> | undefined;

  // offset sizes, since the opening animation scales the popover
  function place() {
    const vw = document.documentElement.clientWidth;
    scaled.style.zoom = String(scale);
    const fit = (vw - 2 * GAP) / pop.offsetWidth;
    if (fit < 1) scaled.style.zoom = String(scale * fit);
    const t = trigger.getBoundingClientRect();
    const width = pop.offsetWidth;
    const height = pop.offsetHeight;
    const above = t.top - GAP - height;
    const top = above >= GAP ? above : Math.min(t.bottom + GAP, window.innerHeight - GAP - height);
    const left = Math.min(Math.max(GAP, t.left + t.width / 2 - width / 2), vw - GAP - width);
    pop.style.top = `${Math.max(GAP, top)}px`;
    pop.style.left = `${left}px`;
  }

  function close() {
    clearTimeout(hoverTimer);
    mode = 'closed';
  }

  $effect(() => {
    if (mode === 'closed') {
      if (pop.matches(':popover-open')) pop.hidePopover();
      return;
    }
    if (!pop.matches(':popover-open')) pop.showPopover();
    place();
    if (mode !== 'pinned') return;
    const outside = (e: PointerEvent) => {
      if (!(e.target instanceof Node) || !(trigger.contains(e.target) || pop.contains(e.target))) close();
    };
    const key = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      // keeps a surrounding dialog open
      e.preventDefault();
      e.stopPropagation();
      close();
      trigger.focus();
    };
    document.addEventListener('pointerdown', outside, true);
    document.addEventListener('keydown', key, true);
    window.addEventListener('scroll', close, true);
    window.addEventListener('resize', close);
    return () => {
      document.removeEventListener('pointerdown', outside, true);
      document.removeEventListener('keydown', key, true);
      window.removeEventListener('scroll', close, true);
      window.removeEventListener('resize', close);
    };
  });
  onDestroy(() => clearTimeout(hoverTimer));

  function enter(e: PointerEvent) {
    if (e.pointerType !== 'mouse' || mode !== 'closed') return;
    hoverTimer = setTimeout(() => (mode = 'hover'), HOVER_DELAY);
  }
  function leave() {
    clearTimeout(hoverTimer);
    if (mode === 'hover') mode = 'closed';
  }
  function toggle() {
    clearTimeout(hoverTimer);
    mode = mode === 'pinned' ? 'closed' : 'pinned';
  }
</script>

<button
  bind:this={trigger}
  type="button"
  class="zoom"
  aria-expanded={mode !== 'closed'}
  onpointerenter={enter}
  onpointerleave={leave}
  onclick={toggle}>
  {@render children()}
</button>
<!-- a copy of the cards, scaled up; aria-hidden since the trigger already names them.
     Only rendered while open so the DOM never holds a duplicate of the cards. -->
<div bind:this={pop} popover="manual" class="pop" class:pinned={mode === 'pinned'} aria-hidden="true" onclick={close}>
  <div bind:this={scaled}>
    {#if mode !== 'closed'}{@render children()}{/if}
  </div>
</div>

<style>
  .zoom {
    display: block;
    padding: 0;
    border: 0;
    border-radius: 6px;
    background: none;
    color: inherit;
    font: inherit;
    text-align: inherit;
    cursor: zoom-in;
  }
  .zoom[aria-expanded='true'] {
    cursor: zoom-out;
  }
  .zoom:focus-visible {
    outline: 3px solid var(--card-focus, var(--ink));
    outline-offset: 4px;
  }
  .pop {
    position: fixed;
    inset: auto;
    margin: 0;
    padding: 12px 14px 16px;
    border: var(--bw) solid var(--line);
    border-radius: var(--r-field);
    background: var(--surface);
    color: var(--ink);
    box-shadow: 0 18px 40px rgb(0 0 0 / 0.3);
    overflow: visible;
    pointer-events: none;
  }
  .pop.pinned {
    pointer-events: auto;
    cursor: zoom-out;
  }
  .pop:popover-open {
    animation: zoom-in var(--dur-lift) var(--ease-out);
  }
  @keyframes zoom-in {
    from {
      opacity: 0;
      transform: scale(0.9);
    }
  }
</style>
