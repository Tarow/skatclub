<script lang="ts">
  import { links } from '../../lib/routes';
  import { onMount } from 'svelte';
  import type { ArchivedTable } from '@skat/api';
  import { api, describeError, type Me } from '../../lib/api';
  import { dateFmt, longDate, weekday } from '../../lib/format';
  import { placeIn, scoreText, scoringDirection } from '../../lib/scoring';
  import { seatTone } from '../../lib/seats';
  import { m } from '../../paraglide/messages.js';
  import Button from '../../components/ui/Button.svelte';
  import Disc from '../../components/ui/Disc.svelte';

  let { me }: { me: Me } = $props();

  let tables = $state<ArchivedTable[]>([]);
  let total = $state<number | null>(null);
  let loading = $state(false);
  let error = $state<unknown>(null);
  let selectedId = $state<number | null>(null);

  async function more() {
    if (loading || (total !== null && tables.length >= total)) return;
    loading = true;
    try {
      const page = await api('GET /api/tables/archived?offset=:offset', { offset: tables.length });
      total = page.total;
      tables = [...tables, ...page.tables.filter((t) => !tables.some((x) => x.id === t.id))];
      error = null;
    } catch (e) {
      error = e;
    } finally {
      loading = false;
    }
  }
  onMount(more);

  // the next page loads once the end of the list scrolls into view
  function sentinel(el: HTMLElement) {
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) void more();
      },
      {
        rootMargin: '200px',
      },
    );
    io.observe(el);
    return () => io.disconnect();
  }

  const strip = (s: string) => s.replace(/\.$/, '');
  const day = (t: number) => dateFmt({ day: 'numeric' }).format(t).replace(/\.$/, '');
  const shortDate = (t: number) => `${weekday(t)} ${strip(dateFmt({ day: 'numeric', month: 'short' }).format(t))}`;
  const monthOf = (t: number) => dateFmt({ month: 'long', year: 'numeric' }).format(t);

  // newest first, one heading per month; the heading carries the year, so a new year is always visible
  const months = $derived.by(() => {
    const out: { label: string; list: ArchivedTable[] }[] = [];
    for (const t of tables) {
      const label = monthOf(t.lastAt);
      if (out.at(-1)?.label === label) out.at(-1)!.list.push(t);
      else out.push({ label, list: [t] });
    }
    return out;
  });

  const myDelta = (t: ArchivedTable) => t.standings.find((s) => s.userId === me.id)?.delta ?? 0;
  const points = (t: ArchivedTable, delta: number) => scoreText(scoringDirection(t.scoringMode), delta);
  const place = (t: ArchivedTable) =>
    placeIn(
      t.standings.map((s) => s.delta),
      myDelta(t),
    );
  const tone = (t: ArchivedTable, id: number) =>
    seatTone(
      t.standings.map((s) => s.userId),
      me.id,
      id,
    );
  const placeText = (t: ArchivedTable) => (t.left ? m.ar_left() : m.ar_place({ n: place(t) }));
  const rowLabel = (t: ArchivedTable) =>
    m.ar_row_label({
      name: t.name,
      date: longDate(t.lastAt),
      points: points(t, myDelta(t)),
      place: placeText(t),
    });

  const selected = $derived(tables.find((t) => t.id === selectedId) ?? tables[0]);
  const ranked = $derived(selected ? [...selected.standings].sort((a, b) => b.delta - a.delta) : []);
</script>

