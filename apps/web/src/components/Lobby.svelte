<script lang="ts">
  import type { TableSettings, TableSummary } from '@skat/engine';
  import { onMount } from 'svelte';
  import type { ArchivedTable } from '@skat/api';
  import { api, describeError, type Me } from '../lib/api';
  import { dateFmt } from '../lib/format';
  import { logout } from '../lib/session';
  import { m } from '../paraglide/messages.js';
  import Button from './Button.svelte';
  import Dialog from './Dialog.svelte';
  import ProfileMenu from './ProfileMenu.svelte';
  import TableCard, { type Chip } from './TableCard.svelte';

  let { me }: { me: Me } = $props();
  let tables = $state<TableSummary[] | null>(null);
  let archived = $state<ArchivedTable[]>([]);
  let codeOpen = $state(false);
  let code = $state('');

  async function load() {
    [tables, archived] = await Promise.all([
      api('GET /api/tables').catch(() => tables ?? []),
      api('GET /api/tables/archived').catch(() => archived),
    ]);
  }

  function archivedMeta(a: ArchivedTable) {
    const date = dateFmt({ day: 'numeric', month: 'short', year: 'numeric' }).format(a.archivedAt);
    const when = a.reason === 'manual' ? m.lobby_archived_manual({ date }) : m.lobby_archived_auto({ date });
    return `${m.table_games_count({ n: a.games })} · ${when}`;
  }

  onMount(() => {
    load();
    const t = setInterval(load, 5000);
    return () => clearInterval(t);
  });

  const MIN_PLAYERS = 3;
  const seated = (t: TableSummary) => t.seats.some((s) => s.userId === me.id);
  const myTurn = (t: TableSummary) => t.status === 'playing' && t.turnUserId === me.id;
  // tables from before the seat limit only show the seats still missing to start
  const capacity = (t: TableSummary) => t.settings.seats ?? Math.max(MIN_PLAYERS, t.members);
  const free = (t: TableSummary) => Math.max(0, capacity(t) - t.members);

  const groups = $derived.by(() => {
    const all = tables ?? [];
    const mine = all.filter(seated).sort((a, b) => Number(myTurn(b)) - Number(myTurn(a)));
    const rest = all.filter((t) => !seated(t));
    return [
      { id: 'mine', title: m.lobby_mine(), list: mine },
      {
        id: 'free',
        title: m.lobby_free(),
        list: rest.filter((t) => t.status === 'waiting'),
      },
      {
        id: 'running',
        title: m.lobby_running(),
        list: rest.filter((t) => t.status === 'playing'),
      },
    ].filter((g) => g.list.length);
  });

  const rules = (s: TableSettings) => [s.ramsch && 'Ramsch', s.bock && 'Bock', s.kontra && 'Kontra/Re'].filter(Boolean);
  const presence = (t: TableSummary) => m.lobby_present_of({ n: t.members, min: capacity(t) });

  function meta(t: TableSummary) {
    if (t.status === 'playing') return [m.table_game_no({ n: t.handNo }), ...rules(t.settings)].join(' · ');
    if (seated(t))
      return t.hostId === me.id
        ? m.lobby_you_invite({ presence: presence(t) })
        : m.lobby_host_invites({ name: t.hostName, presence: presence(t) });
    return free(t) ? `${presence(t)} · ${m.lobby_seats_free({ n: free(t) })}` : presence(t);
  }

  function card(t: TableSummary): { chip: Chip; action: string; variant: 'you' | 'primary' | 'secondary' } {
    const mine = seated(t);
    if (t.status === 'waiting')
      return mine
        ? { chip: 'waiting', action: m.lobby_waiting_room(), variant: 'secondary' }
        : free(t)
          ? { chip: 'waiting', action: m.lobby_join(), variant: 'primary' }
          : { chip: 'waiting', action: m.lobby_watch(), variant: 'secondary' };
    if (!mine) return { chip: 'running', action: m.lobby_watch(), variant: 'secondary' };
    return myTurn(t)
      ? { chip: 'turn', action: m.lobby_continue(), variant: 'you' }
      : { chip: 'running', action: m.lobby_continue(), variant: 'secondary' };
  }

  let codeError = $state<unknown>(null);
  async function join(e: SubmitEvent) {
    e.preventDefault();
    codeError = null;
    // a bare number is the table number, anything else the word code
    const typed = code.trim();
    if (/^\d+$/.test(typed)) location.hash = `#/table/${typed}`;
    else
      await api('GET /api/tables/code/:code', { code: typed })
        .then(({ id }) => (location.hash = `#/table/${id}`))
        .catch((err) => (codeError = err));
  }
</script>

