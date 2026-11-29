<script lang="ts">
  import type { TableSettings, TableSummary } from '@skat/engine';
  import { onMount } from 'svelte';
  import { api, type Me } from '../lib/api';
  import Button from './Button.svelte';
  import Dialog from './Dialog.svelte';
  import Disc from './Disc.svelte';

  let { me }: { me: Me } = $props();
  let tables = $state<TableSummary[] | null>(null);
  let codeOpen = $state(false);
  let code = $state('');

  async function load() {
    tables = await api<TableSummary[]>('/api/tables').catch(() => tables ?? []);
  }

  onMount(() => {
    load();
    const t = setInterval(load, 5000);
    return () => clearInterval(t);
  });

  const mine = $derived(tables?.find((t) => t.hostName === me.username) ?? null);
  const others = $derived(tables?.filter((t) => t !== mine) ?? []);
  const rules = (s: TableSettings) =>
    [s.ramsch && 'Ramsch', s.bock && 'Bock', s.kontra && 'Kontra/Re'].filter(Boolean).join(' · ');
  const status = (t: TableSummary) =>
    t.status === 'playing' ? `läuft · ${t.members} am Tisch` : t.members < 3 ? `wartet · noch ${3 - t.members}` : `wartet · ${t.members} da`;

  function join(e: SubmitEvent) {
    e.preventDefault();
    const id = code.replace(/\D/g, '');
    if (id) location.hash = `#/table/${id}`;
  }
</script>

