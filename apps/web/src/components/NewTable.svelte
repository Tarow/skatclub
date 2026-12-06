<script lang="ts">
  import { DEFAULT_SETTINGS, SCORING_MODES, type TableSettings } from '@skat/engine';
  import { api, describeError, type Me } from '../lib/api';
  import { scoringName } from '../lib/scoring';
  import { m } from '../paraglide/messages.js';
  import Button from './Button.svelte';
  import Segmented from './Segmented.svelte';

  let { me }: { me: Me } = $props();
  let name = $state('');
  let settings = $state<TableSettings>(structuredClone(DEFAULT_SETTINGS));
  let error = $state<unknown>(null);
  let busy = $state(false);
  const seats = $derived(settings.seats ?? 4);

  const triggers: { key: keyof TableSettings['bockTriggers']; label: () => string }[] = [
    { key: 'sixtySixty', label: () => '60 : 60' },
    { key: 'kontraLost', label: m.new_trigger_kontra_lost },
    { key: 'value100', label: m.new_trigger_value100 },
  ];

  async function create(e: SubmitEvent) {
    e.preventDefault();
    error = null;
    busy = true;
    try {
      const { id } = await api('POST /api/tables', {
        name: name.trim() || m.new_default_name({ name: me.displayName }),
        settings,
      });
      location.hash = `#/table/${id}`;
    } catch (err) {
      error = err;
    } finally {
      busy = false;
    }
  }
</script>

