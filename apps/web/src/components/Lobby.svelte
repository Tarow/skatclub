<script lang="ts">
  import { DEFAULT_SETTINGS, SCORING_MODES, type TableSettings, type TableSummary } from '@skat/engine';
  import { onMount } from 'svelte';
  import { api, type Me } from '../lib/api';
  import Button from './Button.svelte';
  import Dialog from './Dialog.svelte';
  import PlayingCard from './PlayingCard.svelte';

  let { me }: { me: Me } = $props();
  let tables = $state<TableSummary[] | null>(null);
  let creating = $state(false);
  let name = $state('');
  let settings = $state<TableSettings>(structuredClone(DEFAULT_SETTINGS));
  let error = $state<string | null>(null);
  let busy = $state(false);

  async function load() {
    tables = await api<TableSummary[]>('/api/tables').catch(() => tables ?? []);
  }

  onMount(() => {
    load();
    const t = setInterval(load, 5000);
    return () => clearInterval(t);
  });

  async function create(e?: Event) {
    e?.preventDefault();
    error = null;
    busy = true;
    try {
      const { id } = await api<{ id: number }>('/api/tables', { name: name.trim() || `Tisch von ${me.username}`, settings });
      location.hash = `#/table/${id}`;
    } catch (err) {
      error = (err as Error).message;
    } finally {
      busy = false;
    }
  }

  const rules = (s: TableSettings) =>
    [s.ramsch && 'Ramsch', s.kontra && 'Kontra/Re', s.bock && 'Bockrunden'].filter(Boolean) as string[];
</script>

