<script lang="ts">
  import { BOT_LEVELS, type BotLevel, TABLE_NAME_MAX } from '@skat/api';
  import { BOT_LEVEL_NAME } from '../../lib/bots';
  import { TERM } from '../../lib/skatTerms';
  import { links, go } from '../../lib/routes';
  import { DEFAULT_SETTINGS, MAX_SEATS, MIN_SEATS, type TableSettings } from '@skat/engine';
  import { api, describeError, type Me } from '../../lib/api';
  import { m } from '../../paraglide/messages.js';
  import Button from '../../components/ui/Button.svelte';
  import ScoringPicker from './ScoringPicker.svelte';
  import Segmented from '../../components/ui/Segmented.svelte';

  let { me }: { me: Me } = $props();
  let name = $state('');
  let settings = $state<TableSettings>(structuredClone(DEFAULT_SETTINGS));
  let error = $state<unknown>(null);
  let busy = $state(false);
  const seats = $derived(settings.seats ?? 4);
  /** against computer players instead of people: a training table */
  let bots = $state<BotLevel | null>(null);
  const opponentOptions = [
    { value: 'people', label: m.new_opponents_people() },
    { value: 'bots', label: m.new_opponents_bots() },
  ];
  const levelOptions = BOT_LEVELS.map((l) => ({ value: l, label: BOT_LEVEL_NAME[l]() }));
  const defaultName = $derived(bots ? m.new_default_training() : m.new_default_name({ name: me.displayName }));
  const seatOptions = Array.from({ length: MAX_SEATS - MIN_SEATS + 1 }, (_, i) => String(MIN_SEATS + i)).map((n) => ({
    value: n,
    label: n,
  }));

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
        name: name.trim() || defaultName,
        settings,
        ...(bots ? { bots } : {}),
      });
      go(links.table(id));
    } catch (err) {
      error = err;
    } finally {
      busy = false;
    }
  }
</script>