{#snippet dots(n: number, size: number)}
  <span class="dots" aria-hidden="true">
    {#each Array(Math.max(n, 3)) as _, i (i)}
      <span class:empty={i >= n} style="--d:{size}px"></span>
    {/each}
  </span>
{/snippet}

<section class="lobby">
  <header>
    <h1 class="display">Tische</h1>
    <span class="me"><Disc name={me.username} tone="you" size={44} /></span>
    <div class="desk-actions">
      <Button size="sm" onclick={() => (codeOpen = true)}>Code</Button>
      <Button size="sm" variant="primary" onclick={() => (location.hash = '#/new')}>Tisch eröffnen</Button>
    </div>
  </header>

  {#if tables === null}
    <div class="grid" aria-busy="true"><div class="skeleton hero"></div><div class="skeleton"></div><div class="skeleton"></div></div>
  {:else if tables.length === 0}
    <div class="hero empty on-cobalt">
      <h2>Noch kein Tisch offen</h2>
      <p>Eröffne einen Tisch und teile den Link mit deiner Runde. Ab drei Leuten geht es los.</p>
    </div>
  {:else}
    <div class="grid">
      {#if mine}
        <a class="hero on-cobalt" href="#/table/{mine.id}">
          <span class="row">
            <span class="badge">Dein Tisch{mine.status === 'playing' ? ' · läuft' : ''}</span>
            {@render dots(mine.members, 14)}
          </span>
          <strong class="name">{mine.name}</strong>
          <span class="meta">{mine.members} am Tisch{rules(mine.settings) ? ` · ${rules(mine.settings)}` : ''}</span>
          <span class="go">{mine.status === 'playing' ? 'Weiterspielen' : 'Zum Tisch'}</span>
        </a>
      {/if}
      {#each others as t, i (t.id)}
        {#if t.status === 'playing'}
          <a class="running" href="#/table/{t.id}">
            <span class="txt"><strong>{t.name}</strong><span>{status(t)} · {t.hostName}</span></span>
            <span class="watch">Zuschauen</span>
          </a>
        {:else}
          <a class="tile" class:alt={i % 2 === 1} href="#/table/{t.id}">
            {@render dots(t.members, 12)}
            <strong>{t.name}</strong>
            <span>{status(t)}</span>
          </a>
        {/if}
      {/each}
    </div>
  {/if}

  <div class="phone-actions">
    <Button onclick={() => (codeOpen = true)}>Code</Button>
    <Button variant="primary" onclick={() => (location.hash = '#/new')}>Tisch eröffnen</Button>
  </div>
</section>

<Dialog bind:open={codeOpen} title="Mit Code beitreten">
  <form id="join" class="join" onsubmit={join}>
    <label class="field">
      <span class="field-label">Tischnummer</span>
      <input bind:value={code} inputmode="numeric" autocomplete="off" placeholder="z. B. 12" />
      <span class="field-hint">Die Nummer steht im Warteraum des Tisches.</span>
    </label>
  </form>
  {#snippet footer()}
    <Button variant="primary" type="submit" form="join" disabled={!code.replace(/\D/g, '')}>Beitreten</Button>
  {/snippet}
</Dialog>

<style>
  .lobby {
    display: flex;
    flex-direction: column;
    gap: var(--sp-3);
  }
  header {
    display: flex;
    align-items: center;
    gap: var(--sp-4);
    padding: var(--sp-4) 2px var(--sp-2);
  }
  h1 {
    flex: 1;
    font-size: var(--fs-4xl);
  }
  .me {
    display: none;
  }
  .desk-actions {
    display: flex;
    gap: var(--sp-2);
  }
  .grid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(15rem, 1fr));
    gap: 10px;
  }
  a {
    text-decoration: none;
  }
  .hero {
    grid-column: 1 / -1;
    display: flex;
    flex-direction: column;
    gap: 10px;
    padding: 18px;
    border-radius: 26px;
    background: var(--c-cobalt);
    color: var(--c-on-cobalt);
  }
  .hero .row {
    display: flex;
    justify-content: space-between;
    align-items: center;
  }
  .badge {
    padding: 4px 10px;
    border-radius: 12px;
    background: var(--c-you);
    color: var(--c-ink);
    font-size: var(--fs-xs);
    font-weight: 700;
  }
  .hero .dots span {
    background: var(--c-white);
  }
  .hero .dots span.empty {
    background: transparent;
    box-shadow: inset 0 0 0 2px var(--c-white);
  }
  .name {
    font-size: var(--fs-2xl);
    font-weight: 900;
    font-stretch: var(--wdth-title);
    line-height: 1.05;
    hyphens: auto;
  }
  .meta {
    font-size: var(--fs-sm);
    color: var(--c-on-cobalt-2);
  }
  .go {
    display: grid;
    place-items: center;
    height: 50px;
    margin-top: 4px;
    border: var(--bw) solid var(--c-ink);
    border-radius: 25px;
    background: var(--c-you);
    color: var(--c-ink);
    font-size: 1rem;
    font-weight: 900;
  }
  .hero.empty h2 {
    font-size: var(--fs-2xl);
    font-stretch: var(--wdth-title);
  }
  .hero.empty p {
    color: var(--c-on-cobalt-2);
    line-height: 1.45;
  }
  .tile {
    display: flex;
    flex-direction: column;
    gap: 8px;
    padding: 16px;
    border: var(--bw) solid var(--c-ink);
    border-radius: 26px;
    background: var(--c-tomato);
    color: var(--c-ink);
  }
  .tile.alt {
    background: var(--c-white);
  }
  .tile strong {
    font-size: 1.125rem;
    font-weight: 900;
    line-height: 1.1;
  }
  .tile > span:last-child {
    font-size: var(--fs-sm);
    font-weight: 600;
  }
  .dots {
    display: flex;
    gap: 4px;
  }
  .dots span {
    width: var(--d);
    height: var(--d);
    border-radius: 50%;
    background: var(--c-ink);
  }
  .dots span.empty {
    background: transparent;
    box-shadow: inset 0 0 0 2px var(--c-ink);
  }
  .running {
    grid-column: 1 / -1;
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: var(--sp-3);
    padding: 16px 18px;
    border-radius: 26px;
    background: var(--c-ink);
    color: var(--c-white);
  }
  .txt {
    display: flex;
    flex-direction: column;
    gap: 4px;
  }
  .txt strong {
    font-size: 1.125rem;
    font-weight: 900;
  }
  .txt span {
    font-size: var(--fs-sm);
    color: var(--c-on-ink-2);
  }
  .watch {
    padding: 6px 12px;
    border: var(--bw-thin) solid var(--c-white);
    border-radius: 16px;
    font-size: var(--fs-sm);
    font-weight: 700;
  }
  .running:focus-visible {
    outline-color: var(--c-cobalt);
  }
  .skeleton {
    height: 8rem;
    border-radius: 26px;
    background: linear-gradient(90deg, var(--c-line), var(--c-white), var(--c-line));
    background-size: 200% 100%;
    animation: shimmer 1.4s linear infinite;
  }
  .skeleton.hero {
    height: 12rem;
  }
  @keyframes shimmer {
    to {
      background-position: -200% 0;
    }
  }
  .phone-actions {
    display: none;
  }
  .join {
    display: grid;
  }

  @media (max-width: 760px) {
    .lobby {
      flex: 1;
    }
    header {
      padding-top: 0;
    }
    .me {
      display: block;
    }
    .desk-actions {
      display: none;
    }
    .grid {
      grid-template-columns: 1fr 1fr;
    }
    .phone-actions {
      position: sticky;
      bottom: var(--sp-2);
      display: grid;
      grid-template-columns: 1fr 1.6fr;
      gap: 10px;
      margin-top: auto;
      padding-top: var(--sp-2);
    }
  }
</style>
