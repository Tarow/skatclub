<script lang="ts">
  import { chooseLocale, locale, type Locale } from '../../lib/i18n.svelte';

  let {
    variant = 'compact',
    signedIn = false,
    onchange,
  }: {
    /** compact: DE | EN pill (sign-in screens); full: Deutsch | English (settings) */
    variant?: 'compact' | 'full';
    signedIn?: boolean;
    onchange?: (l: Locale) => void;
  } = $props();

  // each language is named in its own language, so the control is found whichever one is showing
  const OPTIONS: { id: Locale; short: string; name: string }[] = [
    { id: 'de', short: 'DE', name: 'Deutsch' },
    { id: 'en', short: 'EN', name: 'English' },
  ];

  function pick(l: Locale) {
    if (l === locale()) return;
    chooseLocale(l, signedIn);
    onchange?.(l);
  }
</script>

<div class="switch-lang {variant}" role="group" aria-label="Sprache / Language">
  {#each OPTIONS as o (o.id)}
    <button
      type="button"
      lang={o.id}
      aria-pressed={locale() === o.id}
      aria-label={variant === 'compact' ? o.name : undefined}
      class:on={locale() === o.id}
      onclick={() => pick(o.id)}>
      {variant === 'compact' ? o.short : o.name}
    </button>
  {/each}
</div>

<style>
  @import '../../styles/breakpoints.css';

  .switch-lang {
    display: grid;
    grid-template-columns: 1fr 1fr;
    border-radius: var(--r-pill);
  }
  button {
    display: grid;
    place-items: center;
    border: 0;
    border-radius: var(--r-pill);
    background: transparent;
    font-family: inherit;
    font-weight: 800;
    cursor: pointer;
    transition:
      background var(--dur-ring),
      color var(--dur-ring);
  }

  /* the sign-in pill; a parent can recolour it for the table-coloured hero through these properties */
  .compact {
    padding: 2px;
    border: var(--bw-thin) solid var(--ls-frame, var(--line));
    background: var(--ls-bg, var(--surface));
  }
  .compact button {
    height: 32px;
    min-width: 44px;
    padding: 0 10px;
    font-size: 0.8125rem;
    color: var(--ls-fg, var(--ink));
  }
  .compact button.on {
    background: var(--ls-on-bg, var(--fill));
    color: var(--ls-on-fg, var(--onFill));
  }

  .full {
    padding: 3px;
    border: var(--bw) solid var(--line);
    box-shadow: var(--shadow);
    background: var(--surface);
  }
  .full button {
    height: 42px;
    padding: 0 14px;
    font-size: 0.875rem;
    color: var(--ink);
  }
  .full button.on {
    background: var(--fill);
    color: var(--onFill);
  }
  @media (--phone) {
    .full button {
      height: 36px;
    }
  }
</style>
