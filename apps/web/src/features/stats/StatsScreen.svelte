<script lang="ts">
  import { MEDIA } from '../../lib/breakpoints';
  import type { MyStats } from '@skat/api';
  import { api, describeError, type Me } from '../../lib/api';
  import { dateFmt, numFmt } from '../../lib/format';
  import type { ChartSeries } from '../../lib/modeChart';
  import { links } from '../../lib/routes';
  import { scoringColor, scoringDirection, scoringName, scoringOrder } from '../../lib/scoring';
  import { m } from '../../paraglide/messages.js';
  import Button from '../../components/ui/Button.svelte';
  import PageHead from '../../components/ui/PageHead.svelte';
  import DotsRow from './DotsRow.svelte';
  import ModeChart from './ModeChart.svelte';
  import StatCard from './StatCard.svelte';
  import StatRow from './StatRow.svelte';
  import StatTile from './StatTile.svelte';
  import ScoringModesCard from './ScoringModesCard.svelte';
  import PeriodControl from './PeriodControl.svelte';

  let { year: initialYear, me }: { year: number | null; me: Me } = $props();

  // follows the route, and changes here without a route change when the filter is switched
  let year = $derived(initialYear);
  let data = $state<MyStats | null>(null);
  let error = $state<unknown>(null);
  $effect(() => {
    const y = year;
    api('GET /api/me/stats?year=:year&tz=:tz', { year: y ?? 0, tz: -new Date().getTimezoneOffset() })
      .then((d) => {
        if (year === y) data = d;
      })
      .catch((e) => (error = e));
  });

  // the year lives in the URL for reloads and shared links, but switching it is no step for "Zurück"
  function pickYear(y: number | null) {
    year = y;
    history.replaceState(history.state, '', links.stats(y));
  }

  const phoneQuery = matchMedia(MEDIA.phone);
  let phone = $state(phoneQuery.matches);
  $effect(() => {
    const on = () => (phone = phoneQuery.matches);
    phoneQuery.addEventListener('change', on);
    return () => phoneQuery.removeEventListener('change', on);
  });

  const n = (v: number) => numFmt().format(v);
  const pct = (a: number, b: number) =>
    b
      ? numFmt({ style: 'percent' })
          .format(Math.round((a / b) * 100) / 100)
          .replace(' ', ' ')
      : '–';

  // a placeholder of the same shape keeps every card at its final size while loading
  const EMPTY: MyStats = {
    years: [],
    games: 0,
    tables: 0,
    declarer: { games: 0, wins: 0, overbid: 0, avgBid: null, last: [], longestStreak: 0, highest: null },
    defender: { games: 0, wins: 0 },
    kinds: {
      suit: { games: 0, wins: 0 },
      grand: { games: 0, wins: 0 },
      null: { games: 0, wins: 0 },
      hand: { games: 0, wins: 0 },
    },
    kontra: { games: 0, wins: 0 },
    re: { games: 0, wins: 0 },
    places: [0, 0, 0],
    modes: [],
  };
  const s = $derived(data ?? EMPTY);
  const loading = $derived(!data);

  // most tables first, then the registry order; the colour stays with the scoring mode
  const series = $derived<ChartSeries[]>(
    s.modes
      .map((md) => ({
        key: md.id,
        name: scoringName(md.id),
        direction: scoringDirection(md.id),
        color: scoringColor(md.id),
        tables: md.tables,
      }))
      .sort((a, b) => b.tables.length - a.tables.length || scoringOrder(a.key) - scoringOrder(b.key)),
  );
  const firstTable = $derived(Math.min(...s.modes.flatMap((md) => md.tables.map((t) => t.lastAt))));
  const end = $derived(year && year < new Date().getFullYear() ? new Date(year + 1, 0, 1).getTime() - 1 : Date.now());
  const range = $derived.by(() => {
    if (year) return m.st_chart_year({ year });
    if (!Number.isFinite(firstTable)) return '';
    const date = dateFmt({ month: 'long', year: 'numeric' }).format(firstTable);
    return phone ? m.st_since({ date }) : m.st_chart_since({ date });
  });

  const kinds = $derived([
    { label: m.st_kind_suit(), k: s.kinds.suit },
    { label: m.st_kind_grand(), k: s.kinds.grand },
    { label: m.st_kind_null(), k: s.kinds.null },
    { label: m.st_kind_hand(), k: s.kinds.hand },
  ]);
  const placed = $derived(s.places.reduce((a, b) => a + b, 0));
  const d = $derived(s.declarer);
  const kindName = (g: string) =>
    g === 'grand' ? m.st_kind_grand() : g === 'null' ? m.st_kind_null() : m.st_kind_suit();
  const noGames = $derived(data !== null && data.years.length === 0);
</script>

