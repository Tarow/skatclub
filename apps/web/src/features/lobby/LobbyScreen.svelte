<script lang="ts">
  import { links, go } from '../../lib/routes';
  import { onMount } from 'svelte';
  import type { TableSummary } from '@skat/api';
  import { api, describeError, type Me } from '../../lib/api';
  import { tableCapacity } from '../../lib/seats';
  import { logout } from '../../lib/session';
  import { m } from '../../paraglide/messages.js';
  import Button from '../../components/ui/Button.svelte';
  import Dialog from '../../components/ui/Dialog.svelte';
  import ProfileMenu from '../../components/shell/ProfileMenu.svelte';
  import TableCard from './TableCard.svelte';
  import { BOT_LEVEL_NAME } from '../../lib/bots';

  let { me }: { me: Me } = $props();
  let tables = $state<TableSummary[] | null>(null);
  /** closed tables I played at; the archive row stays hidden while there are none */
  let archived = $state(0);
  let codeOpen = $state(false);
  let code = $state('');

  const LOBBY_POLL_MS = 5000;

  async function load() {
    [tables, archived] = await Promise.all([
      api('GET /api/tables').catch(() => tables ?? []),
      me.isGuest
        ? 0
        : api('GET /api/tables/archived?offset=:offset', { offset: 0 }).then(
            (a) => a.total,
            () => archived,
          ),
    ]);
  }

  let loading: Promise<void> | null = null;
  const refresh = () => {
    if (document.hidden) return;
    loading ??= load().finally(() => (loading = null));
  };

  onMount(() => {
    refresh();
    const t = setInterval(refresh, LOBBY_POLL_MS);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      clearInterval(t);
      document.removeEventListener('visibilitychange', refresh);
    };
  });

  const seated = (t: TableSummary) => t.seats.some((s) => s.userId === me.id);
  const myTurn = (t: TableSummary) => t.status === 'playing' && t.turnUserId === me.id;
  const capacity = (t: TableSummary) => tableCapacity(t.settings.seats, t.members);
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

  const presence = (t: TableSummary) => m.lobby_present_of({ n: t.members, min: capacity(t) });

  function meta(t: TableSummary) {
    if (t.bots) {
      const training = m.lobby_training({ level: BOT_LEVEL_NAME[t.bots]() });
      return t.status === 'playing' ? `${training} · ${m.table_game_no({ n: t.handNo })}` : training;
    }
    if (t.status === 'playing') return m.table_game_no({ n: t.handNo });
    if (seated(t))
      return t.hostId === me.id
        ? m.lobby_you_invite({ presence: presence(t) })
        : m.lobby_host_invites({ name: t.hostName, presence: presence(t) });
    return free(t) ? `${presence(t)} · ${m.lobby_seats_free({ n: free(t) })}` : presence(t);
  }

  function card(t: TableSummary): { action: string; variant: 'you' | 'primary' | 'secondary' } {
    const mine = seated(t);
    if (t.status === 'waiting') {
      if (mine) return { action: m.lobby_open(), variant: 'secondary' };
      if (free(t)) return { action: m.lobby_join(), variant: 'primary' };
      return { action: m.lobby_watch(), variant: 'secondary' };
    }
    if (!mine) return { action: m.lobby_watch(), variant: 'secondary' };
    if (myTurn(t)) return { action: m.lobby_continue(), variant: 'you' };
    return { action: m.lobby_continue(), variant: 'secondary' };
  }

  let codeError = $state<unknown>(null);
  async function join(e: SubmitEvent) {
    e.preventDefault();
    codeError = null;
    // a bare number is the table number, anything else the word code
    const typed = code.trim();
    if (/^\d+$/.test(typed)) go(links.table(Number(typed)));
    else
      await api('GET /api/tables/code/:code', { code: typed })
        .then(({ id }) => go(links.table(id, typed)))
        .catch((err) => (codeError = err));
  }
</script>

<section class="lobby">
  <header>
    <h1 class="display">{m.lobby_title()}</h1>
    <div class="me"><ProfileMenu {me} variant="phone" onLogout={logout} /></div>
    <div class="desk-actions">{@render actions()}</div>
  </header>

  {#if tables === null}
    <div class="grid" aria-busy="true">
      <div class="skeleton"></div>
      <div class="skeleton"></div>
      <div class="skeleton"></div>
    </div>
  {:else if tables.length === 0}
    <div class="empty on-table">
      {#if me.isGuest}
        <h2>{m.lobby_guest_title()}</h2>
        <p>{m.lobby_guest_text()}</p>
      {:else}
        <h2>{m.lobby_empty_title()}</h2>
        <p>{m.lobby_empty_text()}</p>
      {/if}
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
              seats={t.seats.map((s) => ({ name: s.name, you: s.userId === me.id }))}
              free={free(t)}
              action={c.action}
              variant={c.variant}
              href={links.table(t.id)} />
          {/each}
        </div>
      </section>
    {/each}
  {/if}

  {#if archived}
    <div class="grid">
      <a class="archive" href={links.archive}>
        <span>{m.lobby_archive()}</span>
        <small>{archived}</small>
        <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true">
          <path
            d="M9 5l7 7-7 7"
            fill="none"
            stroke="currentColor"
            stroke-width="3"
            stroke-linecap="round"
            stroke-linejoin="round" />
        </svg>
      </a>
    </div>
  {/if}

  <div class="phone-actions">{@render actions()}</div>
</section>

{#snippet actions()}
  <!-- a guest's only way to a table, so it is their main action -->
  <Button variant={me.isGuest ? 'primary' : 'secondary'} onclick={() => (codeOpen = true)}>
    {m.lobby_join_code()}
  </Button>
  {#if !me.isGuest}
    <Button variant="primary" onclick={() => go(links.newTable)}>{m.lobby_open_table()}</Button>
  {/if}
{/snippet}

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
  @import '../../styles/breakpoints.css';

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
  }
  .archive {
    display: flex;
    align-items: center;
    gap: 12px;
    height: 56px;
    padding: 0 18px;
    border: var(--bw) solid var(--line);
    box-shadow: var(--shadow);
    border-radius: var(--r-tile);
    background: var(--surface);
    color: var(--ink);
    font-size: var(--fs-md);
    font-weight: 800;
    text-decoration: none;
  }
  .archive span {
    flex: 1;
  }
  .archive small {
    font-size: var(--fs-sm);
    font-weight: 700;
    color: var(--muted);
    font-variant-numeric: tabular-nums;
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
  @media (--phone) {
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
    h1 {
      font-size: 2.375rem;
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
      /* two buttons share the bar; a guest's single one runs full width */
      grid-auto-flow: column;
      grid-auto-columns: 1fr;
      gap: 10px;
      margin: auto calc(-1 * var(--sp-4)) calc(-1 * var(--sp-4));
      padding: 10px var(--sp-4) 12px;
      border-top: var(--bw-hair) solid var(--divider);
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
