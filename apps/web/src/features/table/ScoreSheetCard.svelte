<script lang="ts">
  import { links } from '../../lib/routes';
  import { scoreText } from '../../lib/scoring';
  import { m } from '../../paraglide/messages.js';
  import type { TableModel } from './model';

  /** more: spell out "Ganze Liste" next to the arrow (phone table menu); otherwise just the round arrow */
  let { model, more = false, role }: { model: TableModel; more?: boolean; role?: 'menuitem' } = $props();
  const t = $derived(model.t);
</script>

<a
  class="score-sheet-card on-table"
  class:menu={more}
  href={links.scoreSheet(t.id)}
  aria-label={m.sheet_card_open()}
  {role}>
  <span class="head">
    <strong>{m.table_sheet()}</strong>
    {#if more}
      <span class="more" aria-hidden="true">{m.sheet_card_whole()} ›</span>
    {:else}
      <span class="go" aria-hidden="true">›</span>
    {/if}
  </span>
  <span class="totals" style="--n:{t.members.length}">
    {#each t.members as x (x.userId)}
      <span>
        <small>{x.name}</small>
        <b class:you={x.userId === model.me.id}>{scoreText(model.direction, t.totals[x.userId] ?? 0)}</b>
      </span>
    {/each}
  </span>
</a>

<style>
  .score-sheet-card {
    display: flex;
    flex-direction: column;
    gap: 10px;
    padding: 16px 20px;
    border-radius: var(--r-card);
    background: var(--table);
    color: var(--onTable);
    text-decoration: none;
  }
  .score-sheet-card.menu {
    padding: 14px 16px;
    border-radius: calc(22px * var(--radius-scale));
  }
  .menu .totals b {
    font-size: var(--fs-xl);
  }
  .score-sheet-card:focus-visible {
    outline: 3px solid var(--focus);
    outline-offset: 4px;
  }
  .head {
    display: flex;
    justify-content: space-between;
    align-items: baseline;
    gap: 10px;
  }
  strong {
    font-size: var(--fs-lg);
    font-weight: 900;
    font-family: var(--font-display);
  }
  .more {
    font-size: var(--fs-sm);
    font-weight: 700;
    color: var(--tableMuted);
  }
  .go {
    display: grid;
    place-items: center;
    width: 26px;
    height: 26px;
    border-radius: 50%;
    background: color-mix(in srgb, var(--onTable) 18%, transparent);
    color: var(--onTable);
    font-size: 1rem;
    font-weight: 900;
    font-family: var(--font-display);
    line-height: 1;
  }
  .totals {
    display: grid;
    grid-template-columns: repeat(var(--n), minmax(0, 1fr));
    gap: 6px;
    text-align: center;
  }
  .totals > span {
    display: flex;
    flex-direction: column;
    min-width: 0;
  }
  .totals small {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    font-size: var(--fs-sm);
    font-weight: 700;
  }
  .totals b {
    font-size: 1.375rem;
    font-weight: 900;
    font-family: var(--font-display);
    font-variant-numeric: tabular-nums;
  }
  .you {
    color: var(--youOnTable);
    background: var(--youOnTableBg);
    box-shadow: 0 0 0 3px var(--youOnTableBg);
    border-radius: calc(4px * var(--radius-scale));
  }
</style>