<section class="archive">
  <header>
    <a class="back" href={links.lobby}>{m.ar_back()}</a>
    <h1 class="display">{m.lobby_archive()}</h1>
    {#if total}<span class="count">{m.ar_count({ n: total })}</span>{/if}
  </header>

  {#if error && !tables.length}
    <p class="note" role="alert">{describeError(error)}</p>
  {:else if total === 0}
    <p class="note">{m.ar_empty()}</p>
  {:else if total !== null}
    <div class="layout">
      <div class="list">
        <div class="cols" aria-hidden="true">
          <span class="sort">{m.ar_col_date()} ▾</span><span>{m.ar_col_table()}</span><span>
            {m.ar_col_players()}
          </span><span class="num">{m.ar_col_games()}</span><span class="num">{m.ar_col_points()}</span><span
            class="num">
            {m.ar_col_place()}
          </span>
        </div>
        {#each months as mo (mo.label)}
          <section class="month">
            <h2>{mo.label}</h2>
            <ul>
              {#each mo.list as t (t.id)}
                <li>
                  <!-- phone: the row opens the score sheet; desktop: it selects the table for the final standings panel -->
                  <a class="row phone-row" href={links.scoreSheet(t.id)} aria-label={rowLabel(t)}>
                    {@render cells(t)}
                  </a>
                  <button
                    class="row desk-row"
                    class:selected={t === selected}
                    aria-pressed={t === selected}
                    aria-label={rowLabel(t)}
                    onclick={() => (selectedId = t.id)}>
                    {@render cells(t)}
                  </button>
                </li>
              {/each}
            </ul>
          </section>
        {/each}
        {#if tables.length < total}
          <div class="more" {@attach sentinel} aria-busy={loading}>
            {#if error}<Button onclick={more}>{m.ar_more()}</Button>{/if}
          </div>
        {/if}
      </div>

      {#if selected}
        <aside class="detail" aria-label={m.ar_final()}>
          <div class="on-table final">
            <div class="top">
              <span class="eyebrow">{m.ar_final()}</span><span class="closed">{m.ar_closed()}</span>
            </div>
            <h2>{selected.name}</h2>
            <p>{longDate(selected.lastAt)} · {m.table_games_count({ n: selected.games })}</p>
            <ol>
              {#each ranked as s (s.userId)}
                <li>
                  <span class="pl">
                    {placeIn(
                      selected.standings.map((x) => x.delta),
                      s.delta,
                    )}.
                  </span>
                  <Disc name={s.name} tone={tone(selected, s.userId)} size={34} />
                  <span class="who">{s.name}</span>
                  <b>{points(selected, s.delta)}</b>
                </li>
              {/each}
            </ol>
          </div>
          <div class="actions">
            <Button variant="primary" size="lg" href={links.scoreSheet(selected.id)}>{m.lobby_open_sheet()}</Button>
            <Button size="lg" href={links.evaluation(selected.id)}>{m.tm_evaluation()}</Button>
          </div>
        </aside>
      {/if}
    </div>
  {/if}
</section>

{#snippet cells(t: ArchivedTable)}
  <span class="date" aria-hidden="true">
    <b>{day(t.lastAt)}</b><small>{weekday(t.lastAt)}</small><span class="desk">{shortDate(t.lastAt)}</span>
  </span>
  <span class="name" aria-hidden="true">{t.name}</span>
  <span class="seats" aria-hidden="true">
    {#each t.standings as s (s.userId)}<Disc name={s.name} tone={tone(t, s.userId)} size={22} />{/each}
    <small>{m.table_games_count({ n: t.games })}</small>
  </span>
  <span class="games" aria-hidden="true">{t.games}</span>
  <span class="pts" aria-hidden="true">{points(t, myDelta(t))}</span>
  <span class="place" class:left={t.left} aria-hidden="true">{placeText(t)}</span>
{/snippet}

<style>
  @import '../../styles/breakpoints.css';

  .archive {
    display: flex;
    flex-direction: column;
    gap: var(--sp-5);
  }
  header {
    display: flex;
    align-items: center;
    gap: var(--sp-4);
  }
  .back {
    flex: none;
    display: inline-grid;
    place-items: center;
    height: var(--tap);
    padding: 0 16px 0 12px;
    border: var(--bw) solid var(--line);
    box-shadow: var(--shadow);
    border-radius: calc(22px * var(--radius-scale));
    background: var(--surface);
    color: var(--ink);
    font-size: 0.875rem;
    font-weight: 800;
    text-decoration: none;
  }
  h1 {
    font-size: 2.5rem;
    line-height: 1;
  }
  .count {
    align-self: flex-end;
    padding-bottom: 4px;
    font-size: var(--fs-md);
    font-weight: 600;
    color: var(--muted);
  }
  .note {
    color: var(--muted);
    font-weight: 600;
  }
  .layout {
    display: grid;
    grid-template-columns: minmax(0, 1fr) 400px;
    gap: var(--sp-6);
    align-items: start;
  }
  .list {
    padding: 14px 12px 12px;
    border: var(--bw) solid var(--line);
    box-shadow: var(--shadow);
    border-radius: var(--r-card);
    background: var(--surface);
  }
  .cols,
  .row {
    display: grid;
    grid-template-columns: 104px minmax(0, 1.2fr) minmax(0, 1fr) 64px 100px 96px;
    gap: 12px;
    align-items: center;
    padding: 0 14px;
  }
  .cols {
    height: 40px;
    font-size: var(--fs-xs);
    font-weight: 700;
    color: var(--muted);
  }
  .cols .sort {
    color: var(--ink);
  }
  .num,
  .games,
  .pts,
  .place {
    justify-self: end;
    text-align: right;
  }
  .month h2 {
    padding: 14px 14px 6px;
    font-size: var(--fs-xs);
    font-weight: 700;
    letter-spacing: 0.06em;
    text-transform: uppercase;
    color: var(--muted);
  }
  ul {
    margin: 0;
    padding: 0;
    list-style: none;
  }
  ul li + li {
    border-top: var(--bw-hair) solid var(--divider);
  }
  .row {
    width: 100%;
    min-height: 54px;
    border: 0;
    border-radius: calc(14px * var(--radius-scale));
    background: none;
    color: var(--ink);
    font: inherit;
    text-align: left;
    text-decoration: none;
    cursor: pointer;
  }
  .desk-row.selected {
    background: var(--selected);
    box-shadow: inset 0 0 0 var(--bw) var(--line);
  }
  .phone-row {
    display: none;
  }
  .date b,
  .date small {
    display: none;
  }
  .date .desk {
    font-size: var(--fs-md);
    font-weight: 600;
    white-space: nowrap;
  }
  .name {
    overflow: hidden;
    font-size: var(--fs-md);
    font-weight: 800;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .seats {
    display: flex;
    align-items: center;
    gap: 3px;
    min-width: 0;
  }
  .seats small {
    display: none;
  }
  .games {
    font-size: var(--fs-md);
    font-weight: 600;
    font-variant-numeric: tabular-nums;
  }
  .pts {
    font-family: var(--font-display);
    font-size: var(--fs-xl);
    font-weight: 900;
    font-variant-numeric: tabular-nums;
  }
  .place {
    padding: 1px 9px;
    border: 2px solid var(--line);
    border-radius: calc(12px * var(--radius-scale));
    background: var(--surface);
    font-size: var(--fs-xs);
    font-weight: 800;
    white-space: nowrap;
  }
  .place.left {
    border-style: dashed;
    color: var(--muted);
  }
  .more {
    display: grid;
    place-items: center;
    min-height: 44px;
  }
  .detail {
    display: flex;
    flex-direction: column;
    gap: var(--sp-4);
  }
  .final {
    display: flex;
    flex-direction: column;
    gap: 6px;
    padding: 18px 20px 20px;
    border-radius: var(--r-card);
    background: var(--table);
    color: var(--onTable);
  }
  .top {
    display: flex;
    justify-content: space-between;
    align-items: center;
  }
  .eyebrow {
    font-size: var(--fs-xs);
    font-weight: 700;
    letter-spacing: 0.06em;
    text-transform: uppercase;
    color: var(--tableMuted);
  }
  .closed {
    padding: 2px 10px;
    border: 2px solid var(--onTable);
    border-radius: calc(12px * var(--radius-scale));
    font-size: var(--fs-xs);
    font-weight: 800;
  }
  .final h2 {
    font-family: var(--font-display);
    font-size: var(--fs-2xl);
    font-stretch: var(--wdth-title);
    font-weight: 900;
    line-height: 1.1;
  }
  .final p {
    font-size: var(--fs-sm);
    font-weight: 600;
    color: var(--tableMuted);
  }
  ol {
    display: flex;
    flex-direction: column;
    gap: 6px;
    margin: 6px 0 0;
    padding: 0;
    list-style: none;
  }
  ol li {
    display: grid;
    grid-template-columns: 22px 34px minmax(0, 1fr) auto;
    gap: 10px;
    align-items: center;
    min-height: 44px;
  }
  .pl {
    font-size: var(--fs-sm);
    font-weight: 700;
    color: var(--tableMuted);
  }
  .who {
    overflow: hidden;
    font-weight: 800;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  ol b {
    font-family: var(--font-display);
    font-size: var(--fs-xl);
    font-weight: 900;
    font-variant-numeric: tabular-nums;
  }
  .actions {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 10px;
  }

  @media (--phone) {
    .archive {
      gap: var(--sp-3);
    }
    header {
      display: grid;
      grid-template-columns: auto 1fr;
      row-gap: 12px;
    }
    .back {
      justify-self: start;
      padding: 0 20px;
    }
    .count {
      grid-row: 1;
      grid-column: 2;
      justify-self: end;
      align-self: center;
      padding: 0;
      font-size: var(--fs-sm);
    }
    h1 {
      grid-column: 1 / -1;
      padding: 0 2px;
      font-size: var(--fs-3xl);
    }
    .layout {
      display: block;
    }
    .list {
      padding: 0;
      border: 0;
      box-shadow: none;
      background: none;
    }
    .cols,
    .detail,
    .desk-row {
      display: none;
    }
    .month {
      display: flex;
      flex-direction: column;
      gap: 8px;
      margin-top: 8px;
    }
    .month h2 {
      padding: 0 4px;
    }
    ul {
      display: flex;
      flex-direction: column;
      gap: 8px;
    }
    ul li + li {
      border-top: 0;
    }
    .phone-row {
      grid-template-columns: 44px minmax(0, 1fr) auto;
      grid-template-areas: 'date name pts' 'date seats place';
      gap: 6px 12px;
      padding: 10px 14px;
      border: var(--bw) solid var(--line);
      box-shadow: var(--shadow);
      border-radius: var(--r-tile);
      background: var(--surface);
      display: grid;
    }
    .date {
      grid-area: date;
      text-align: center;
      line-height: 1;
    }
    .date b {
      display: block;
      font-family: var(--font-display);
      font-size: 1.375rem;
      font-weight: 900;
      font-variant-numeric: tabular-nums;
    }
    .date small {
      display: block;
      margin-top: 3px;
      font-size: var(--fs-xs);
      font-weight: 700;
      color: var(--muted);
    }
    .date .desk,
    .games {
      display: none;
    }
    .name {
      grid-area: name;
    }
    .seats {
      grid-area: seats;
      gap: 3px;
    }
    .seats small {
      display: block;
      margin-left: 5px;
      overflow: hidden;
      font-size: var(--fs-xs);
      font-weight: 500;
      color: var(--muted);
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .pts {
      grid-area: pts;
      font-size: 1.1875rem;
      line-height: 1;
    }
    .place {
      grid-area: place;
    }
  }
</style>
