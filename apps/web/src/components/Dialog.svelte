<script lang="ts">
  import type { Snippet } from 'svelte';

  let {
    open = $bindable(false),
    title,
    width = '30rem',
    dismissible = true,
    children,
    footer,
  }: {
    open?: boolean;
    title: string;
    width?: string;
    dismissible?: boolean;
    children: Snippet;
    footer?: Snippet;
  } = $props();

  let el: HTMLDialogElement;
  $effect(() => {
    if (open && !el.open) el.showModal();
    else if (!open && el.open) el.close();
  });
</script>

<dialog
  bind:this={el}
  style="--w:{width}"
  onclose={() => (open = false)}
  oncancel={(e) => !dismissible && e.preventDefault()}
  onclick={(e) => dismissible && e.target === el && (open = false)}
  aria-labelledby="dlg-title"
>
  <div class="inner">
    <header>
      <h2 id="dlg-title">{title}</h2>
      {#if dismissible}
        <button class="x" aria-label="Schließen" onclick={() => (open = false)}>
          <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" /></svg>
        </button>
      {/if}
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
    border: 0;
    border-radius: var(--r-lg);
    background: var(--c-surface);
    color: var(--c-text);
    box-shadow:
      inset 0 0 0 1px var(--c-border),
      var(--sh-3);
  }
  dialog[open] {
    animation: dlg-in var(--dur-3) var(--ease-out);
  }
  dialog::backdrop {
    background: rgb(6 10 8 / 0.6);
    backdrop-filter: blur(2px);
  }
  dialog[open]::backdrop {
    animation: fade var(--dur-3) var(--ease-out);
  }
  @keyframes dlg-in {
    from {
      opacity: 0;
      transform: translateY(8px) scale(0.985);
    }
  }
  @keyframes fade {
    from {
      opacity: 0;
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
    padding: var(--sp-5) var(--sp-6) var(--sp-3);
  }
  h2 {
    font-size: var(--fs-xl);
  }
  .x {
    display: grid;
    place-items: center;
    width: 2rem;
    height: 2rem;
    border: 0;
    border-radius: var(--r-pill);
    background: transparent;
    color: var(--c-text-2);
    cursor: pointer;
  }
  .x:hover {
    background: var(--c-surface-2);
    color: var(--c-text);
  }
  .body {
    padding: var(--sp-2) var(--sp-6) var(--sp-6);
    overflow: auto;
  }
  footer {
    display: flex;
    justify-content: flex-end;
    gap: var(--sp-2);
    padding: var(--sp-4) var(--sp-6);
    border-top: 1px solid var(--c-border);
  }
</style>
