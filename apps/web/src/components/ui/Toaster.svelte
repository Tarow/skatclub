<script lang="ts">
  import { m } from '../../paraglide/messages.js';
  import { fly } from 'svelte/transition';
  import { motion } from '../../lib/cardMotion';
  import { toasts } from '../../lib/toast.svelte';
</script>

<div class="toaster">
  {#each toasts.items as t (t.id)}
    <div
      class="toast {t.kind}"
      role={t.kind === 'error' ? 'alert' : 'status'}
      in:fly={{ y: -12, duration: motion(220) }}
      out:fly={{ y: -8, duration: motion(160) }}>
      <span class="dot" aria-hidden="true"></span>
      <span class="text">{t.text}</span>
      <button aria-label={m.close()} onclick={() => toasts.dismiss(t.id)}>
        <svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true">
          <path d="M6 6l12 12M18 6 6 18" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" />
        </svg>
      </button>
    </div>
  {/each}
</div>

<style>
  .toaster {
    position: fixed;
    left: 50%;
    top: var(--sp-4);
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
    padding: var(--sp-2) var(--sp-2) var(--sp-2) var(--sp-4);
    border: var(--bw) solid var(--line);
    border-radius: var(--r-tile);
    background: var(--surface);
    color: var(--ink);
    font-size: var(--fs-md);
    font-weight: 700;
    box-shadow: var(--sh-pop);
  }
  .text {
    flex: 1;
  }
  .dot {
    flex: none;
    width: 12px;
    height: 12px;
    border-radius: 50%;
    background: var(--table);
    box-shadow: 0 0 0 var(--bw-thin) var(--line);
  }
  .error .dot {
    background: var(--alert);
  }
  .success .dot {
    background: var(--surface);
  }
  button {
    display: grid;
    place-items: center;
    width: 36px;
    height: 36px;
    border: 0;
    border-radius: 50%;
    background: var(--selected);
    color: var(--ink);
    cursor: pointer;
  }
</style>
