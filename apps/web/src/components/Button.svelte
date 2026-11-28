<script lang="ts">
  import type { Snippet } from 'svelte';
  import type { HTMLButtonAttributes } from 'svelte/elements';

  let {
    variant = 'secondary',
    size = 'md',
    tone = 'dark',
    block = false,
    children,
    ...rest
  }: HTMLButtonAttributes & {
    variant?: 'primary' | 'secondary' | 'ghost' | 'danger' | 'quiet';
    size?: 'sm' | 'md' | 'lg';
    /** 'felt' adapts secondary/ghost styles for use on the green table */
    tone?: 'dark' | 'felt' | 'light';
    block?: boolean;
    children: Snippet;
  } = $props();
</script>

<button type="button" class="btn {variant} {size} tone-{tone}" class:block {...rest}>
  {@render children()}
</button>

<style>
  .btn {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: var(--sp-2);
    border: 0;
    border-radius: var(--r-pill);
    font-weight: var(--fw-semibold);
    letter-spacing: var(--tracking-label);
    line-height: 1;
    white-space: nowrap;
    cursor: pointer;
    transition:
      background var(--dur-2) var(--ease-out),
      color var(--dur-2),
      box-shadow var(--dur-2),
      transform var(--dur-1);
  }
  .btn:active:not(:disabled) {
    transform: translateY(1px) scale(0.99);
  }
  .btn:disabled {
    opacity: 0.4;
    cursor: default;
  }
  .block {
    width: 100%;
  }
  .sm {
    height: 2rem;
    padding: 0 var(--sp-3);
    font-size: var(--fs-sm);
  }
  .md {
    height: 2.5rem;
    padding: 0 var(--sp-5);
    font-size: var(--fs-md);
  }
  .lg {
    height: 3rem;
    padding: 0 var(--sp-6);
    font-size: var(--fs-lg);
  }

  .primary {
    background: var(--c-gold);
    color: var(--c-on-gold);
    box-shadow: inset 0 1px 0 rgb(255 255 255 / 0.25), 0 1px 2px rgb(0 0 0 / 0.3);
  }
  .primary:hover:not(:disabled) {
    background: var(--c-gold-strong);
  }

  .secondary {
    background: var(--c-surface-3);
    color: var(--c-text);
    box-shadow: inset 0 0 0 1px var(--c-border);
  }
  .secondary:hover:not(:disabled) {
    background: #33403a;
  }
  .secondary.tone-felt {
    background: rgb(255 255 255 / 0.1);
    color: var(--c-on-felt);
    box-shadow: inset 0 0 0 1px rgb(255 255 255 / 0.1);
  }
  .secondary.tone-felt:hover:not(:disabled) {
    background: rgb(255 255 255 / 0.16);
  }
  .secondary.tone-light {
    background: #ebe7dc;
    color: var(--c-ink);
    box-shadow: none;
  }
  .secondary.tone-light:hover:not(:disabled) {
    background: #e1dccf;
  }

  .ghost {
    background: transparent;
    color: var(--c-text);
    box-shadow: inset 0 0 0 1px var(--c-border-strong);
  }
  .ghost:hover:not(:disabled) {
    background: rgb(255 255 255 / 0.05);
  }
  .ghost.tone-felt {
    color: var(--c-on-felt);
    box-shadow: inset 0 0 0 1px rgb(255 255 255 / 0.22);
  }
  .ghost.tone-light {
    color: var(--c-ink);
    box-shadow: inset 0 0 0 1px rgb(32 39 34 / 0.18);
  }
  .ghost.tone-light:hover:not(:disabled) {
    background: rgb(32 39 34 / 0.04);
  }

  .quiet {
    background: transparent;
    color: var(--c-text-2);
    padding-inline: var(--sp-2);
  }
  .quiet:hover:not(:disabled) {
    color: var(--c-text);
  }

  .danger {
    background: var(--c-danger);
    color: #fff;
  }
  .danger:hover:not(:disabled) {
    background: #c84d44;
  }
</style>
