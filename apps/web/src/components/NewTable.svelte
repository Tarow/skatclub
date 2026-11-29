<script lang="ts">
  import { DEFAULT_SETTINGS, SCORING_MODES, type TableSettings } from '@skat/engine';
  import { api, type Me } from '../lib/api';
  import Button from './Button.svelte';

  let { me }: { me: Me } = $props();
  let name = $state('');
  let settings = $state<TableSettings>(structuredClone(DEFAULT_SETTINGS));
  let error = $state<string | null>(null);
  let busy = $state(false);

  const triggers: { key: keyof TableSettings['bockTriggers']; label: string }[] = [
    { key: 'sixtySixty', label: '60 : 60' },
    { key: 'kontraLost', label: 'verlorenes Kontra' },
    { key: 'value100', label: 'Spielwert ab 100' },
  ];

  async function create(e: SubmitEvent) {
    e.preventDefault();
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
</script>

<form class="new" onsubmit={create}>
  <div class="top"><a class="back" href="#/">‹ Tische</a></div>
  <h1 class="display">Neuer Tisch</h1>

  <label class="field">
    <span class="field-label">Name des Tisches</span>
    <input bind:value={name} placeholder="Tisch von {me.username}" maxlength="40" />
  </label>

  <fieldset class="panel rules">
    <legend class="sr-only">Regeln</legend>
    <label class="opt">
      <span><strong>Ramsch</strong><small>wenn alle passen</small></span>
      <input class="switch" type="checkbox" bind:checked={settings.ramsch} />
    </label>
    <label class="opt">
      <span><strong>Bockrunden</strong><small>eine Runde mit doppelten Werten nach besonderen Spielen</small></span>
      <input class="switch" type="checkbox" bind:checked={settings.bock} />
    </label>
    {#if settings.bock}
      <div class="triggers" role="group" aria-label="Bockrunde nach">
        <span class="field-hint">Bockrunde nach</span>
        <div class="chips">
          {#each triggers as t (t.key)}
            <label class="pick" class:on={settings.bockTriggers[t.key]}>
              <input type="checkbox" class="sr-only" bind:checked={settings.bockTriggers[t.key]} />
              {t.label}
            </label>
          {/each}
        </div>
      </div>
    {/if}
    <label class="opt">
      <span><strong>Kontra & Re</strong><small>verdoppeln, vor der eigenen ersten Karte</small></span>
      <input class="switch" type="checkbox" bind:checked={settings.kontra} />
    </label>
  </fieldset>

  <fieldset class="field scoring">
    <legend class="field-label">Wertung</legend>
    <div class="chips">
      {#each Object.values(SCORING_MODES) as s (s.id)}
        <label class="pick" class:on={settings.scoringMode === s.id}>
          <input type="radio" class="sr-only" name="scoring" value={s.id} bind:group={settings.scoringMode} />
          {s.name}
        </label>
      {/each}
    </div>
  </fieldset>

  {#if error}<p class="field-error" role="alert">{error}</p>{/if}
  <div class="submit"><Button type="submit" variant="primary" size="lg" block disabled={busy}>Tisch eröffnen</Button></div>
</form>

<style>
  .new {
    display: flex;
    flex-direction: column;
    gap: var(--sp-4);
    max-width: 36rem;
  }
  .back {
    display: inline-grid;
    place-items: center;
    height: var(--tap);
    padding: 0 16px;
    border: var(--bw) solid var(--c-ink);
    border-radius: 22px;
    background: var(--c-white);
    font-size: var(--fs-md);
    font-weight: 800;
    text-decoration: none;
  }
  h1 {
    font-size: var(--fs-3xl);
    padding: 4px 2px 2px;
  }
  fieldset {
    margin: 0;
    min-width: 0;
  }
  .rules {
    padding: 4px 16px;
  }
  .opt {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    padding: 12px 0;
    cursor: pointer;
  }
  .opt + .opt,
  .triggers + .opt {
    border-top: 1.5px solid var(--c-line);
  }
  .opt span {
    display: flex;
    flex-direction: column;
    gap: 2px;
  }
  .opt strong {
    font-size: 1rem;
    font-weight: 800;
  }
  .opt small {
    font-size: var(--fs-xs);
    color: var(--c-muted);
  }
  .triggers {
    display: flex;
    flex-direction: column;
    gap: 6px;
    padding: 0 0 12px;
  }
  .scoring {
    border: 0;
    padding: 0;
  }
  .scoring legend {
    padding: 0;
    margin-bottom: 6px;
  }
  .chips {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
  }
  .pick {
    display: inline-flex;
    align-items: center;
    height: var(--tap);
    padding: 0 16px;
    border: var(--bw) solid var(--c-ink);
    border-radius: 22px;
    background: var(--c-white);
    font-size: 0.875rem;
    font-weight: 800;
    cursor: pointer;
  }
  .pick.on {
    background: var(--c-ink);
    color: var(--c-white);
  }
  .pick:has(:focus-visible) {
    outline: 3px solid var(--c-cobalt);
    outline-offset: 4px;
  }
  .submit {
    padding-top: var(--sp-2);
  }
  @media (max-width: 760px) {
    .submit {
      position: sticky;
      bottom: var(--sp-2);
    }
  }
</style>
