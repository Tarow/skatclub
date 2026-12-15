<script lang="ts">
  import type { Stats } from '@skat/api';
  import { gameOfKey } from '@skat/engine';
  import { fade, fly } from 'svelte/transition';
  import { api } from '../../lib/api';
  import { isGuestUser } from '../../lib/errors';
  import { motion } from '../../lib/cardMotion';
  import { gameName } from '../../lib/deck';
  import { numFmt } from '../../lib/format';
  import { settings } from '../../lib/settings.svelte';
  import { m } from '../../paraglide/messages.js';
  import Disc from '../../components/ui/Disc.svelte';
  import GuestPill from '../../components/ui/GuestPill.svelte';
  import type { TableModel } from './model';
  import { tableStats } from './tableStats';
  import { BOT_LEVEL_NAME } from '../../lib/bots';

  let { model, userId, back }: { model: TableModel; userId: number; back: string } = $props();

  /** a guest's card shows only this table; a guest viewer sees only this table on every card */
  const guest = $derived(userId === model.me.id ? model.me.isGuest : isGuestUser(userId));
  const bot = $derived(model.isBot(userId));
  // bots have no numbers beyond this table: training hands count nowhere
  const onlyHere = $derived(guest || bot || model.me.isGuest);

  let stats = $state<Stats | null>(null);
  $effect(() => {
    const id = userId;
    stats = null;
    if (onlyHere) return;
    api('GET /api/users/:id/stats', { id })
      .then((d) => {
        if (userId === id) stats = d;
      })
      .catch(() => {});
  });

  const here = $derived(tableStats(model.t).players.get(userId) ?? null);
  const name = $derived(model.nameOf(userId));
  const pct = (a: number, b: number) => (b ? numFmt({ style: 'percent' }).format(a / b) : '–');
  const favourite = $derived.by(() => {
    const g = stats?.byGame[0]?.game;
    return g ? gameName(gameOfKey(g), settings.deck) : '–';
  });

  function close() {
    location.hash = back;
  }
</script>

<svelte:window onkeydown={(e) => e.key === 'Escape' && close()} />

