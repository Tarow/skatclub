<script lang="ts">
  import { DEFAULT_SETTINGS, SCORING_MODES, type TableSettings, type TableSummary } from '@skat/engine';
  import { onMount } from 'svelte';
  import { api, type Me } from '../lib/api';

  let { me, onLogout }: { me: Me; onLogout: () => void } = $props();
  let tables = $state<TableSummary[]>([]);
  let name = $state('');
  let settings = $state<TableSettings>(structuredClone(DEFAULT_SETTINGS));
  let error = $state<string | null>(null);

  async function load() {
    tables = await api<TableSummary[]>('/api/tables');
  }

  onMount(() => {
    load();
    const t = setInterval(load, 5000);
    return () => clearInterval(t);
  });

  async function create(e: SubmitEvent) {
    e.preventDefault();
    error = null;
    try {
      const { id } = await api<{ id: number }>('/api/tables', { name: name.trim() || `Tisch von ${me.username}`, settings });
      location.hash = `#/table/${id}`;
    } catch (err) {
      error = (err as Error).message;
    }
  }

  const rules = (s: TableSettings) =>
    [s.ramsch && 'Ramsch', s.bock && 'Bock', s.kontra && 'Kontra/Re'].filter(Boolean).join(', ') || 'Ohne Extras';
</script>

<header>
  <h1>Skat am Stammtisch</h1>
  <span class="me">{me.username}</span>
  <button class="quiet" onclick={onLogout}>Abmelden</button>
</header>

<main>
  <section class="tables">
    <h2>Offene Tische</h2>
    {#if tables.length === 0}
      <p class="empty">Noch kein Tisch offen. Leg rechts einen an und schick den Link an deine Runde.</p>
    {:else}
      <ul>
        {#each tables as t (t.id)}
          <li>
            <a href="#/table/{t.id}">
              <strong>{t.name}</strong>
              <span>{t.members} am Tisch, Gastgeber {t.hostName}</span>
              <span>{rules(t.settings)}</span>
              <span class="status" class:live={t.status === 'playing'}>{t.status === 'playing' ? 'Spielt' : 'Wartet'}</span>
            </a>
          </li>
        {/each}
      </ul>
    {/if}
  </section>

  <form class="create" onsubmit={create}>
    <h2>Neuer Tisch</h2>
    <label class="field">
      Name
      <input bind:value={name} placeholder="Tisch von {me.username}" maxlength="40" />
    </label>
    <fieldset>
      <legend>Regeln</legend>
      <label><input type="checkbox" bind:checked={settings.ramsch} /> Ramsch, wenn alle passen</label>
      <label><input type="checkbox" bind:checked={settings.kontra} /> Kontra und Re</label>
      <label><input type="checkbox" bind:checked={settings.bock} /> Bockrunden</label>
      {#if settings.bock}
        <div class="sub">
          <label><input type="checkbox" bind:checked={settings.bockTriggers.sixtySixty} /> nach 60:60</label>
          <label><input type="checkbox" bind:checked={settings.bockTriggers.kontraLost} /> nach verlorenem Kontra-Spiel</label>
          <label><input type="checkbox" bind:checked={settings.bockTriggers.value100} /> nach Spielwert ab 100</label>
        </div>
      {/if}
    </fieldset>
    <label class="field">
      Abrechnung
      <select bind:value={settings.scoringMode}>
        {#each Object.values(SCORING_MODES) as m (m.id)}
          <option value={m.id}>{m.name}</option>
        {/each}
      </select>
    </label>
    {#if error}<p class="error" role="alert">{error}</p>{/if}
    <button type="submit">Tisch anlegen</button>
  </form>
</main>

<style>
  header {
    display: flex;
    align-items: center;
    gap: 1rem;
    padding: 1rem clamp(1rem, 4vw, 2.5rem);
    color: var(--paper);
  }
  header h1 {
    font-size: 1.5rem;
    font-weight: 800;
    margin-right: auto;
  }
  .me {
    color: #cfe0d8;
  }
  main {
    display: grid;
    grid-template-columns: 1fr minmax(18rem, 24rem);
    gap: 2rem;
    padding: 1rem clamp(1rem, 4vw, 2.5rem) 3rem;
    align-items: start;
    max-width: 72rem;
  }
  @media (max-width: 760px) {
    main {
      grid-template-columns: 1fr;
    }
  }
  h2 {
    font-size: 1.2rem;
    margin-bottom: 0.9rem;
  }
  .tables {
    color: var(--paper);
  }
  .empty {
    color: #cfe0d8;
    max-width: 40ch;
    line-height: 1.5;
  }
  ul {
    list-style: none;
    padding: 0;
    margin: 0;
    display: grid;
    gap: 0.6rem;
  }
  li a {
    display: grid;
    grid-template-columns: 1fr auto;
    gap: 0.15rem 1rem;
    padding: 0.9rem 1.1rem;
    border-radius: var(--r-ui);
    background: var(--baize);
    border: 1px solid var(--baize-line);
    color: inherit;
    text-decoration: none;
  }
  li a:hover {
    border-color: var(--brass);
  }
  li strong {
    font-size: 1.1rem;
  }
  li span {
    color: #cfe0d8;
    font-size: 0.92rem;
    grid-column: 1;
  }
  li .status {
    grid-column: 2;
    grid-row: 1 / span 3;
    align-self: center;
    color: #cfe0d8;
  }
  .status.live {
    color: var(--brass);
    font-weight: 600;
  }
  .create {
    display: grid;
    gap: 1rem;
    background: var(--paper);
    padding: 1.4rem;
    border-radius: 14px;
  }
  .field {
    display: grid;
    gap: 0.3rem;
    font-weight: 600;
  }
  fieldset {
    border: 0;
    padding: 0;
    margin: 0;
    display: grid;
    gap: 0.45rem;
  }
  legend {
    font-weight: 600;
    margin-bottom: 0.4rem;
  }
  fieldset label {
    display: flex;
    gap: 0.5rem;
    align-items: center;
  }
  .sub {
    display: grid;
    gap: 0.4rem;
    padding-left: 1.6rem;
    color: var(--muted);
  }
  input[type='checkbox'] {
    width: 1.1rem;
    height: 1.1rem;
    accent-color: var(--baize);
  }
  .error {
    color: var(--ink-red);
    margin: 0;
  }
</style>