<section class="stats" class:loading aria-busy={loading}>
  {#if noGames}
    <PageHead title="" {me} />
    <div class="panel none">
      <h1>{m.st_none_title()}</h1>
      <p>{m.st_none_text()}</p>
      <Button variant="primary" size="lg" href={links.lobby}>{m.st_to_tables()}</Button>
    </div>
  {:else}
    <PageHead title={m.st_mine()} {me}>
      <PeriodControl value={year} years={s.years} onchange={pickYear} />
    </PageHead>

    {#if error}
      <p class="field-error" role="alert">{describeError(error)}</p>
    {/if}

    <div class="grid">
      <StatTile value={n(s.games)} label={m.st_games()} sub={m.st_games_sub({ n: s.tables })} />
      <StatTile
        value={n(d.games)}
        label={m.st_solo()}
        sub={m.st_won_share({ n: n(d.wins), pct: pct(d.wins, d.games) })} />
      <StatTile
        value={n(s.defender.games)}
        label={m.st_defence()}
        sub={m.st_won_share({ n: n(s.defender.wins), pct: pct(s.defender.wins, s.defender.games) })} />
      <StatTile
        value={n(s.places[0] ?? 0)}
        label={m.st_table_wins()}
        sub={m.st_of_tables({ n: placed, pct: pct(s.places[0] ?? 0, placed) })} />

      <ModeChart {series} {end} {range} {phone} {loading} class={series.length ? 'chart' : 'chart wide'} />
      {#if series.length}<ScoringModesCard {series} />{/if}

      <StatCard title={m.st_solo()} caption={m.st_last10()}>
        <div class="rows">
          <DotsRow results={d.last} {loading} />
          <StatRow label={m.st_won()} value={n(d.wins)} meta={pct(d.wins, d.games)} />
          <StatRow label={m.st_overbid()} value={n(d.overbid)} meta={pct(d.overbid, d.games)} />
          <StatRow label={m.st_avg_bid()} value={d.avgBid === null ? '–' : n(d.avgBid)} />
        </div>
      </StatCard>
      <StatCard title={m.st_kinds()} caption={m.st_kinds_hint()}>
        <div class="rows">
          {#each kinds as { label, k } (label)}
            <StatRow {label} share={d.games ? k.games / d.games : 0} value={n(k.games)} meta={pct(k.wins, k.games)} />
          {/each}
        </div>
      </StatCard>
      <StatCard title={m.st_places()} caption={m.st_places_hint({ n: placed })}>
        <div class="rows">
          {#each s.places as count, i (i)}
            <StatRow
              label={m.st_place({ n: i + 1 })}
              share={placed ? count / placed : 0}
              value={n(count)}
              meta={pct(count, placed)} />
          {/each}
        </div>
      </StatCard>
      <StatCard title={m.st_records()}>
        <div class="rows">
          <StatRow
            label={m.st_highest()}
            value={d.highest ? n(d.highest.value) : '–'}
            meta={d.highest ? kindName(d.highest.game) : ''} />
          <StatRow label={m.st_streak()} value={n(d.longestStreak)} meta={m.st_streak_unit()} />
          <StatRow label={m.st_kontra()} value={n(s.kontra.games)} meta={pct(s.kontra.wins, s.kontra.games)} />
          <StatRow label={m.st_re()} value={n(s.re.games)} meta={pct(s.re.wins, s.re.games)} />
        </div>
      </StatCard>
    </div>
  {/if}
</section>

<style>
  @import '../../styles/breakpoints.css';

  .stats {
    display: flex;
    flex-direction: column;
    gap: 20px;
  }
  .grid {
    display: grid;
    grid-template-columns: repeat(4, minmax(0, 1fr));
    gap: 20px;
    align-items: stretch;
  }
  .grid > :global(.chart) {
    grid-column: span 3;
  }
  .grid > :global(.chart.wide) {
    grid-column: 1 / -1;
  }
  .rows {
    display: flex;
    flex-direction: column;
  }
  /* loading: the numbers become bars of their final size */
  .loading :global(.v) {
    border-radius: calc(6px * var(--radius-scale));
    background: var(--selected);
    color: transparent;
  }
  .loading :global(.v:not(:empty)) {
    min-width: 24px;
  }
  .none {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: 8px;
    padding: 24px;
  }
  .none h1 {
    font-size: 1rem;
    font-weight: 900;
    font-stretch: 100%;
  }
  .none p {
    margin-bottom: 12px;
    font-size: 0.875rem;
    font-weight: 600;
    color: var(--muted);
  }
  /* the stats board has the narrower back pill of the archive */
  .stats > :global(.page-head .back) {
    padding: 0 16px 0 12px;
    font-size: 0.875rem;
  }
  .stats > :global(.page-head h1:empty) {
    display: none;
  }

  @media (max-width: 1100px) {
    .grid {
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }
    .grid > :global(.chart),
    .grid > :global(.modes) {
      grid-column: 1 / -1;
    }
  }
  @media (--phone) {
    .stats {
      gap: 0;
    }
    .stats > :global(.page-head) {
      gap: 0 var(--sp-3);
    }
    .stats > :global(.page-head h1) {
      margin-top: 12px;
      padding: 0 2px;
      font-size: 2rem;
      font-stretch: 112%;
      white-space: nowrap;
    }
    .stats > :global(.page-head .extra) {
      margin-top: 16px;
    }
    .grid {
      gap: 12px;
      margin-top: 12px;
    }
    .none {
      margin-top: 16px;
    }
    .grid > :global(*:not(.tile)) {
      grid-column: 1 / -1;
    }
  }
</style>
