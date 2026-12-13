<script lang="ts">
  import type { ChartSeries } from '../../lib/modeChart';
  import { numFmt } from '../../lib/format';
  import { scoreText } from '../../lib/scoring';
  import { m } from '../../paraglide/messages.js';
  import StatCard from './StatCard.svelte';

  /** one block per scoring mode; there is no total across them on purpose */
  let { series, class: cls = '' }: { series: ChartSeries[]; class?: string } = $props();

  const blocks = $derived(
    series.map((s) => {
      const deltas = s.tables.map((t) => t.delta);
      const avg = deltas.reduce((a, b) => a + b, 0) / deltas.length;
      // deltas are booked so that higher is better, so the best table is the highest delta in every scoring mode
      return { s, avg: scoreText(s.direction, avg), best: scoreText(s.direction, Math.max(...deltas)) };
    }),
  );
</script>

<StatCard title={m.st_modes()} caption={m.st_modes_hint()} gap={2} class="modes {cls}">
  <div class="blocks">
    {#each blocks as b (b.s.key)}
      <div class="block">
        <div class="name">
          <span class="swatch" style="background:{b.s.color}" aria-hidden="true"></span>
          <h3>{b.s.name}</h3>
          <span class="hint">{b.s.direction === 'lower' ? m.st_lower() : m.st_higher()}</span>
        </div>
        <dl>
          <div>
            <dt>{m.st_tables()}</dt>
            <dd class="v">{numFmt().format(b.s.tables.length)}</dd>
          </div>
          <div>
            <dt>{m.st_avg()}</dt>
            <dd class="v">{b.avg}</dd>
          </div>
          <div>
            <dt>{m.st_best()}</dt>
            <dd class="v">{b.best}</dd>
          </div>
        </dl>
      </div>
    {/each}
  </div>
</StatCard>

<style>
  :global(.modes.card) {
    padding-bottom: 4px;
  }
  .block {
    display: flex;
    flex-direction: column;
    gap: 10px;
    padding: 12px 0;
  }
  .block + .block {
    border-top: 1.5px solid var(--divider);
  }
  .name {
    display: flex;
    align-items: center;
    gap: 8px;
    height: 20px;
    min-width: 0;
  }
  .swatch {
    flex: none;
    width: 16px;
    height: 4px;
    border-radius: 2px;
  }
  h3 {
    font-size: var(--fs-md);
    font-weight: 800;
    font-stretch: 100%;
    white-space: nowrap;
  }
  .hint {
    margin-left: auto;
    overflow: hidden;
    font-size: var(--fs-xs);
    font-weight: 600;
    color: var(--muted);
    white-space: nowrap;
    text-overflow: ellipsis;
  }
  dl {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 10px;
    margin: 0;
  }
  dl div {
    display: flex;
    flex-direction: column-reverse;
    justify-content: flex-end;
    gap: 4px;
    min-width: 0;
  }
  dd {
    align-self: flex-start;
    margin: 0;
    font-size: var(--fs-xl);
    font-weight: 900;
    font-variant-numeric: tabular-nums;
    line-height: 1;
  }
  dt {
    font-size: var(--fs-xs);
    font-weight: 600;
    color: var(--muted);
    white-space: nowrap;
  }
</style>
