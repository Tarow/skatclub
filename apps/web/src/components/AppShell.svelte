<script lang="ts">
  import type { Snippet } from 'svelte';
  import type { Me } from '../lib/api';
  import Brand from './Brand.svelte';
  import Disc from './Disc.svelte';

  let { me, route, children }: { me: Me; route: string; children: Snippet } = $props();

  const links = [
    { href: '#/', label: 'Tische', short: 'Tische', match: (r: string) => r === '' || r === '#/' || r.startsWith('#/new') },
    { href: '#/stats', label: 'Statistik', short: 'Statistik', match: (r: string) => r.startsWith('#/stats') },
    { href: '#/deck', label: 'Karten', short: 'Karten', match: (r: string) => r.startsWith('#/deck') },
    { href: '#/settings', label: 'Einstellungen', short: 'Einstell.', match: (r: string) => r.startsWith('#/settings') },
  ];
</script>

<div class="shell">
  <header class="top">
    <Brand />
    <nav aria-label="Hauptnavigation">
      {#each links as l (l.href)}
        <a href={l.href} class:current={l.match(route)} aria-current={l.match(route) ? 'page' : undefined}>{l.label}</a>
      {/each}
    </nav>
    <a class="me" href="#/stats" aria-label="Deine Statistik, {me.username}">
      <Disc name={me.username} tone="you" size={40} />
    </a>
  </header>

  <main>
    {@render children()}
  </main>

  <nav class="tabs" aria-label="Hauptnavigation">
    {#each links as l (l.href)}
      <a href={l.href} class:current={l.match(route)} aria-current={l.match(route) ? 'page' : undefined}>
        {#if l.match(route)}<span aria-hidden="true">●</span>{/if}{l.short}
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
  .top {
    display: flex;
    align-items: center;
    gap: var(--sp-6);
    height: 72px;
    padding: 0 var(--sp-7);
  }
  .top nav {
    flex: 1;
    display: flex;
    justify-content: center;
    gap: 6px;
  }
  .top nav a {
    padding: 8px 16px;
    border-radius: 18px;
    color: var(--c-muted);
    font-size: 0.875rem;
    font-weight: 700;
    text-decoration: none;
  }
  .top nav a.current {
    background: var(--c-ink);
    color: var(--c-white);
  }
  .me {
    border-radius: 50%;
  }
  main {
    width: 100%;
    max-width: 80rem;
    margin: 0 auto;
    padding: var(--sp-2) var(--sp-7) var(--sp-10);
  }
  .tabs {
    display: none;
  }

  @media (max-width: 760px) {
    .shell {
      grid-template-rows: 1fr auto;
    }
    .top {
      display: none;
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
