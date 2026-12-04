<script lang="ts">
  import { m } from '../paraglide/messages.js';
  import type { Snippet } from 'svelte';

  let {
    open = $bindable(false),
    title,
    width = '28rem',
    children,
    footer,
  }: {
    open?: boolean;
    title: string;
    width?: string;
    children: Snippet;
    footer?: Snippet;
  } = $props();

  const uid = $props.id();
  let el: HTMLDialogElement;
  $effect(() => {
    if (open && !el.open) el.showModal();
    else if (!open && el.open) el.close();
  });
</script>

<!-- a bottom sheet on phones, a centred card on larger screens -->
<dialog
  bind:this={el}
  style="--w:{width}"
  onclose={() => (open = false)}
  onclick={(e) => e.target === el && (open = false)}
  aria-labelledby="{uid}-title">
  <div class="inner">
    <header>
      <h2 id="{uid}-title">{title}</h2>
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
    width: min(var(--w), calc(100vw - 2rem));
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

    font-family: var(--font-display);
    font-stretch: var(--wdth-title);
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
  }
</style>
