<script lang="ts" module>
  export const NAV_LINKS = [
    {
      href: '#/',
      label: 'Tische',
      short: 'Tische',
      match: (r: string) => r === '' || r === '#/' || r.startsWith('#/new') || r.startsWith('#/table'),
    },
    { href: '#/stats', label: 'Statistik', short: 'Statistik', match: (r: string) => r.startsWith('#/stats') },
    { href: '#/deck', label: 'Karten', short: 'Karten', match: (r: string) => r.startsWith('#/deck') },
    {
      href: '#/settings',
      label: 'Einstellungen',
      short: 'Einstell.',
      match: (r: string) => /^#\/(settings|account|admin)/.test(r),
    },
  ];
</script>

<script lang="ts">
  import type { Me } from '../lib/api';
  import Brand from './Brand.svelte';
  import Disc from './Disc.svelte';

  let { me, route, tone = 'cream' }: { me: Me; route: string; tone?: 'cream' | 'cobalt' } = $props();
</script>

<header class="top {tone}">
  <Brand />
  <nav aria-label="Hauptnavigation">
    {#each NAV_LINKS as l (l.href)}
      <a href={l.href} class:current={l.match(route)} aria-current={l.match(route) ? 'page' : undefined}>{l.label}</a>
    {/each}
  </nav>
  <a class="me" href="#/stats" aria-label="Deine Statistik, {me.displayName}">
    <Disc name={me.displayName} tone="you" size={40} />
  </a>
</header>

<style>
  .top {
    display: flex;
    align-items: center;
    gap: var(--sp-6);
    height: 72px;
    padding: 0 var(--sp-7);
  }
  nav {
    flex: 1;
    display: flex;
    justify-content: center;
    gap: 6px;
  }
  nav a {
    padding: 8px 16px;
    border-radius: 18px;
    color: var(--c-muted);
    font-size: 0.875rem;
    font-weight: 700;
    text-decoration: none;
  }
  nav a.current {
    background: var(--c-ink);
    color: var(--c-white);
  }
  .cobalt {
    --brand-disc: var(--c-table);
    color: var(--c-on-cobalt);
  }
  .cobalt nav a {
    color: var(--c-on-cobalt-2);
  }
  .cobalt nav a.current {
    background: var(--c-white);
    color: var(--c-ink);
  }
  .me {
    border-radius: 50%;
    text-decoration: none;
  }
  @media (max-width: 760px) {
    .top {
      display: none;
    }
  }
</style>
