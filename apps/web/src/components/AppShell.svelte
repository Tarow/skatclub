<script lang="ts">
  import type { Snippet } from 'svelte';
  import type { Me } from '../lib/api';
  import { m } from '../paraglide/messages.js';
  import TopBar, { NAV_LINKS as links } from './TopBar.svelte';

  let { me, route, children }: { me: Me; route: string; children: Snippet } = $props();
</script>

<div class="shell">
  <TopBar {me} {route} />

  <main>
    {@render children()}
  </main>

  <nav class="tabs" aria-label={m.nav_main()}>
    {#each links as l (l.href)}
      <a href={l.href} class:current={l.match(route)} aria-current={l.match(route) ? 'page' : undefined}>
        {#if l.match(route)}<span aria-hidden="true">●</span>{/if}{l.short()}
      </a>
    {/each}
  </nav>
</div>

<style>
  .shell {
    min-height: 100dvh;
    display: grid;
    grid-template-rows: auto 1fr auto;
  }
  main {
    width: 100%;
    max-width: 80rem;
    margin: 0 auto;
    padding: var(--sp-1) var(--sp-7) var(--sp-10);
  }
  .tabs {
    display: none;
  }

  @media (max-width: 760px) {
    .shell {
      grid-template-rows: 1fr auto;
      /* height of the sticky tab bar below; bottom-pinned actions sit on top of it */
      --tabbar-h: calc(var(--sp-2) + var(--tap) + var(--sp-4) + env(safe-area-inset-bottom));
    }
    main {
      display: flex;
      flex-direction: column;
      padding: calc(env(safe-area-inset-top) + var(--sp-4)) var(--sp-4) var(--sp-4);
    }
    .tabs {
      position: sticky;
      bottom: 0;
      z-index: var(--z-nav);
      display: grid;
      grid-template-columns: repeat(4, 1fr);
      padding: var(--sp-2) var(--sp-2) calc(env(safe-area-inset-bottom) + var(--sp-4));
      background: var(--c-cream);
    }
    .tabs a {
      display: flex;
      align-items: center;
      justify-content: center;
      gap: 4px;
      min-height: var(--tap);
      color: var(--c-muted);
      font-size: var(--fs-sm);
      font-weight: 700;
      text-decoration: none;
    }
    .tabs a.current {
      color: var(--c-ink);
      font-weight: 900;
    }
  }
</style>
