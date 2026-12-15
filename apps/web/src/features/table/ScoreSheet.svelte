<script lang="ts">
  import { TERM } from '../../lib/skatTerms';
  import { links, go } from '../../lib/routes';
  import type { ScoreRow } from '@skat/api';
  import { dateFmt, longDate } from '../../lib/format';
  import { listNames } from '../../lib/format';
  import { entryText, scoreText } from '../../lib/scoring';
  import { TONE_TEXT, TONE_VAR, initial } from '../../lib/seats';
  import { logout } from '../../lib/session';
  import { socket } from '../../lib/socket.svelte';
  import { m } from '../../paraglide/messages.js';
  import Button from '../../components/ui/Button.svelte';
  import Disc from '../../components/ui/Disc.svelte';
  import ProfileMenu from '../../components/shell/ProfileMenu.svelte';
  import GameReport from './GameReport.svelte';
  import { contractWithMatadors, type TableModel } from './model';
  import { tableStats } from './tableStats';

  let {
    model,
    handNo,
    oninvite,
    copied,
  }: { model: TableModel; handNo: number | null; oninvite: () => void; copied: boolean } = $props();

  const t = $derived(model.t);
  const archivedNote = $derived.by(() => {
    if (!t.archived) return null;
    const date = dateFmt({ day: 'numeric', month: 'long', year: 'numeric' }).format(t.archived.at);
    return t.archived.reason === 'manual' ? m.sheet_archived_manual({ date }) : m.sheet_archived_auto({ date });
  });
  const ts = $derived(tableStats(t));
  type Filter = 'all' | 'lost' | 'bock' | 'mine';
  let filter = $state<Filter>('all');
  const FILTERS: { id: Filter; label: () => string }[] = [
    { id: 'all', label: m.sheet_filter_all },
    { id: 'lost', label: m.sheet_filter_lost },
    { id: 'bock', label: m.sheet_filter_bock },
    { id: 'mine', label: m.sheet_filter_mine },
  ];

  // every member who ever appears on the sheet gets a column
  const columns = $derived.by(() => {
    const ids = t.members.map((x) => x.userId);
    for (const row of t.scores)
      for (const id of [...row.players, ...Object.keys(row.deltas).map(Number)]) if (!ids.includes(id)) ids.push(id);
    return ids;
  });
  const declarerOf = (row: ScoreRow) => (row.result.kind === 'game' ? row.players[row.result.declarer]! : null);
  const lost = (row: ScoreRow) => row.result.kind === 'ramsch' || (row.result.kind === 'game' && !row.result.won);
  const rows = $derived(
    [...t.scores].reverse().filter((row) => {
      if (filter === 'lost') return lost(row);
      if (filter === 'bock') return row.bock;
      if (filter === 'mine') return declarerOf(row) === model.me.id;
      return true;
    }),
  );
  const allNos = $derived(t.scores.map((r) => r.handNo));
  const current = $derived(handNo !== null ? (t.scores.find((r) => r.handNo === handNo) ?? null) : null);
  // desktop shows a report next to the table; default to the latest game
  const shown = $derived(current ?? t.scores.at(-1) ?? null);
  const neighbours = (n: number) => {
    const i = allNos.indexOf(n);
    return { prev: allNos[i - 1] ?? null, next: allNos[i + 1] ?? null };
  };

  function describe(row: ScoreRow) {
    const r = row.result;
    if (r.kind === 'passed')
      return {
        who: null,
        title: m.res_passed(),
        meta: m.sheet_all_passed_meta(),
        ann: '–',
        value: '–',
        res: '',
        lost: false,
      };
    if (r.kind === 'ramsch') {
      const losers = r.losers.map((s) => model.nameOf(row.players[s]));
      // plus points credit a Durchmarsch to its player instead of charging the others
      const credited = r.durchmarsch !== null && model.direction === 'higher';
      return {
        who: null,
        title: TERM.ramsch,
        meta:
          r.durchmarsch !== null
            ? m.res_player_wins({ name: model.nameOf(row.players[r.durchmarsch]) })
            : m.gr_ramsch_loses({ names: listNames(losers), count: losers.length }),
        ann: r.durchmarsch !== null ? TERM.durchmarsch : '–',
        value: r.loss,
        res: credited ? m.sheet_won() : m.sheet_lost(),
        lost: !credited,
      };
    }
    const d = row.players[r.declarer]!;
    const ann = [r.kontra !== null && TERM.kontra, r.re && TERM.re, r.overbid && m.sheet_overbid()]
      .filter(Boolean)
      .join(' · ');
    return {
      who: d,
      title: `${model.nameOf(d)} · ${contractWithMatadors(r)}`,
      meta: ann,
      ann: ann || '–',
      value: r.finalValue,
      res: r.won ? m.sheet_won() : m.sheet_lost(),
      lost: !r.won,
    };
  }
  /** null: this member dealt and sat out */
  function cell(row: ScoreRow, id: number) {
    const delta = row.deltas[id];
    if (delta !== undefined) return entryText(model.direction, delta);
    return row.dealer === id && !row.players.includes(id) ? null : '·';
  }