<button class="scrim" aria-label={m.close()} tabindex="-1" onclick={close} transition:fade={{ duration: motion(160) }}
></button>
<div
  class="card"
  role="dialog"
  aria-modal="true"
  aria-label={m.pc_label({ name })}
  transition:fly={{ y: 40, duration: motion(220) }}
  {@attach (el) => el.querySelector<HTMLElement>('.x')?.focus()}>
  <span class="grip" aria-hidden="true"></span>
  <div class="head">
    <div class="who">
      <Disc {name} tone={model.toneOf(userId)} size={56} />
      <div class:row={guest}>
        <strong>{name}</strong>
        {#if guest}<GuestPill />{:else if bot && model.training}<span>
            {m.pc_bot({ level: BOT_LEVEL_NAME[model.training]() })}
          </span>{:else if stats?.user.handle}<span>@{stats.user.handle}</span>{/if}
      </div>
    </div>
    <button class="x" aria-label={m.close()} onclick={close}>✕</button>
  </div>

  <section class="here on-table" aria-label={model.t.name}>
    <dl>
      <!-- the score is already on the score sheet behind the card -->
      <div>
        <dt>{m.pc_solo_won()}</dt>
        <dd>{here ? `${here.soloWon} / ${here.soloPlayed}` : '–'}</dd>
      </div>
      <div>
        <dt>{m.pc_best()}</dt>
        <dd>{here?.best ?? '–'}</dd>
      </div>
    </dl>
  </section>

  {#if !onlyHere}
    <section class="panel all" aria-busy={!stats}>
      <h2 class="sr-only">{m.pc_all()}</h2>
      <dl>
        <div>
          <dt>{m.ev_games()}</dt>
          <dd>{stats?.summary.handsPlayed ?? '–'}</dd>
        </div>
        <div>
          <dt>{m.st_decl_won()}</dt>
          <dd>{stats ? pct(stats.summary.declarerWins, stats.summary.declarerGames) : '–'}</dd>
        </div>
        <div>
          <dt>{m.pc_favourite()}</dt>
          <dd>{favourite}</dd>
        </div>
        <div>
          <dt>{m.pc_avg_bid()}</dt>
          <dd>{stats?.summary.avgBid ?? '–'}</dd>
        </div>
      </dl>
    </section>
  {/if}
</div>

<style>
  @import '../../styles/breakpoints.css';

  .scrim {
    position: fixed;
    inset: 0;
    z-index: var(--z-modal);
    border: 0;
    background: var(--scrim);
  }
  .card {
    position: fixed;
    left: 50%;
    top: 50%;
    z-index: var(--z-modal);
    width: min(440px, calc(100% - 32px));
    max-height: calc(100dvh - 32px);
    overflow: auto;
    transform: translate(-50%, -50%);
    display: flex;
    flex-direction: column;
    gap: 14px;
    padding: 20px;
    border: var(--bw) solid var(--line);
    border-radius: calc(28px * var(--radius-scale));
    background: var(--paper);
    color: var(--ink);
    box-shadow: var(--sh-pop);
  }
  .card :global(:focus-visible) {
    outline-color: var(--focus);
  }
  .grip {
    display: none;
  }
  .head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
  }
  .who {
    display: flex;
    align-items: center;
    gap: 12px;
    min-width: 0;
  }
  .who > div {
    min-width: 0;
  }
  .who > .row {
    display: flex;
    align-items: center;
    gap: 8px;
  }
  .who strong,
  .who span {
    display: block;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .who strong {
    font-size: 1.5rem;
    font-weight: 900;
    font-family: var(--font-display);
    font-stretch: var(--wdth-title);
    line-height: 1.1;
  }
  .who span {
    font-size: var(--fs-sm);
    font-weight: 500;
    color: var(--muted);
  }
  .x {
    flex: none;
    width: var(--tap);
    height: var(--tap);
    border: var(--bw) solid var(--line);
    box-shadow: var(--shadow);
    border-radius: 50%;
    background: var(--surface);
    color: var(--ink);
    font-size: 1rem;
    font-weight: 800;
    cursor: pointer;
  }
  section {
    display: flex;
    flex-direction: column;
    gap: 10px;
    padding: 14px 16px;
    border-radius: calc(22px * var(--radius-scale));
  }
  .here {
    background: var(--table);
    color: var(--onTable);
  }
  .here dt {
    color: var(--tableMuted);
  }
  dl {
    display: grid;
    grid-template-columns: repeat(2, 1fr);
    gap: 10px 8px;
  }
  dl div {
    display: flex;
    flex-direction: column-reverse;
    gap: 3px;
    min-width: 0;
  }
  dd {
    font-size: 1.5rem;
    font-weight: 900;
    font-family: var(--font-display);
    line-height: 1;
    font-variant-numeric: tabular-nums;
  }
  .all dd {
    font-size: 1.375rem;
  }
  dt {
    font-size: var(--fs-xs);
    font-weight: 600;
    color: var(--muted);
  }

  /* desktop: a popover over the list under the standings, the page stays undimmed */
  @media not (--phone) {
    .scrim {
      background: transparent;
    }
    .card {
      left: max(28px, calc((100vw - 90rem) / 2 + 28px));
      top: 168px;
      max-height: calc(100dvh - 184px);
      transform: none;
    }
  }
  @media (--phone) {
    .card {
      left: 0;
      right: 0;
      top: auto;
      bottom: 0;
      width: auto;
      transform: none;
      padding: 12px 16px calc(env(safe-area-inset-bottom) + 12px);
      border: 0;
      border-radius: var(--r-sheet) var(--r-sheet) 0 0;
      box-shadow: none;
    }
    .grip {
      display: block;
      width: 44px;
      height: 5px;
      margin: 0 auto;
      border-radius: calc(3px * var(--radius-scale));
      background: var(--line-soft);
    }
  }
</style>