<section class="lobby">
  <header>
    <div>
      <h1>Tische</h1>
      <p>Setz dich an einen offenen Tisch oder eröffne einen neuen für deine Runde.</p>
    </div>
    <Button variant="primary" onclick={() => (creating = true)}>Neuer Tisch</Button>
  </header>

  {#if tables === null}
    <ul class="list" aria-busy="true">
      {#each [0, 1] as i (i)}<li class="skeleton"></li>{/each}
    </ul>
  {:else if tables.length === 0}
    <div class="empty">
      <h2>Noch kein Tisch offen</h2>
      <p>Eröffne einen Tisch und teile den Link. Sobald drei am Tisch sitzen, geht es los.</p>
      <Button variant="secondary" onclick={() => (creating = true)}>Tisch eröffnen</Button>
    </div>
  {:else}
    <ul class="list">
      {#each tables as t (t.id)}
        <li>
          <a class="row" href="#/table/{t.id}">
            <span class="felt-dot" class:live={t.status === 'playing'} aria-hidden="true"><PlayingCard size="xs" /></span>
            <span class="info">
              <strong>{t.name}</strong>
              <span>Gastgeber {t.hostName}</span>
            </span>
            <span class="tags">{#each rules(t.settings) as r (r)}<span>{r}</span>{/each}</span>
            <span class="count"><strong>{t.members}</strong> am Tisch</span>
            <span class="status" class:live={t.status === 'playing'}>{t.status === 'playing' ? 'Läuft' : 'Wartet'}</span>
            <span class="go" aria-hidden="true">
              <svg viewBox="0 0 24 24" width="18" height="18"><path d="m9 6 6 6-6 6" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" /></svg>
            </span>
          </a>
        </li>
      {/each}
    </ul>
  {/if}
</section>

<Dialog bind:open={creating} title="Neuer Tisch" width="30rem">
  <form id="new-table" class="form" onsubmit={create}>
    <label class="field">
      <span class="field-label">Name des Tisches</span>
      <input bind:value={name} placeholder="Tisch von {me.username}" maxlength="40" />
    </label>

    <fieldset>
      <legend class="field-label">Regeln</legend>
      <label class="opt">
        <span><strong>Ramsch</strong><small>Wird gespielt, wenn alle passen.</small></span>
        <input class="switch" type="checkbox" bind:checked={settings.ramsch} />
      </label>
      <label class="opt">
        <span><strong>Kontra und Re</strong><small>Gegenspieler können das Spiel verdoppeln.</small></span>
        <input class="switch" type="checkbox" bind:checked={settings.kontra} />
      </label>
      <label class="opt">
        <span><strong>Bockrunden</strong><small>Eine Runde mit doppelten Werten nach besonderen Spielen.</small></span>
        <input class="switch" type="checkbox" bind:checked={settings.bock} />
      </label>
      {#if settings.bock}
        <div class="triggers">
          <span class="field-label">Bockrunde nach</span>
          <label><input type="checkbox" bind:checked={settings.bockTriggers.sixtySixty} /> 60:60</label>
          <label><input type="checkbox" bind:checked={settings.bockTriggers.kontraLost} /> verlorenem Kontra-Spiel</label>
          <label><input type="checkbox" bind:checked={settings.bockTriggers.value100} /> Spielwert ab 100</label>
        </div>
      {/if}
    </fieldset>

    <label class="field">
      <span class="field-label">Abrechnung</span>
      <select bind:value={settings.scoringMode}>
        {#each Object.values(SCORING_MODES) as s (s.id)}<option value={s.id}>{s.name}</option>{/each}
      </select>
    </label>
    {#if error}<p class="error" role="alert">{error}</p>{/if}
  </form>
  {#snippet footer()}
    <Button variant="quiet" onclick={() => (creating = false)}>Abbrechen</Button>
    <Button variant="primary" type="submit" form="new-table" disabled={busy}>Tisch eröffnen</Button>
  {/snippet}
</Dialog>

<style>
  .lobby {
    display: grid;
    gap: var(--sp-8);
  }
  header {
    display: flex;
    align-items: flex-end;
    justify-content: space-between;
    gap: var(--sp-6);
  }
  header div {
    display: grid;
    gap: var(--sp-2);
  }
  h1 {
    font-size: var(--fs-3xl);
    letter-spacing: var(--tracking-display);
  }
  header p,
  .empty p {
    color: var(--c-text-2);
    line-height: var(--lh-body);
  }
  .list {
    display: grid;
    gap: 1px;
    margin: 0;
    padding: 0;
    list-style: none;
    border-radius: var(--r-lg);
    overflow: hidden;
    background: var(--c-border);
    box-shadow: inset 0 0 0 1px var(--c-border);
  }
  .skeleton {
    height: 4.5rem;
    background: linear-gradient(90deg, var(--c-surface), var(--c-surface-2), var(--c-surface));
    background-size: 200% 100%;
    animation: shimmer 1.4s linear infinite;
  }
  @keyframes shimmer {
    to {
      background-position: -200% 0;
    }
  }
  .row {
    display: grid;
    grid-template-columns: auto 1fr auto auto auto auto;
    align-items: center;
    gap: var(--sp-5);
    padding: var(--sp-4) var(--sp-5);
    background: var(--c-surface);
    text-decoration: none;
    transition: background var(--dur-2);
  }
  .row:hover {
    background: var(--c-surface-2);
  }
  .felt-dot {
    display: grid;
    place-items: center;
    width: 2.75rem;
    height: 2.75rem;
    border-radius: var(--r-md);
    background: radial-gradient(circle at 50% 40%, var(--c-felt-700), var(--c-felt-900));
    box-shadow: inset 0 0 0 1px rgb(198 166 107 / 0.25);
  }
  .felt-dot.live {
    box-shadow: inset 0 0 0 1.5px var(--c-gold);
  }
  .info {
    display: grid;
    gap: 2px;
    min-width: 0;
  }
  .info strong {
    font-weight: var(--fw-semibold);
    font-size: var(--fs-lg);
  }
  .info span,
  .count {
    color: var(--c-text-3);
    font-size: var(--fs-sm);
  }
  .count strong {
    color: var(--c-text);
    font-weight: var(--fw-bold);
  }
  .tags {
    display: flex;
    gap: var(--sp-1);
  }
  .tags span {
    padding: 3px 9px;
    border-radius: var(--r-pill);
    background: var(--c-bg-raised);
    color: var(--c-text-2);
    font-size: var(--fs-xs);
    font-weight: var(--fw-medium);
  }
  .status {
    min-width: 4.5rem;
    text-align: center;
    padding: 4px 10px;
    border-radius: var(--r-pill);
    color: var(--c-text-2);
    font-size: var(--fs-xs);
    font-weight: var(--fw-semibold);
    box-shadow: inset 0 0 0 1px var(--c-border-strong);
  }
  .status.live {
    color: var(--c-gold);
    box-shadow: inset 0 0 0 1px rgb(198 166 107 / 0.5);
  }
  .go {
    color: var(--c-text-3);
  }
  .empty {
    display: grid;
    justify-items: start;
    gap: var(--sp-3);
    padding: var(--sp-10);
    border-radius: var(--r-lg);
    background: var(--c-surface);
    box-shadow: inset 0 0 0 1px var(--c-border);
  }
  .empty h2 {
    font-size: var(--fs-xl);
  }
  .empty :global(.btn) {
    margin-top: var(--sp-2);
  }

  .form {
    display: grid;
    gap: var(--sp-6);
  }
  .field {
    display: grid;
    gap: var(--sp-2);
  }
  fieldset {
    display: grid;
    gap: var(--sp-1);
    margin: 0;
    padding: 0;
    border: 0;
  }
  legend {
    margin-bottom: var(--sp-2);
    padding: 0;
  }
  .opt {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--sp-4);
    padding: var(--sp-3) 0;
    border-bottom: 1px solid var(--c-border);
    cursor: pointer;
  }
  .opt span {
    display: grid;
    gap: 2px;
  }
  .opt strong {
    font-weight: var(--fw-semibold);
  }
  .opt small {
    color: var(--c-text-3);
    font-size: var(--fs-sm);
  }
  .triggers {
    display: grid;
    gap: var(--sp-2);
    margin-top: var(--sp-3);
    padding: var(--sp-4);
    border-radius: var(--r-md);
    background: var(--c-bg-raised);
  }
  .triggers label {
    display: flex;
    align-items: center;
    gap: var(--sp-2);
    font-size: var(--fs-md);
    cursor: pointer;
  }
  .triggers input {
    width: 1rem;
    height: 1rem;
    accent-color: var(--c-gold);
  }
  .error {
    color: var(--c-danger);
  }
  @media (max-width: 860px) {
    .row {
      grid-template-columns: auto 1fr auto;
    }
    .tags,
    .count,
    .go {
      display: none;
    }
  }
  @media (max-width: 560px) {
    header {
      flex-direction: column;
      align-items: stretch;
    }
    h1 {
      font-size: var(--fs-2xl);
    }
  }
</style>
