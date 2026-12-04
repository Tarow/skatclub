<script lang="ts">
  import type { Stats } from '@skat/api';
  import { fade, fly } from 'svelte/transition';
  import { api } from '../../lib/api';
  import { motion } from '../../lib/cardMotion';
  import { gameName } from '../../lib/deck';
  import { numFmt } from '../../lib/i18n.svelte';
  import { settings } from '../../lib/settings.svelte';
  import { m as msg } from '../../paraglide/messages.js';
  import Disc from '../Disc.svelte';
  import type { TableModel } from './model';
  import { tableStats } from './tableStats';

  let { m, userId, back }: { m: TableModel; userId: number; back: string } = $props();

  let stats = $state<Stats | null>(null);
  $effect(() => {
    const id = userId;
    stats = null;
    api('GET /api/users/:id/stats', { id })
      .then((d) => {
        if (userId === id) stats = d;
      })
      .catch(() => {});
  });

  const here = $derived(tableStats(m.t).players.get(userId) ?? null);
  const name = $derived(m.nameOf(userId));
  const isMe = $derived(userId === m.me.id);
  const role = $derived.by(() => {
    const seat = m.t.players.indexOf(userId);
    if (!m.h || seat < 0 || m.h.declarer === null) return null;
    return m.h.declarer === seat ? msg.role_declarer() : msg.role_defender();
  });
  const pct = (a: number, b: number) => (b ? numFmt({ style: 'percent' }).format(a / b) : '–');
  const favourite = $derived.by(() => {
    const g = stats?.byGame[0]?.game;
    if (!g) return '–';
    if (g === 'ramsch') return 'Ramsch';
    return gameName(g === 'grand' || g === 'null' ? { kind: g } : { kind: 'suit', trump: g as 'C' }, settings.deck);
  });
  const vs = $derived(isMe ? null : (stats?.versus.find((v) => v.userId === userId) ?? null));

  function close() {
    location.hash = back;
  }
</script>

<svelte:window onkeydown={(e) => e.key === 'Escape' && close()} />

<button class="scrim" aria-label={msg.close()} tabindex="-1" onclick={close} transition:fade={{ duration: motion(160) }}
></button>
<div
  class="card"
  role="dialog"
  aria-modal="true"
  aria-label={msg.pc_label({ name })}
  transition:fly={{ y: 40, duration: motion(220) }}
  {@attach (el) => el.querySelector<HTMLElement>('.x')?.focus()}>
  <span class="grip" aria-hidden="true"></span>
  <div class="head">
    <div class="who">
      <Disc {name} tone={m.toneOf(userId)} size={56} />
      <div>
        <strong>{isMe ? msg.name_you({ name }) : name}</strong>
        <span>
          {[stats && `@${stats.user.handle}`, role && msg.pc_role_here({ role })].filter(Boolean).join(' · ')}
        </span>
      </div>
    </div>
    <button class="x" aria-label={msg.close()} onclick={close}>✕</button>
  </div>

  <section class="here on-table">
    <h2 class="kicker">{msg.pc_here()}</h2>
    <dl>
      <div>
        <dt>{msg.scoring_losses_only()}</dt>
        <dd>{here?.loss ?? 0}</dd>
      </div>
      <div>
        <dt>{msg.pc_solo_won()}</dt>
        <dd>{here ? `${here.soloWon} / ${here.soloPlayed}` : '–'}</dd>
      </div>
      <div>
        <dt>{msg.pc_best()}</dt>
        <dd>{here?.best ?? '–'}</dd>
      </div>
    </dl>
  </section>

  <section class="panel all" aria-busy={!stats}>
    <h2 class="kicker">{msg.pc_all()}</h2>
    <dl>
      <div>
        <dt>{msg.aw_games()}</dt>
        <dd>{stats?.summary.handsPlayed ?? '–'}</dd>
      </div>
      <div>
        <dt>{msg.st_decl_won()}</dt>
        <dd>{stats ? pct(stats.summary.declarerWins, stats.summary.declarerGames) : '–'}</dd>
      </div>
      <div>
        <dt>{msg.pc_favourite()}</dt>
        <dd>{favourite}</dd>
      </div>
      <div>
        <dt>{msg.pc_avg_bid()}</dt>
        <dd>{stats?.summary.avgBid ?? '–'}</dd>
      </div>
    </dl>
  </section>

  {#if vs && vs.games}
    <div class="vs">
      <span>
        <Disc name={m.me.displayName} tone="you" size={26} />{msg.pc_vs({ name, pct: pct(vs.wins, vs.games) })}
      </span>
      <strong>{vs.wins} : {vs.games - vs.wins}</strong>
    </div>
  {/if}
</div>

<style>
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
  .kicker {
    font-size: var(--fs-xs);
    font-weight: 700;
    letter-spacing: 0.06em;
    text-transform: uppercase;
    color: var(--muted);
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
  .here .kicker,
  .here dt {
    color: var(--tableMuted);
  }
  dl {
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    gap: 10px 8px;
  }
  .all dl {
    grid-template-columns: repeat(2, 1fr);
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
  .vs {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
    padding: 0 4px;
  }
  .vs span {
    display: flex;
    align-items: center;
    gap: 8px;
    font-size: 0.875rem;
    font-weight: 700;
  }
  .vs strong {
    font-size: var(--fs-md);
    font-weight: 900;
    font-family: var(--font-display);
  }

  @media (max-width: 760px) {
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
