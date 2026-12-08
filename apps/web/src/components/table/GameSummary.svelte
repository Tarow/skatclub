<script lang="ts">
  import type { ScoreRow } from '@skat/api';
  import { lossEntry } from '../../lib/scoring';
  import { TONE_TEXT, TONE_VAR } from '../../lib/seats';
  import { m as msg } from '../../paraglide/messages.js';

  import { calcRows, contractWithMatadors, type TableModel } from './model';
  import ReportMeasure from './ReportMeasure.svelte';

  /** Spielbericht and Abrechnung: what was played, how it ended and what went onto the Liste.
   * Two cards on the phone, one on desktop. */
  let { m, row }: { m: TableModel; row: ScoreRow } = $props();

  const r = $derived(row.result);
  const nameAt = (s: number) => m.nameOf(row.players[s]);
  const headline = $derived.by(() => {
    if (r.kind === 'passed') return msg.res_passed();
    if (r.kind === 'ramsch')
      return r.durchmarsch !== null
        ? msg.res_player_wins({ name: nameAt(r.durchmarsch) })
        : msg.gr_ramsch_loses({ names: r.losers.map(nameAt).join(' & '), count: r.losers.length });
    const name = nameAt(r.declarer);
    return r.won ? msg.res_player_wins({ name }) : msg.res_player_loses({ name });
  });
  const tag = $derived.by(() => {
    if (r.kind === 'game') return contractWithMatadors(r);
    if (r.kind === 'ramsch') return r.durchmarsch !== null ? 'Ramsch · Durchmarsch' : 'Ramsch';
    return null;
  });
  const calc = $derived(r.kind === 'passed' ? [] : calcRows(r, nameAt));
  const listed = $derived(Object.entries(row.deltas).map(([id, delta]) => ({ id: +id, entry: lossEntry(delta) })));
</script>

<div class="summary-card">
  <header class="panel summary">
    {#if row.bock}<span class="eyebrow">{msg.table_bock_round()}</span>{/if}
    <div class="title">
      {#if tag}<span class="tag">{tag}</span>{/if}
      <h2 class="display">{headline}</h2>
    </div>
    {#if r.kind !== 'passed'}<ReportMeasure {m} {r} players={row.players} />{/if}
  </header>

  {#if r.kind !== 'passed'}
    <dl class="panel lines">
      {#each calc as c, i (i)}
        <div>
          <dt>{c.label}</dt>
          <dd>{c.op}</dd>
        </div>
      {/each}
      <div class="listed">
        <dt>{msg.rb_listed()}</dt>
        <dd>
          {#each listed as l (l.id)}
            {@const tone = m.toneOf(l.id)}
            <span class="chip" style:background={TONE_VAR[tone]} style:color={TONE_TEXT[tone]}>
              {m.nameOf(l.id)}
              {l.entry}
            </span>
          {:else}<span class="none" role="img" aria-label={msg.rb_nothing()}>–</span>{/each}
        </dd>
      </div>
    </dl>
  {/if}
</div>

<style>
  .summary-card {
    flex: none;
    display: flex;
    flex-direction: column;
    gap: 12px;
  }
  .summary {
    display: flex;
    flex-direction: column;
    gap: 12px;
    padding: 16px 18px;
  }
  .eyebrow {
    font-size: var(--fs-xs);
    font-weight: 700;
    letter-spacing: 0.04em;
    text-transform: uppercase;
    color: var(--muted);
  }
  .title {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: 10px;
  }
  .tag {
    padding: 4px 12px 5px;
    border: var(--bw) solid var(--line);
    border-radius: calc(14px * var(--radius-scale));
    background: var(--surface);
    font-size: 1.25rem;
    font-weight: 900;
    font-family: var(--font-display);
    line-height: 1.1;
  }
  h2 {
    font-size: 1.75rem;
    font-family: var(--font-display);
    font-stretch: 110%;
    line-height: 1.05;
  }
  .lines {
    padding: 6px 18px;
  }
  .lines div {
    display: flex;
    justify-content: space-between;
    gap: var(--sp-3);
    padding: 10px 0;
    font-size: var(--fs-md);
    font-weight: 600;
  }
  .lines div + div {
    border-top: var(--bw-hair) solid var(--divider);
  }
  .lines dd {
    font-weight: 800;
    white-space: nowrap;
  }
  .lines .listed {
    align-items: center;
    padding: 12px 0 10px;
    border-top: var(--bw) solid var(--line);
  }
  .lines .listed:first-child {
    border-top: 0;
  }
  .listed dt {
    white-space: nowrap;
    font-size: 1.0625rem;
    font-weight: 900;
    font-family: var(--font-display);
  }
  .listed dd {
    display: flex;
    flex-wrap: wrap;
    justify-content: flex-end;
    gap: 6px;
  }
  .listed .chip {
    border: var(--bw-thin) solid var(--line);
    font-size: 1rem;
    font-weight: 900;
    font-family: var(--font-display);
  }
  .none {
    font-size: 1rem;
    font-weight: 700;
    color: var(--muted);
  }

  /* desktop: summary and calculation share one card */
  @media (min-width: 1024px) {
    .summary-card {
      gap: 0;
      overflow: hidden;
      border: var(--bw) solid var(--line);
      box-shadow: var(--shadow);
      border-radius: var(--r-card);
      background: var(--surface);
    }
    .summary-card > .panel {
      border: 0;
      box-shadow: none;
      border-radius: 0;
      background: none;
    }
    .summary {
      padding: 18px 20px 14px;
    }
    .title {
      gap: 8px;
    }
    .tag {
      padding: 3px 12px 4px;
      border-radius: calc(12px * var(--radius-scale));
      font-size: 1.125rem;
    }
    h2 {
      font-size: 1.625rem;
    }
    .lines {
      margin: 0 20px;
      padding: 2px 0 4px;
      border-top: var(--bw-hair) solid var(--divider);
    }
  }
</style>