<form class="new" onsubmit={create}>
  <div class="head">
    <a class="back" href="#/">{m.nav_back_tables()}</a>
    <h1 class="display">{m.new_title()}</h1>
  </div>

  <label class="field name">
    <span class="field-label">{m.new_name()}</span>
    <input bind:value={name} placeholder={m.new_default_name({ name: me.displayName })} maxlength="40" />
  </label>

  <div class="field seats">
    <span class="field-label" id="seats-label">{m.new_seats()}</span>
    <Segmented
      bind:value={() => String(seats) as '3' | '4' | '5', (v) => (settings.seats = +v)}
      label={m.new_seats()}
      options={[
        { value: '3', label: '3' },
        { value: '4', label: '4' },
        { value: '5', label: '5' },
      ]} />
    <!-- kept in the layout at 3 seats too, so switching the seat count doesn't shift the form -->
    <span class="field-hint" class:unused={seats === 3} aria-hidden={seats === 3}>
      {m.wr_dealer_sits_out()}
    </span>
  </div>

  <div class="rules-col">
    <span class="field-label desk-only" aria-hidden="true">{m.new_rules()}</span>
    <fieldset class="panel rules">
      <legend class="sr-only">{m.new_rules()}</legend>
      <label class="opt">
        <strong>Ramsch</strong>
        <input class="switch" type="checkbox" role="switch" bind:checked={settings.ramsch} />
      </label>
      {#if settings.ramsch}
        <div class="sub" role="group" aria-label="Ramsch">
          <label class="opt">
            <strong>Jungfrau</strong>
            <input class="switch" type="checkbox" role="switch" bind:checked={settings.jungfrau} />
          </label>
          <label class="opt">
            <strong>Durchmarsch</strong>
            <input class="switch" type="checkbox" role="switch" bind:checked={settings.durchmarsch} />
          </label>
        </div>
      {/if}
      <label class="opt">
        <strong>{m.rule_bock_rounds()}</strong>
        <input class="switch" type="checkbox" role="switch" bind:checked={settings.bock} />
      </label>
      {#if settings.bock}
        <div class="triggers" role="group" aria-label={m.new_bock_after()}>
          <span class="field-hint">{m.new_bock_after()}</span>
          <div class="chips">
            {#each triggers as t (t.key)}
              <label class="pick" class:on={settings.bockTriggers[t.key]}>
                <input type="checkbox" class="sr-only" bind:checked={settings.bockTriggers[t.key]} />
                {t.label()}
              </label>
            {/each}
          </div>
        </div>
      {/if}
      <label class="opt">
        <strong>Kontra & Re</strong>
        <input class="switch" type="checkbox" role="switch" bind:checked={settings.kontra} />
      </label>
    </fieldset>
  </div>

  <fieldset class="field scoring">
    <legend class="field-label">{m.new_scoring()}</legend>
    <div class="chips">
      {#each Object.values(SCORING_MODES) as s (s.id)}
        <label class="pick" class:on={settings.scoringMode === s.id}>
          <input type="radio" class="sr-only" name="scoring" value={s.id} bind:group={settings.scoringMode} />
          {scoringName(s.id)}
        </label>
      {/each}
    </div>
  </fieldset>

  <div class="submit">
    {#if error}<p class="field-error" role="alert">{describeError(error)}</p>{/if}
    <div class="buttons">
      <span class="desk-only"><Button href="#/" size="lg">{m.cancel()}</Button></span>
      <Button type="submit" variant="primary" size="lg" block disabled={busy}>{m.lobby_open_table()}</Button>
    </div>
  </div>
</form>

<style>
  .unused {
    visibility: hidden;
  }
  .new {
    display: flex;
    flex-direction: column;
    gap: var(--sp-4);
    max-width: 36rem;
  }
  .head {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: var(--sp-4);
  }
  .rules-col {
    display: flex;
    flex-direction: column;
    gap: 6px;
  }
  .desk-only {
    display: none;
  }
  .back {
    display: inline-grid;
    place-items: center;
    height: var(--tap);
    padding: 0 22px;
    border: var(--bw) solid var(--line);
    box-shadow: var(--shadow);
    border-radius: calc(22px * var(--radius-scale));
    background: var(--surface);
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
  .sub + .opt,
  .triggers + .opt {
    border-top: var(--bw-hair) solid var(--divider);
  }
  .opt strong {
    font-size: 1rem;
    font-weight: 800;
  }
  /* the Ramsch options hang off the Ramsch switch */
  .sub {
    margin: -2px 0 10px 6px;
    padding-left: 16px;
    border-left: var(--bw) solid var(--line);
  }
  .sub .opt {
    padding: 8px 0;
  }
  .sub .opt strong {
    font-size: 0.9375rem;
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
    border: var(--bw) solid var(--line);
    box-shadow: var(--shadow);
    border-radius: calc(22px * var(--radius-scale));
    background: var(--surface);
    font-size: 0.875rem;
    font-weight: 800;
    cursor: pointer;
  }
  .pick.on {
    background: var(--fill);
    color: var(--onFill);
  }
  .pick:has(:focus-visible) {
    outline: 3px solid var(--focus);
    outline-offset: 4px;
  }
  .submit {
    padding-top: var(--sp-2);
    display: flex;
    flex-direction: column;
    gap: var(--sp-2);
  }

  @media (min-width: 1001px) {
    .new {
      display: grid;
      grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
      grid-template-areas:
        'head head'
        'name rules'
        'seats rules'
        'scoring rules'
        '. rules'
        'submit submit';
      gap: 18px 40px;
      max-width: 1000px;
    }
    .head {
      grid-area: head;
      flex-direction: row;
      align-items: center;
      padding-bottom: 2px;
    }
    .head h1 {
      padding: 0;
      font-size: 2.5rem;
    }
    .name {
      grid-area: name;
    }
    .seats {
      grid-area: seats;
    }
    .rules-col {
      grid-area: rules;
      align-self: start;
    }
    .scoring {
      grid-area: scoring;
      align-self: start;
    }
    .desk-only {
      display: block;
    }
    .submit {
      grid-area: submit;
      align-items: flex-end;
    }
    .buttons {
      display: flex;
      gap: 10px;
    }
    .buttons :global(.btn.block) {
      width: auto;
    }
  }
  @media (max-width: 760px) {
    .new {
      flex: 1;
    }
    .submit {
      position: sticky;
      bottom: 0;
      margin: auto calc(-1 * var(--sp-4)) calc(-1 * var(--sp-4));
      padding: var(--sp-2) var(--sp-4);
      background: var(--paper);
    }
  }
</style>