<section class="lobby">
  <header>
    <h1 class="display">{m.lobby_title()}</h1>
    <div class="me"><ProfileMenu {me} variant="phone" onLogout={logout} /></div>
    <div class="desk-actions">
      <Button onclick={() => (codeOpen = true)}>{m.lobby_join_code()}</Button>
      <Button variant="primary" onclick={() => (location.hash = '#/new')}>{m.lobby_open_table()}</Button>
    </div>
  </header>

  {#if tables === null}
    <div class="grid" aria-busy="true">
      <div class="skeleton"></div>
      <div class="skeleton"></div>
      <div class="skeleton"></div>
    </div>
  {:else if tables.length === 0}
    <div class="empty on-table">
      <h2>{m.lobby_empty_title()}</h2>
      <p>{m.lobby_empty_text()}</p>
    </div>
  {:else}
    {#each groups as g, i (g.id)}
      <section class="group" aria-labelledby="group-{i}">
        <h2 id="group-{i}">{g.title} <span>{g.list.length}</span></h2>
        <div class="grid">
          {#each g.list as t (t.id)}
            {@const c = card(t)}
            <TableCard
              name={t.name}
              meta={meta(t)}
              chip={c.chip}
              seats={t.seats.map((s) => ({ name: s.name, you: s.userId === me.id }))}
              free={free(t)}
              action={c.action}
              variant={c.variant}
              href="#/table/{t.id}" />
          {/each}
        </div>
      </section>
    {/each}
  {/if}

  {#if archived.length}
    <details class="group archive">
      <summary><h2>{m.lobby_archive()} <span>{archived.length}</span></h2></summary>
      <div class="grid">
        {#each archived as a (a.id)}
          <TableCard
            name={a.name}
            meta={archivedMeta(a)}
            chip="archived"
            seats={a.seats.map((s) => ({ name: s.name, you: s.userId === me.id }))}
            free={0}
            action={m.lobby_open_liste()}
            variant="secondary"
            href="#/table/{a.id}/liste" />
        {/each}
      </div>
    </details>
  {/if}

  <div class="phone-actions">
    <Button onclick={() => (codeOpen = true)}>{m.lobby_join_code()}</Button>
    <Button variant="primary" onclick={() => (location.hash = '#/new')}>{m.lobby_open_table()}</Button>
  </div>
</section>

<Dialog bind:open={codeOpen} title={m.lobby_join_code()}>
  <form id="join" class="join" onsubmit={join}>
    <label class="field">
      <span class="field-label">{m.lobby_code()}</span>
      <input
        bind:value={code}
        autocomplete="off"
        autocapitalize="characters"
        placeholder={m.lobby_code_placeholder()}
        aria-invalid={!!codeError} />
      {#if codeError}<span class="field-error" role="alert">{describeError(codeError)}</span>{/if}
    </label>
  </form>
  {#snippet footer()}
    <Button variant="primary" type="submit" form="join" disabled={!code.trim()}>{m.lobby_join()}</Button>
  {/snippet}
</Dialog>

<style>
  .lobby {
    display: flex;
    flex-direction: column;
    gap: var(--sp-5);
  }
  header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--sp-4);
  }
  h1 {
    font-size: var(--fs-4xl);

    font-family: var(--font-display);
  }
  .me {
    display: none;
  }
  .desk-actions {
    display: flex;
    gap: 10px;
  }
  .desk-actions :global(.btn) {
    height: var(--tap);
    padding: 0 22px;
    font-size: var(--fs-md);
  }
  .group {
    display: flex;
    flex-direction: column;
    gap: 10px;
  }
  .group h2 {
    padding: 0 4px;
    font-size: 1rem;
    font-weight: 900;
    font-family: var(--font-display);
  }
  .archive {
    display: block;
  }
  .archive summary {
    list-style: none;
    cursor: pointer;
  }
  .archive summary::-webkit-details-marker {
    display: none;
  }
  .archive summary h2::after {
    content: ' ›';
    display: inline-block;
    margin-left: 4px;
    transition: transform 0.15s;
  }
  .archive[open] summary h2::after {
    transform: rotate(90deg);
  }
  .archive[open] summary {
    margin-bottom: 10px;
  }
  .group h2 span {
    margin-left: 4px;
    font-size: var(--fs-sm);
    font-weight: 600;
    color: var(--muted);
  }
  .grid {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: var(--sp-4);
  }
  .empty {
    padding: 18px;
    border-radius: var(--r-card);
    background: var(--table);
    color: var(--onTable);
  }
  .empty h2 {
    font-size: var(--fs-2xl);

    font-family: var(--font-display);
    font-stretch: var(--wdth-title);
  }
  .empty p {
    margin-top: var(--sp-2);
    color: var(--tableMuted);
    line-height: 1.45;
  }
  .skeleton {
    height: 8.5rem;
    border-radius: var(--r-card);
    background: linear-gradient(90deg, var(--divider), var(--surface), var(--divider));
    background-size: 200% 100%;
    animation: shimmer 1.4s linear infinite;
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

  @media (max-width: 1100px) {
    .grid {
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }
  }
  @media (max-width: 760px) {
    .lobby {
      flex: 1;
      gap: var(--sp-4);
    }
    .desk-actions {
      display: none;
    }
    .me {
      display: block;
    }
    .grid {
      grid-template-columns: 1fr;
      gap: var(--sp-2);
    }
    .phone-actions {
      position: sticky;
      bottom: 0;
      z-index: 1;
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 10px;
      margin: auto calc(-1 * var(--sp-4)) calc(-1 * var(--sp-4));
      padding: var(--sp-2) var(--sp-4) var(--sp-2);
      background: var(--paper);
    }
    /* cards scrolling under the bar fade out, as in the design */
    .phone-actions::before {
      content: '';
      position: absolute;
      left: 0;
      right: 0;
      bottom: 100%;
      height: 28px;
      background: linear-gradient(transparent, var(--paper));
      pointer-events: none;
    }
  }
</style>
