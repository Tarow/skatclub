<script lang="ts">
  import { links, go } from '../../lib/routes';
  import { dateFmt, numFmt, weekday } from '../../lib/format';
  import { type ChartPoint, type ChartSeries, chartGeometry, nearestPoint } from '../../lib/modeChart';
  import { scoreText } from '../../lib/scoring';
  import { m } from '../../paraglide/messages.js';
  import StatCard from './StatCard.svelte';

  /** end: the right edge of the time axis; range: the caption, e.g. "Summe seit März 2025" */
  let {
    series,
    end,
    range,
    phone,
    loading = false,
    class: cls = '',
  }: {
    series: ChartSeries[];
    end: number;
    range: string;
    phone: boolean;
    loading?: boolean;
    class?: string;
  } = $props();

  let width = $state(0);
  const size = $derived(
    phone
      ? { width, height: 230, left: 34, right: 86, tickMonths: 6 as const, labelGap: 28 }
      : { width, height: 276, left: 48, right: 120, tickMonths: 3 as const, labelGap: 32 },
  );
  const g = $derived(series.length && width ? chartGeometry(series, end, size) : null);

  const month = (d: Date) => dateFmt({ month: 'short' }).format(d).replace('.', '').slice(0, 3);
  // the year goes on the first tick and on the first tick of every new year
  const tickLabel = (d: Date, prev: Date | undefined) =>
    prev?.getFullYear() === d.getFullYear() ? month(d) : `${month(d)} ${String(d.getFullYear()).slice(2)}`;
  const gridLabel = (v: number) => (v > 0 ? '+' : '') + numFmt().format(Math.abs(v));
  const longDay = (t: number) =>
    `${weekday(t)} ${dateFmt({ day: 'numeric', month: 'short', year: 'numeric' })
      .format(t)
      .replace(/(\p{L})\./u, '$1')}`;

  const total = (s: ChartSeries) => s.tables.reduce((a, t) => a + t.delta, 0);
  const label = $derived(
    m.st_chart_label({
      range,
      list: series.map((s) => `${s.name} ${scoreText(s.direction, total(s))}`).join(', '),
    }),
  );

  let active = $state<ChartPoint | null>(null);
  const local = (e: MouseEvent) =>
    e.clientX - (e.currentTarget as Element).closest('svg')!.getBoundingClientRect().left;
  function hover(e: PointerEvent) {
    if (g && e.pointerType === 'mouse') active = nearestPoint(g.points, local(e));
  }
  // a mouse opens the score sheet of the point under it; a finger first shows the point, the next tap on it opens it
  function pick(e: MouseEvent) {
    if (!g) return;
    const p = nearestPoint(g.points, local(e));
    if (!p) return;
    if (!(e instanceof PointerEvent) || e.pointerType === 'mouse' || p === active) go(links.scoreSheet(p.table.id));
    else active = p;
  }
</script>

