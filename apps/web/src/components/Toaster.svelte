<script lang="ts">
  import { fly } from 'svelte/transition';
  import { toasts } from '../lib/toast.svelte';
</script>

<div class="toaster" aria-live="polite">
  {#each toasts.items as t (t.id)}
    <div class="toast {t.kind}" role={t.kind === 'error' ? 'alert' : 'status'} in:fly={{ y: -12, duration: 220 }} out:fly={{ y: -8, duration: 160 }}>
      <span class="dot" aria-hidden="true"></span>
      <span>{t.text}</span>
      <button aria-label="Schließen" onclick={() => toasts.dismiss(t.id)}>
        <svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18" stroke="currentColor" stroke-width="2" stroke-linecap="round" /></svg>
      </button>
    </div>
  {/each}
</div>

<style>
  .toaster {
    position: fixed;
    left: 50%;
    top: calc(3.75rem + var(--sp-3));
    transform: translateX(-50%);
    z-index: var(--z-toast);
    display: grid;
    gap: var(--sp-2);
    width: min(28rem, calc(100vw - 2rem));
    pointer-events: none;
  }
  .toast {
    pointer-events: auto;
    display: flex;
    align-items: center;
    gap: var(--sp-3);
    padding: var(--sp-3) var(--sp-3) var(--sp-3) var(--sp-4);
    border-radius: var(--r-md);
    background: var(--c-surface-2);
    color: var(--c-text);
    font-size: var(--fs-md);
    box-shadow:
      inset 0 0 0 1px var(--c-border-strong),
      var(--sh-3);
  }
  .toast > span:nth-child(2) {
    flex: 1;
  }
  .dot {
    width: 0.5rem;
    height: 0.5rem;
    border-radius: 50%;
    background: var(--c-gold);
    flex: none;
  }
  .error .dot {
    background: var(--c-danger);
  }
  .success .dot {
    background: var(--c-success);
  }
  button {
    display: grid;
    place-items: center;
    width: 1.75rem;
    height: 1.75rem;
    border: 0;
    border-radius: var(--r-pill);
    background: transparent;
    color: var(--c-text-3);
    cursor: pointer;
  }
  button:hover {
    color: var(--c-text);
    background: rgb(255 255 255 / 0.06);
  }
</style>