</script>

{#snippet entry(v: string | null)}
  {#if v === null}
    <span class="deals" role="img" aria-label={m.sheet_role_deals()}>
      <svg width="14" height="18" viewBox="0 0 14 18" aria-hidden="true">
        <rect x="1.5" y="1.5" width="11" height="15" rx="2.5" fill="none" stroke="currentColor" stroke-width="2" />
      </svg>
    </span>
  {:else}{v}{/if}
{/snippet}

{#snippet ini(id: number | null, size: number)}
  {#if id === null}
    <span class="ini ramsch" style="--s:{size}px">R</span>
  {:else}
    <span
      class="ini"
      style="--s:{size}px; background:{TONE_VAR[model.toneOf(id)]}; color:{TONE_TEXT[model.toneOf(id)]}">
      {initial(model.nameOf(id))}
    </span>
  {/if}
{/snippet}

<div class="score-sheet" class:detail={current !== null}>
  <!-- desktop: one header line across both columns; the phone keeps the big title in the list column -->
  <header class="bar">
    {#if t.archived}
      <a class="pill" href={links.archive}>{m.sheet_back_archive()}</a>
    {:else}
      <a class="pill" href={links.table(t.id)}>{m.sheet_back_table()}</a>
    {/if}
    <strong>{m.table_sheet()} · {t.name}</strong>
    <span class="menu"><ProfileMenu me={model.me} onLogout={logout} /></span>
  </header>
  <section class="main">
    <div class="nav">
      {#if t.archived}
        <a class="pill" href={links.archive}>{m.sheet_back_archive()}</a>
      {:else}
        <a class="pill" href={links.table(t.id)}>{m.sheet_back_table()}</a>
      {/if}
    </div>
    <div class="title">
      <div class="h1row">
        <h1 class="display">{m.table_sheet()}</h1>
        {#if archivedNote}<span class="archived" title={archivedNote}>
            {m.ar_closed()}<span class="sr-only"> · {archivedNote}</span>
          </span>{/if}
      </div>
      <p>
        {t.name}{#if t.archived}{' · ' + longDate(t.archived.at)}{/if}
      </p>
    </div>

    <ul class="totals on-table" aria-label={m.sheet_standings()}>
      {#each columns as id (id)}
        <li>
          <a class="tot" href={links.player(t.id, 'sheet', id)} aria-label={m.pc_label({ name: model.nameOf(id) })}></a>
          <Disc name={model.nameOf(id)} tone={model.toneOf(id)} size={34} />
          <strong>{scoreText(model.direction, t.totals[id] ?? 0)}</strong>
          <span>{model.nameOf(id)}</span>
        </li>
      {/each}
    </ul>

    <a class="to-evaluation" href={links.evaluation(t.id)}>
      <span class="line">{m.table_games_count({ n: ts.games })}</span>
      <span class="go">{m.sheet_evaluation()}</span>
    </a>

    <div class="filters" role="radiogroup" aria-label={m.sheet_filter_label()}>
      {#each FILTERS as f (f.id)}
        <button role="radio" aria-checked={filter === f.id} class:on={filter === f.id} onclick={() => (filter = f.id)}>
          {f.label()}
        </button>
      {/each}
    </div>

    <!-- phone: cards -->
    <ol class="rows">
      {#each rows as row (row.handNo)}
        {@const d = describe(row)}
        <li>
          <a href={links.scoreSheet(t.id, row.handNo)} class:sel={shown?.handNo === row.handNo} class="row">
            <span class="n">{row.handNo}</span>
            {@render ini(d.who, 40)}
            <span class="txt">
              <strong>{d.title}</strong>{#if d.meta || row.bock}<small>
                  {[row.bock && TERM.bock, d.meta].filter(Boolean).join(' · ')}
                </small>{/if}
            </span>
            <span class="val"><strong>{d.value}</strong><small class:lost={d.lost}>{d.res}</small></span>
          </a>
        </li>
      {:else}
        <li class="empty">
          {t.scores.length ? m.sheet_no_match() : m.sheet_empty()}
        </li>
      {/each}
    </ol>

    <!-- desktop: score sheet -->
    <div class="panel sheet">
      <table>
        <thead>
          <tr>
            <th>{m.sheet_col_no()}</th><th>{m.sheet_col_game()}</th><th>{m.sheet_col_announcements()}</th><th class="r">
              {m.sheet_col_value()}
            </th><th>{m.sheet_col_result()}</th>
            {#each columns as id (id)}<th class="c">{model.nameOf(id)}</th>{/each}
          </tr>
        </thead>
        <tbody>
          {#each rows as row (row.handNo)}
            {@const d = describe(row)}
            <tr class:sel={shown?.handNo === row.handNo} onclick={() => go(links.scoreSheet(t.id, row.handNo))}>
              <td class="n">{row.handNo}</td>
              <td>
                <a class="game" href={links.scoreSheet(t.id, row.handNo)}>
                  {@render ini(d.who, 30)}
                  <!-- the dealer shows as the card icon in their column -->
                  <strong>{d.title}</strong>
                </a>
              </td>
              <td class="ann">{[row.bock && TERM.bock, d.ann !== '–' && d.ann].filter(Boolean).join(' · ')}</td>
              <td class="r v">{d.value}</td>
              <td class="res" class:lost={d.lost}>{d.res}</td>
              {#each columns as id (id)}
                <td class="c" class:hit={row.deltas[id] !== undefined}>{@render entry(cell(row, id))}</td>
              {/each}
            </tr>
          {/each}
        </tbody>
      </table>
    </div>

    {#if !t.archived}
      <div class="actions">
        {#if !model.training}
          <Button size="sm" onclick={oninvite}>{copied ? m.link_copied() : m.sheet_invite()}</Button>
        {/if}
        {#if model.myMember && !model.training}
          <Button size="sm" onclick={() => socket.send({ type: 'setActive', active: !model.myMember!.active })}>
            {model.myMember.active ? m.take_break() : m.sheet_play_again()}
          </Button>
        {/if}
        {#if model.isHost && model.running}
          <Button size="sm" onclick={() => socket.send({ type: 'abort' })}>{m.sheet_redeal()}</Button>
        {/if}
        <Button size="sm" variant="dashed" onclick={() => socket.send({ type: 'leave' })}>{m.leave_table()}</Button>
      </div>
    {/if}
  </section>

  {#if shown}
    {@const nb = neighbours(shown.handNo)}
    <aside class="side panel">
      <GameReport {model} row={shown} prev={nb.prev} next={nb.next} />
    </aside>
  {/if}
</div>

<style>
  @import '../../styles/breakpoints.css';

  .deals {
    display: inline-grid;
    place-items: center;
    vertical-align: middle;
    color: var(--muted);
  }
  .score-sheet {
    display: grid;
    grid-template-columns: minmax(0, 1fr) 420px;
    gap: 24px;
    width: min(100%, 90rem);
    margin: 0 auto;
    padding: var(--sp-4) var(--sp-7) var(--sp-10);
  }
  .bar {
    display: none;
  }
  .main {
    display: flex;
    flex-direction: column;
    gap: 12px;
    min-width: 0;
  }
  .nav {
    display: flex;
    align-items: center;
    justify-content: space-between;
  }
  .pill {
    display: grid;
    place-items: center;
    height: var(--tap);
    padding: 0 16px 0 12px;
    border: var(--bw) solid var(--line);
    box-shadow: var(--shadow);
    border-radius: calc(22px * var(--radius-scale));
    background: var(--surface);
    font-size: 0.875rem;
    font-weight: 800;
    text-decoration: none;
  }
  h1 {
    font-size: 2.625rem;
    font-family: var(--font-display);
  }
  .title p {
    margin-top: 4px;
    font-size: 0.875rem;
    color: var(--muted);
  }
  .h1row {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 12px;
  }
  .title .archived {
    flex: none;
    padding: 2px 10px 3px;
    border: 2px solid var(--line);
    border-radius: calc(12px * var(--radius-scale));
    background: var(--surface);
    font-size: var(--fs-sm);
    font-weight: 800;
    color: var(--ink);
  }
  .totals {
    display: grid;
    grid-auto-flow: column;
    grid-auto-columns: 1fr;
    gap: 6px;
    margin: 0;
    padding: 14px 8px;
    border-radius: var(--r-card);
    background: var(--table);
    color: var(--onTable);
    text-align: center;
    list-style: none;
  }
  .totals li {
    position: relative;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 4px;
    min-width: 0;
  }
  .totals strong {
    font-size: 1.375rem;
    font-weight: 900;
    font-family: var(--font-display);
    line-height: 1;
  }
  .totals span {
    max-width: 100%;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    font-size: var(--fs-label);
    font-weight: 600;
    color: var(--tableMuted);
  }
  /* the whole standing is the link to the player card */
  .tot {
    position: absolute;
    inset: 0;
    border-radius: calc(14px * var(--radius-scale));
  }
  .to-evaluation {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    height: var(--tap);
    padding: 0 14px;
    border: var(--bw) solid var(--line);
    box-shadow: var(--shadow);
    border-radius: calc(22px * var(--radius-scale));
    background: var(--surface);
    color: var(--ink);
    font-size: var(--fs-sm);
    font-weight: 600;
    text-decoration: none;
  }
  .to-evaluation .line {
    flex: 1;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .to-evaluation .go {
    flex: none;
    font-size: 0.875rem;
    font-weight: 800;
  }
  .filters {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
  }
  .filters button {
    height: var(--tap);
    padding: 0 14px;
    border: var(--bw-thin) solid var(--line);
    border-radius: calc(22px * var(--radius-scale));
    background: transparent;
    font-size: 0.8125rem;
    font-weight: 800;
    cursor: pointer;
  }
  .filters button.on {
    border-color: var(--fill);
    background: var(--fill);
    color: var(--onFill);
  }
  .ini {
    flex: none;
    display: grid;
    line-height: 1;
    place-items: center;
    width: var(--s);
    height: var(--s);
    border: var(--bw-thin) solid var(--line);
    border-radius: 50%;
    font-size: calc(var(--s) * 0.43);
    font-weight: 900;
    font-family: var(--font-display);
    color: var(--ink);
  }
  .ini.ramsch {
    background: var(--selected);
  }
  .rows {
    display: none;
    flex-direction: column;
    gap: 8px;
    margin: 0;
    padding: 0;
    list-style: none;
  }
  .row {
    display: grid;
    grid-template-columns: 24px 40px minmax(0, 1fr) auto;
    gap: 10px;
    align-items: center;
    padding: 10px 12px;
    border: var(--bw) solid var(--line);
    box-shadow: var(--shadow);
    border-radius: var(--r-tile);
    background: var(--surface);
    text-decoration: none;
  }
  .row .n {
    font-size: 0.875rem;
    font-weight: 800;
    color: var(--muted2);
  }
  .txt {
    display: flex;
    flex-direction: column;
    gap: 2px;
    min-width: 0;
  }
  .txt strong {
    font-size: var(--fs-md);
    font-weight: 800;
    line-height: 1.2;
  }
  .txt small {
    font-size: var(--fs-xs);
    line-height: 1.3;
    color: var(--muted2);
  }
  .val {
    display: flex;
    flex-direction: column;
    align-items: flex-end;
  }
  .val strong {
    font-size: 1.1875rem;
    font-weight: 900;
    font-family: var(--font-display);
    line-height: 1;
  }
  .val small {
    margin-top: 3px;
    font-size: var(--fs-label);
    font-weight: 700;
    color: var(--muted);
  }
  .val small.lost,
  .res.lost {
    color: var(--alert);
  }
  .empty {
    padding: var(--sp-6) var(--sp-4);
    text-align: center;
    font-size: var(--fs-sm);
    color: var(--muted);
  }

  .sheet {
    padding: 10px;
    overflow-x: auto;
  }
  table {
    width: 100%;
    border-collapse: separate;
    border-spacing: 0 4px;
  }
  th {
    padding: 6px 8px;
    text-align: left;
    font-size: var(--fs-xs);
    font-weight: 700;
    color: var(--muted);
  }
  td {
    padding: 4px 8px;
    height: 54px;
    font-size: var(--fs-md);
  }
  tbody tr {
    cursor: pointer;
  }
  tbody tr td:first-child {
    border-radius: calc(14px * var(--radius-scale)) 0 0 calc(14px * var(--radius-scale));
  }
  tbody tr td:last-child {
    border-radius: 0 calc(14px * var(--radius-scale)) calc(14px * var(--radius-scale)) 0;
  }
  /* the open report's row; not yellow, which only ever means you */
  tbody tr.sel td {
    background: var(--selected);
    box-shadow:
      inset 0 var(--bw) 0 var(--line),
      inset 0 calc(-1 * var(--bw)) 0 var(--line);
  }
  tbody tr.sel td:first-child {
    box-shadow:
      inset 0 var(--bw) 0 var(--line),
      inset 0 calc(-1 * var(--bw)) 0 var(--line),
      inset var(--bw) 0 0 var(--line);
  }
  tbody tr.sel td:last-child {
    box-shadow:
      inset 0 var(--bw) 0 var(--line),
      inset 0 calc(-1 * var(--bw)) 0 var(--line),
      inset calc(-1 * var(--bw)) 0 0 var(--line);
  }
  .r {
    text-align: right;
  }
  .c {
    width: 52px;
    text-align: center;
    color: var(--muted);
  }
  td.c.hit {
    font-weight: 800;
    color: var(--ink);
  }
  .n {
    font-weight: 800;
  }
  .game {
    display: flex;
    align-items: center;
    gap: 10px;
    text-decoration: none;
  }
  .game strong {
    font-weight: 800;
  }
  .ann {
    font-size: var(--fs-xs);
    font-weight: 600;
  }
  .v {
    font-weight: 900;
    font-family: var(--font-display);
  }
  .res {
    font-size: var(--fs-sm);
    font-weight: 700;
    color: var(--muted);
  }

  .actions {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    margin-top: 8px;
  }
  .side {
    display: flex;
    flex-direction: column;
    align-self: start;
    position: sticky;
    top: var(--sp-4);
    max-height: calc(100dvh - 2rem);
    overflow: auto;
    padding: 18px 20px;
  }

  /* desktop: the standings band runs disc, number and name side by side */
  @media (--desktop) {
    .score-sheet {
      row-gap: 18px;
      padding-top: 14px;
    }
    .bar {
      grid-column: 1 / -1;
      display: flex;
      align-items: center;
      gap: var(--sp-4);
    }
    .bar strong {
      font-size: var(--fs-md);
      font-weight: 800;
    }
    .bar .menu {
      margin-left: auto;
    }
    .main {
      gap: 14px;
    }
    .nav,
    .title:not(:has(.archived)),
    h1,
    .title p:not(.archived) {
      display: none;
    }
    .filters button {
      padding: 0 16px;
      background: var(--surface);
      font-size: 0.875rem;
    }
    .filters button.on {
      background: var(--fill);
    }
    .to-evaluation {
      height: 52px;
      padding: 0 8px 0 18px;
      border-radius: var(--r-card);
    }
    .to-evaluation .go {
      display: flex;
      align-items: center;
      height: 36px;
      padding: 0 14px;
      border-radius: calc(18px * var(--radius-scale));
      background: var(--selected);
    }
    .totals {
      gap: 10px;
      padding: 12px 14px;
      text-align: left;
    }
    .totals li {
      display: grid;
      grid-template-columns: auto minmax(0, 1fr);
      grid-template-areas: 'disc num' 'disc name';
      align-items: center;
      justify-content: start;
      column-gap: var(--sp-3);
      row-gap: 0;
    }
    /* Disc sets its size inline, so the larger band disc needs !important */
    .totals li > :global(.disc) {
      grid-area: disc;
      --size: 40px !important;
    }
    .totals strong {
      grid-area: num;
      font-size: var(--fs-2xl);
    }
    .totals span {
      grid-area: name;
    }
  }

  @media not (--desktop) {
    .score-sheet {
      grid-template-columns: minmax(0, 1fr);
      padding: calc(env(safe-area-inset-top) + 10px) 16px calc(env(safe-area-inset-bottom) + 16px);
    }
    .rows {
      display: flex;
    }
    .sheet {
      display: none;
    }
    /* phone: the report replaces the list instead of sitting beside it */
    .side {
      display: none;
    }
    .detail .main {
      display: none;
    }
    .detail .side {
      display: block;
      position: static;
      max-height: none;
      padding: 0;
      border: 0;
      background: none;
    }
  }
</style>