<StatCard title={m.st_chart()} caption={series.length ? range : undefined} gap={14} class="chart-card {cls}">
  {#if loading}
    <div class="plot" style="height:{size.height}px"></div>
  {:else if !series.length}
    <p class="empty">{m.st_chart_empty()}</p>
  {:else}
    <div class="plot" bind:clientWidth={width} style="height:{size.height}px">
      {#if g}
        <svg width={size.width} height={size.height} role="img" aria-label={label}>
          {#each g.grid as t (t.value)}
            <line class="grid" x1={g.plot.x0} x2={g.plot.x1} y1={t.y} y2={t.y} />
            <text class="tick-y" x={g.plot.x0 - 8} y={t.y + 4}>{gridLabel(t.value)}</text>
          {/each}
          {#each g.ticks as t, i (t.at.getTime())}
            <line class="tick" x1={t.x} x2={t.x} y1={g.plot.y1} y2={g.plot.y1 + 5} />
            <text class="tick-x" x={t.x} y={g.plot.y1 + 22}>{tickLabel(t.at, g.ticks[i - 1]?.at)}</text>
          {/each}
          <line class="grid" x1={g.plot.x0} x2={g.plot.x1} y1={g.plot.y1} y2={g.plot.y1} />
          {#if g.captions.up}
            <text class="caption" x={g.plot.x0 + 4} y={g.plot.y0 + (phone ? 24 : 28)}>{m.st_up()}</text>
          {/if}
          <line class="zero" x1={g.plot.x0} x2={g.plot.x1} y1={g.zeroY} y2={g.zeroY} />
          <text class="tick-y zero-label" x={g.plot.x0 - 8} y={g.zeroY + 4}>0</text>
          {#if g.captions.down}
            <text class="caption" x={g.plot.x0 + 4} y={g.plot.y1 - 8}>{m.st_down()}</text>
          {/if}
          {#each g.lines as l (l.series.key)}
            <path class="line" d={l.path} stroke={l.series.color} />
            <circle cx={l.start.x} cy={l.start.y} r="3.5" class="start" stroke={l.series.color} />
            <circle cx={l.end.x} cy={l.end.y} r="5" class="end" fill={l.series.color} />
          {/each}
          {#each g.lines as l (l.series.key)}
            <text class="name" x={g.plot.x1 + 12} y={l.labelY - 3}>{l.series.name}</text>
            <text class="total" x={g.plot.x1 + 12} y={l.labelY + (phone ? 12 : 14)}>
              {scoreText(l.series.direction, l.total)}
            </text>
          {/each}
          {#if active}
            <line class="cross" x1={active.x} x2={active.x} y1={g.plot.y0} y2={g.plot.y1} />
            <circle cx={active.x} cy={active.y} r="4" class="end" fill={active.series.color} />
          {/if}
          <!-- the hit area: the full plot height, snapping to the nearest table in x -->
          <rect
            class="hit"
            role="presentation"
            x={g.plot.x0}
            y={g.plot.y0}
            width={g.plot.x1 - g.plot.x0}
            height={g.plot.y1 - g.plot.y0}
            onpointermove={hover}
            onpointerleave={(e) => e.pointerType === 'mouse' && (active = null)}
            onclick={pick} />
        </svg>
        {#if active}
          {@const right = active.x > size.width / 2}
          <div
            class="tip"
            style="top:{Math.max(0, active.y - 40)}px; {right
              ? `right:${size.width - active.x + 12}px`
              : `left:${active.x + 12}px`}">
            <span class="tip-date">{longDay(active.table.lastAt)}</span>
            <strong>{active.table.name}</strong>
            <span>
              {m.st_tip({
                mode: active.series.name,
                n: scoreText(active.series.direction, active.table.delta),
                total: scoreText(active.series.direction, active.total),
              })}
            </span>
          </div>
        {/if}
      {/if}
    </div>
    <div class="sr-only">
      <table>
        <thead>
          <tr><th></th><th>{m.st_tables()}</th><th>{m.st_sum()}</th><th>{m.st_avg()}</th><th>{m.st_best()}</th></tr>
        </thead>
        <tbody>
          {#each series as s (s.key)}
            {@const d = s.tables.map((t) => t.delta)}
            <tr>
              <th>{s.name}</th>
              <td>{d.length}</td>
              <td>{scoreText(s.direction, total(s))}</td>
              <td>{scoreText(s.direction, total(s) / d.length)}</td>
              <td>{scoreText(s.direction, Math.max(...d))}</td>
            </tr>
          {/each}
        </tbody>
      </table>
    </div>
  {/if}
</StatCard>

<style>
  @import '../../styles/breakpoints.css';

  .plot {
    position: relative;
    min-width: 0;
  }
  svg {
    display: block;
    overflow: visible;
    font-family: var(--font-body);
  }
  text {
    font-size: 12px;
    font-weight: 600;
    font-variant-numeric: tabular-nums;
    fill: var(--muted);
  }
  .tick-y {
    text-anchor: end;
  }
  .tick-x {
    text-anchor: middle;
  }
  .grid {
    stroke: var(--divider);
    stroke-width: 1;
  }
  .tick {
    stroke: var(--line);
    stroke-width: 1.5;
  }
  .zero {
    stroke: var(--line);
    stroke-width: 2;
  }
  .zero-label,
  .caption {
    font-weight: 800;
    fill: var(--ink);
  }
  .line {
    fill: none;
    stroke-width: 2.5;
    stroke-linejoin: round;
    stroke-linecap: round;
  }
  .start {
    fill: var(--surface);
    stroke-width: 2;
  }
  .end {
    stroke: var(--surface);
    stroke-width: 2;
  }
  .name {
    font-weight: 700;
  }
  .total {
    font-size: 15px;
    font-weight: 900;
    fill: var(--ink);
  }
  .cross {
    stroke: var(--line);
    stroke-width: 1;
  }
  .hit {
    fill: transparent;
    cursor: pointer;
  }
  .tip {
    position: absolute;
    z-index: 1;
    display: flex;
    flex-direction: column;
    gap: 2px;
    padding: 10px 12px;
    border: 2px solid var(--line);
    border-radius: calc(14px * var(--radius-scale));
    background: var(--surface);
    pointer-events: none;
    font-size: var(--fs-sm);
    font-weight: 600;
    color: var(--muted);
    white-space: nowrap;
  }
  .tip-date {
    font-weight: 700;
    color: var(--ink);
  }
  .tip strong {
    font-size: 0.875rem;
    font-weight: 800;
    color: var(--ink);
  }
  .empty {
    display: grid;
    place-items: center;
    flex: 1;
    min-height: 120px;
    font-size: 0.875rem;
    font-weight: 600;
    color: var(--muted);
    text-align: center;
  }
  @media (--phone) {
    text {
      font-size: 11px;
    }
    .total {
      font-size: 13px;
    }
  }
</style>
