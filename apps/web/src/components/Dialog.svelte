<script lang="ts">
  import { m } from '../paraglide/messages.js';
  import type { Snippet } from 'svelte';

  let {
    open = $bindable(false),
    title,
    children,
    footer,
    sheet = false,
  }: {
    open?: boolean;
    title: string;
    children: Snippet;
    footer?: Snippet;
    /** read-only content: focus lands on the title, and on phones a grabber drags the sheet down to close */
    sheet?: boolean;
  } = $props();

  const uid = $props.id();
  let el: HTMLDialogElement;
  let titleEl: HTMLHeadingElement;
  $effect(() => {
    if (open && !el.open) {
      el.showModal();
      if (sheet) titleEl.focus();
    } else if (!open && el.open) el.close();
  });

  let dragFrom: number | null = null;
  let dragY = $state(0);
  function dragStart(e: PointerEvent) {
    if (!sheet || (e.target instanceof Element && e.target.closest('button'))) return;
    dragFrom = e.clientY;
    if (e.currentTarget instanceof Element) e.currentTarget.setPointerCapture(e.pointerId);
  }
  function dragMove(e: PointerEvent) {
    if (dragFrom !== null) dragY = Math.max(0, e.clientY - dragFrom);
  }
  function dragEnd() {
    if (dragFrom === null) return;
    if (dragY > 80) open = false;
    dragFrom = null;
    dragY = 0;
  }
</script>

<!-- a bottom sheet on phones, a centred card on larger screens -->
<dialog
  bind:this={el}
  onclose={() => (open = false)}
  onclick={(e) => e.target === el && (open = false)}
  aria-labelledby="{uid}-title"
  style:translate={dragY ? `0 ${dragY}px` : undefined}>
  <div class="inner">
    <!-- dragging is a touch shortcut; the close button and Esc do the same -->
    <!-- svelte-ignore a11y_no_static_element_interactions -->
    <header
      class:grab={sheet}
      onpointerdown={dragStart}
      onpointermove={dragMove}
      onpointerup={dragEnd}
      onpointercancel={dragEnd}>
      {#if sheet}<span class="grabber" aria-hidden="true"></span>{/if}
      <h2 id="{uid}-title" bind:this={titleEl} tabindex="-1">{title}</h2>
      <button class="x" aria-label={m.close()} onclick={() => (open = false)}>
        <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
          <path d="M6 6l12 12M18 6 6 18" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" />
        </svg>
      </button>
    </header>
    <div class="body">{@render children()}</div>
    {#if footer}<footer>{@render footer()}</footer>{/if}
  </div>
</dialog>

<style>
  dialog {
    width: min(28rem, calc(100vw - 2rem));
    max-height: calc(100dvh - 2rem);
    padding: 0;
    border: var(--bw) solid var(--line);
    border-radius: var(--r-sheet);
    background: var(--paper);
    color: var(--ink);
    box-shadow: var(--sh-pop);
  }
  dialog::backdrop {
    background: var(--scrim);
  }
  dialog[open] {
    animation: dlg-in var(--dur-fade) var(--ease-out);
  }
  @keyframes dlg-in {
    from {
      opacity: 0;
      transform: translateY(16px);
    }
  }
  .inner {
    display: grid;
    max-height: inherit;
    grid-template-rows: auto 1fr auto;
  }
  header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--sp-3);
    padding: var(--sp-5) var(--sp-5) var(--sp-2);
  }
  h2 {
    font-size: var(--fs-2xl);
    font-stretch: var(--wdth-title);
  }
  h2:focus {
    outline: none;
  }
  .grabber {
    display: none;
  }
  .x {
    display: grid;
    place-items: center;
    width: var(--tap);
    height: var(--tap);
    border: var(--bw) solid var(--line);
    box-shadow: var(--shadow);
    border-radius: 50%;
    background: var(--surface);
    cursor: pointer;
  }
  .body {
    padding: var(--sp-2) var(--sp-5) var(--sp-5);
    overflow: auto;
  }
  footer {
    display: flex;
    gap: var(--sp-3);
    padding: 0 var(--sp-5) var(--sp-5);
  }
  footer > :global(*) {
    flex: 1;
  }
  @media (max-width: 600px) {
    dialog {
      width: 100vw;
      max-width: 100vw;
      margin: auto 0 0;
      border-width: var(--bw) 0 0;
      border-radius: var(--r-sheet) var(--r-sheet) 0 0;
      box-shadow: none;
    }
    header.grab {
      position: relative;
      padding-top: calc(var(--sp-5) + 6px);
      touch-action: none;
    }
    .grabber {
      display: block;
      position: absolute;
      top: 12px;
      left: 50%;
      width: 44px;
      height: 5px;
      margin-left: -22px;
      border-radius: 3px;
      background: var(--line-soft);
    }
  }
</style>
