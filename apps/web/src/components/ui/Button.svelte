<script lang="ts">
  import type { Snippet } from 'svelte';
  import type { HTMLAnchorAttributes, HTMLButtonAttributes } from 'svelte/elements';

  let {
    variant = 'secondary',
    size = 'md',
    block = false,
    href,
    children,
    ...rest
  }: HTMLButtonAttributes & {
    /** you: yellow, only for your own main action (your bid, Re!) */
    /** alert: outline in the alert colour, only for destructive actions */
    variant?: 'primary' | 'secondary' | 'you' | 'light' | 'dashed' | 'alert' | 'outline';
    size?: 'sm' | 'md' | 'lg';
    block?: boolean;
    /** renders a link that looks like the button */
    href?: string;
    children: Snippet;
  } = $props();
</script>

{#if href}
  <a {href} class="btn {variant} {size}" class:block {...rest as HTMLAnchorAttributes}>{@render children()}</a>
{:else}
  <button type="button" class="btn {variant} {size}" class:block {...rest}>
    {@render children()}
  </button>
{/if}

<style>
  .btn {
    text-decoration: none;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: var(--sp-2);
    border: var(--bw) solid var(--line);
    border-radius: var(--r-pill);
    font-weight: 800;
    line-height: 1;
    white-space: nowrap;
    cursor: pointer;
    transition:
      transform var(--dur-lift) var(--ease-out),
      box-shadow var(--dur-lift) var(--ease-out),
      background var(--dur-lift);
  }
  .btn.btn:disabled {
    border-color: var(--btn-off-line);
    background: var(--btn-off-bg);
    color: var(--btn-off-text);
    opacity: var(--btn-off-opacity);
    box-shadow: none;
    cursor: not-allowed;
  }
  /* blocked rather than just inactive, e.g. unlinking the only sign-in */
  .btn.dashed:disabled {
    border-style: dashed;
    border-color: var(--disabled);
    background: transparent;
    color: var(--muted);
    opacity: 1;
  }
  .block {
    width: 100%;
  }
  .sm {
    height: var(--tap);
    border-radius: calc(var(--tap) / 2 * var(--radius-scale));
    padding: 0 22px;
    font-size: var(--fs-md);
  }
  .md {
    height: var(--btn-h);
    padding: 0 var(--sp-6);
    font-size: 1rem;
  }
  .lg {
    height: var(--btn-h-lg);
    padding: 0 22px;
    font-size: var(--fs-lg);
  }

  .primary {
    background: var(--fill);
    color: var(--onFill);
  }
  .secondary {
    background: var(--surface);
    color: var(--ink);
  }
  .you {
    background: var(--you);
    color: var(--onAccent);
    font-weight: 900;
    font-family: var(--font-display);
    box-shadow: var(--sh-pop);
  }
  .lg.you {
    font-size: 1.125rem;
  }
  .you:active:not(:disabled) {
    transform: translateY(3px);
    box-shadow: 0 1px 0 var(--ink);
  }
  /* surface pill without outline, for table-coloured backgrounds */
  .light {
    background: var(--surface);
    color: var(--ink);
    border-color: transparent;
  }
  /* an alternative path next to a main action, e.g. playing as a guest */
  .outline {
    background: transparent;
    color: var(--ink);
  }
  .alert {
    background: var(--surface);
    color: var(--alert);
    border-color: var(--alert);
  }
  .dashed {
    background: transparent;
    color: var(--muted);
    border-style: dashed;
    border-color: var(--disabled);
  }
  .primary:active:not(:disabled),
  .secondary:active:not(:disabled),
  .alert:active:not(:disabled),
  .outline:active:not(:disabled),
  .light:active:not(:disabled) {
    transform: translateY(1px);
  }
</style>
