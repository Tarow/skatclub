<script lang="ts">
  import type { Snippet } from 'svelte';
  import type { Me } from '../lib/api';
  import Avatar from './Avatar.svelte';
  import Brand from './Brand.svelte';

  let {
    me,
    route,
    onLogout,
    children,
  }: { me: Me; route: string; onLogout: () => void; children: Snippet } = $props();

  const links = [
    { href: '#/', label: 'Tische', match: (r: string) => r === '' || r === '#/' },
    { href: '#/stats', label: 'Statistik', match: (r: string) => r.startsWith('#/stats') },
    { href: '#/settings', label: 'Einstellungen', match: (r: string) => r.startsWith('#/settings') },
  ];
</script>

<div class="shell">
  <header class="nav">
    <Brand />
    <nav aria-label="Hauptnavigation">
      {#each links as l (l.href)}
        <a href={l.href} class:current={l.match(route)} aria-current={l.match(route) ? 'page' : undefined}>{l.label}</a>
      {/each}
    </nav>
    <div class="user">
      <a class="me" href="#/stats" title="Deine Statistik">
        <Avatar name={me.username} id={me.id} size="1.9rem" />
        <span>{me.username}</span>
      </a>
      <button class="logout" onclick={onLogout}>Abmelden</button>
    </div>
  </header>
  <main>
    {@render children()}
  </main>
</div>

<style>
  .shell {
    min-height: 100dvh;
    display: grid;
    grid-template-rows: auto 1fr;
  }
  .nav {
    display: flex;
    align-items: center;
    gap: var(--sp-8);
    height: 4rem;
    padding: 0 clamp(var(--sp-4), 4vw, var(--sp-10));
    border-bottom: 1px solid var(--c-border);
  }
  nav {
    display: flex;
    gap: var(--sp-1);
  }
  nav a {
    padding: var(--sp-2) var(--sp-3);
    border-radius: var(--r-pill);
    color: var(--c-text-2);
    font-size: var(--fs-md);
    font-weight: var(--fw-medium);
    text-decoration: none;
    transition:
      color var(--dur-2),
      background var(--dur-2);
  }
  nav a:hover {
    color: var(--c-text);
  }
  nav a.current {
    color: var(--c-text);
    background: var(--c-surface-2);
  }
  .user {
    margin-left: auto;
    display: flex;
    align-items: center;
    gap: var(--sp-3);
  }
  .me {
    display: flex;
    align-items: center;
    gap: var(--sp-2);
    text-decoration: none;
    font-weight: var(--fw-semibold);
    font-size: var(--fs-md);
  }
  .logout {
    border: 0;
    background: none;
    color: var(--c-text-3);
    font-size: var(--fs-sm);
    cursor: pointer;
    padding: var(--sp-2);
  }
  .logout:hover {
    color: var(--c-text);
  }
  main {
    width: 100%;
    max-width: 72rem;
    margin: 0 auto;
    padding: var(--sp-10) clamp(var(--sp-4), 4vw, var(--sp-10)) var(--sp-14);
  }
  @media (max-width: 720px) {
    .nav {
      height: auto;
      flex-wrap: wrap;
      gap: var(--sp-2) var(--sp-4);
      padding-block: var(--sp-3);
    }
    nav {
      order: 3;
      width: 100%;
      overflow-x: auto;
    }
    .me span {
      display: none;
    }
    main {
      padding-top: var(--sp-6);
    }
  }
</style>
