<script lang="ts">
  import { lossPoints, scoringName } from '../../lib/scoring';
  import { initial } from '../../lib/seats';
  import { m as msg } from '../../paraglide/messages.js';
  import type { TableModel } from './model';

  let { m, compact = false }: { m: TableModel; compact?: boolean } = $props();
  const t = $derived(m.t);
</script>

<a class="liste-card on-table" class:compact href="#/table/{t.id}/liste" aria-label={msg.lc_open()}>
  {#if compact}
    <strong>{msg.table_liste()}</strong>
    <span class="nums">
      {#each t.members as x (x.userId)}
        <span class:you={x.userId === m.me.id}>{initial(x.name)} {lossPoints(t.totals[x.userId] ?? 0)}</span>
      {/each}
    </span>
    <span class="go" aria-hidden="true">›</span>
  {:else}
    <span class="head">
      <strong>{msg.table_liste()}</strong>
      <span>{scoringName(t.settings.scoringMode)}<span class="go" aria-hidden="true">›</span></span>
    </span>
    <span class="totals" style="--n:{t.members.length}">
      {#each t.members as x (x.userId)}
        <span>
          <small>{x.name}</small>
          <b class:you={x.userId === m.me.id}>{lossPoints(t.totals[x.userId] ?? 0)}</b>
        </span>
      {/each}
    </span>
  {/if}
</a>

<style>
  .liste-card {
    display: flex;
    flex-direction: column;
    gap: 10px;
    padding: 16px 20px;
    border-radius: var(--r-card);
    background: var(--table);
    color: var(--onTable);
    text-decoration: none;
  }
  .liste-card:focus-visible {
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
  .head > span {
    display: flex;
    align-items: center;
    gap: 8px;
    font-size: var(--fs-xs);
    font-weight: 500;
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
  .compact {
    flex-direction: row;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    padding: 10px 12px 10px 18px;
    border-radius: var(--r-tile);
  }
  .compact strong {
    font-size: 1rem;
  }
  .nums {
    display: flex;
    gap: 14px;
    font-size: var(--fs-sm);
    font-weight: 700;
    font-variant-numeric: tabular-nums;
  }
</style>