<form class="new" onsubmit={create}>
  <div class="head">
    <a class="back" href={links.lobby}>{m.nav_back_tables()}</a>
    <h1 class="display">{m.new_title()}</h1>
  </div>

  <label class="field name">
    <span class="field-label">{m.new_name()}</span>
    <input bind:value={name} placeholder={defaultName} maxlength={TABLE_NAME_MAX} />
  </label>

  <div class="field opponents">
    <span class="field-label">{m.new_opponents()}</span>
    <Segmented
      bind:value={() => (bots ? 'bots' : 'people'), (v) => (bots = v === 'bots' ? 'club' : null)}
      label={m.new_opponents()}
      options={opponentOptions} />
  </div>

  {#if bots}
    <div class="field seats">
      <span class="field-label">{m.new_level()}</span>
      <Segmented bind:value={() => bots ?? 'club', (v) => (bots = v)} label={m.new_level()} options={levelOptions} />
      <span class="field-hint">{m.new_bots_hint()}</span>
    </div>
  {:else}
    <div class="field seats">
      <span class="field-label" id="seats-label">{m.new_seats()}</span>
      <Segmented
        bind:value={() => String(seats), (v) => (settings.seats = +v)}
        label={m.new_seats()}
        options={seatOptions} />
      <!-- kept in the layout at 3 seats too, so switching the seat count doesn't shift the form -->
      <span class="field-hint" class:unused={seats === MIN_SEATS} aria-hidden={seats === MIN_SEATS}>
        {m.wr_dealer_sits_out()}
      </span>
    </div>
  {/if}

  <div class="rules-col">
    <span class="field-label desk-only" aria-hidden="true">{m.new_rules()}</span>
    <fieldset class="panel rules">
      <legend class="sr-only">{m.new_rules()}</legend>
      <label class="opt">
        <strong>{TERM.ramsch}</strong>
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
        <fieldset class="sub triggers">
          <legend>{m.new_bock_after()}</legend>
          <div class="chips">
            {#each triggers as t (t.key)}
              <button
                type="button"
                class="pick"
                class:on={settings.bockTriggers[t.key]}
                aria-pressed={settings.bockTriggers[t.key]}
                onclick={() => (settings.bockTriggers[t.key] = !settings.bockTriggers[t.key])}>
                {t.label()}
              </button>
            {/each}
          </div>
        </fieldset>
      {/if}
      <label class="opt">
        <strong>Kontra & Re</strong>
        <input class="switch" type="checkbox" role="switch" bind:checked={settings.kontra} />
      </label>
    </fieldset>
  </div>

  <div class="scoring"><ScoringPicker bind:value={settings.scoringMode} /></div>

  <div class="submit">
    {#if error}<p class="field-error" role="alert">{describeError(error)}</p>{/if}
    <div class="buttons">
      <span class="desk-only"><Button href={links.lobby} size="lg">{m.cancel()}</Button></span>
      <Button type="submit" variant="primary" size="lg" block disabled={busy}>{m.lobby_open_table()}</Button>
    </div>
  </div>
</form>

<style>
  @import '../../styles/breakpoints.css';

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
    padding: 4px 18px;
  }
  .opt {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    padding: 14px 0;
    cursor: pointer;
  }
  .opt + .opt,
  .sub + .opt {
    border-top: var(--bw-hair) solid var(--divider);
  }
  .opt strong {
    font-size: 1rem;
    font-weight: 800;
  }
  /* the Ramsch options hang off the Ramsch switch */
  .sub {
    margin: 0 0 10px 6px;
    padding: 0 0 0 16px;
    border: 0;
    border-left: var(--bw) solid var(--line);
  }
  .sub .opt {
    padding: 10px 0;
  }
  .sub .opt strong {
    font-size: 0.9375rem;
  }
  .triggers legend {
    float: left;
    width: 100%;
    padding: 4px 0 8px;
    font-size: 0.8125rem;
    font-weight: 800;
  }
  .triggers .chips {
    clear: both;
    padding-bottom: 2px;
  }
  .chips {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
  }
  .pick {
    display: inline-flex;
    align-items: center;
    min-height: 40px;
    padding: 0 14px;
    border: var(--bw) solid var(--line);
    box-shadow: var(--shadow);
    border-radius: calc(20px * var(--radius-scale));
    background: var(--surface);
    color: var(--ink);
    font: inherit;
    font-size: 0.875rem;
    font-weight: 800;
    cursor: pointer;
  }
  .pick.on {
    background: var(--fill);
    color: var(--onFill);
  }
  .pick:focus-visible {
    outline: 3px solid var(--focus);
    outline-offset: 4px;
  }
  .submit {
    padding-top: var(--sp-2);
    display: flex;
    flex-direction: column;
    gap: var(--sp-2);
  }

  @media not (--single-column) {
    /* the left column stacks name, seats and scoring; the scoring row takes up the rules card's extra height */
    .new {
      display: grid;
      grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
      grid-template-rows: auto auto auto auto 1fr auto;
      grid-template-areas:
        'head head'
        'name rules'
        'opponents rules'
        'seats rules'
        'scoring rules'
        'submit submit';
      gap: 20px 48px;
      width: 100%;
      max-width: 1040px;
      margin: 0 auto;
      padding: 0 12px;
    }
    .head {
      grid-area: head;
      flex-direction: row;
      align-items: center;
      margin-bottom: 8px;
    }
    .scoring {
      grid-area: scoring;
      align-self: start;
    }
    .head h1 {
      padding: 0;
      font-size: 2.5rem;
    }
    .name {
      grid-area: name;
    }
    .opponents {
      grid-area: opponents;
    }
    .seats {
      grid-area: seats;
    }
    .rules-col {
      grid-area: rules;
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
  @media (--phone) {
    .new {
      flex: 1;
    }
    .back {
      padding: 0 16px;
    }
    .pick {
      min-height: 44px;
      border-radius: calc(22px * var(--radius-scale));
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
