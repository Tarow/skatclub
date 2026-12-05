<script lang="ts">
  import type { ScoreRow } from '@skat/engine';
  import { dateFmt } from '../../lib/format';
  import { listNames } from '../../lib/i18n.svelte';
  import { lossEntry, lossPoints, scoringName } from '../../lib/scoring';
  import { TONE_TEXT, TONE_VAR, initial } from '../../lib/seats';
  import { socket } from '../../lib/socket.svelte';
  import { m as msg } from '../../paraglide/messages.js';
  import Button from '../Button.svelte';
  import Disc from '../Disc.svelte';
  import GameReport from './GameReport.svelte';
  import { contractName, matadorText, type TableModel } from './model';
  import { tableStats } from './tableStats';

  let { m, handNo, oninvite, copied }: { m: TableModel; handNo: number | null; oninvite: () => void; copied: boolean } =
    $props();

  const t = $derived(m.t);
  const archivedNote = $derived.by(() => {
    if (!t.archived) return null;
    const date = dateFmt({ day: 'numeric', month: 'long', year: 'numeric' }).format(t.archived.at);
    return t.archived.reason === 'manual' ? msg.li_archived_manual({ date }) : msg.li_archived_auto({ date });
  });
  const ts = $derived(tableStats(t));
  const summaryMore = $derived(
    [
      '',
      msg.li_summary_more({ ramsch: ts.ramsch }),
      ts.top && msg.li_summary_top({ name: m.nameOf(ts.top.declarerId), value: ts.top.value }),
    ]
      .filter((x) => x !== null)
      .join(' · '),
  );
  type Filter = 'all' | 'lost' | 'bock' | 'mine';
  let filter = $state<Filter>('all');
  const FILTERS: { id: Filter; label: () => string }[] = [
    { id: 'all', label: msg.li_filter_all },
    { id: 'lost', label: msg.li_filter_lost },
    { id: 'bock', label: msg.li_filter_bock },
    { id: 'mine', label: msg.li_filter_mine },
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
      if (filter === 'mine') return declarerOf(row) === m.me.id;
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
    const others = (ex: number | null) => row.players.filter((p) => p !== ex).map((p) => m.nameOf(p));
    if (r.kind === 'passed')
      return {
        who: null,
        title: msg.res_passed(),
        meta: msg.li_all_passed_meta(),
        ann: '–',
        value: '–',
        res: '',
        lost: false,
      };
    if (r.kind === 'ramsch') {
      const losers = r.losers.map((s) => m.nameOf(row.players[s]));
      return {
        who: null,
        title: 'Ramsch',
        meta: msg.li_ramsch_meta({
          names: listNames(losers),
          count: losers.length,
          points: r.points[r.losers[0]!] ?? 0,
        }),
        ann: r.durchmarsch !== null ? 'Durchmarsch' : '–',
        value: r.loss,
        res: msg.li_lost(),
        lost: true,
      };
    }
    const d = row.players[r.declarer]!;
    const ann = [r.kontra !== null && 'Kontra', r.re && 'Re', r.overbid && msg.li_overbid()]
      .filter(Boolean)
      .join(' · ');
    const mat = r.game.kind === 'null' ? '' : ` ${matadorText(r.matadors)}`;
    return {
      who: d,
      title: `${m.nameOf(d)} · ${contractName(r.game, r.announcements)}${mat}`,
      meta: `${msg.li_versus({ names: listNames(others(d)) })}${ann ? ` · ${ann}` : ''}`,
      ann: ann || '–',
      value: r.finalValue,
      res: r.won ? msg.li_won() : msg.li_lost(),
      lost: !r.won,
    };
  }
  const losses = (id: number) =>
    t.scores.filter((row) => {
      const r = row.result;
      if (r.kind === 'game') return !r.won && row.players[r.declarer] === id;
      return r.kind === 'ramsch' && r.losers.some((s) => row.players[s] === id);
    }).length;
  function role(id: number, active: boolean, online: boolean) {
    const parts: string[] = [];
    if (m.running && t.dealer === id) parts.push(msg.li_role_deals());
    if (m.running && t.players.includes(id)) parts.push(msg.li_role_plays());
    if (!parts.length)
      parts.push(!active ? msg.status_on_break() : m.running ? msg.li_role_watching() : msg.li_role_ready());
    else if (!active) parts.push(msg.li_role_break_after());
    if (!online) parts.push(msg.status_offline());
    return parts.join(', ');
  }
</script>

{#snippet ini(id: number | null, size: number)}
  {#if id === null}
    <span class="ini ramsch" style="--s:{size}px">R</span>
  {:else}
    <span class="ini" style="--s:{size}px; background:{TONE_VAR[m.toneOf(id)]}; color:{TONE_TEXT[m.toneOf(id)]}">
      {initial(m.nameOf(id))}
    </span>
  {/if}
{/snippet}

<div class="liste" class:detail={current !== null}>
  <section class="main">
    <div class="nav">
      {#if t.archived}
        <a class="pill" href="#/">{msg.nav_back_tables()}</a>
      {:else}
        <a class="pill" href="#/table/{t.id}">{msg.li_back_table()}</a>
      {/if}
      <span class="desk-only">
        {t.scores.length ? msg.table_games_count({ n: t.scores.length }) : msg.li_no_game()}
      </span>
    </div>
    <div class="title">
      <h1 class="display">{msg.table_liste()}</h1>
      <p>{t.name} · {scoringName(t.settings.scoringMode)}</p>
      {#if archivedNote}<p class="archived" role="status">{archivedNote}</p>{/if}
    </div>

    <ul class="totals on-table" aria-label={msg.li_standings()}>
      {#each columns as id (id)}
        <li>
          <a class="tot" href="#/table/{t.id}/liste/spieler/{id}" aria-label={msg.pc_label({ name: m.nameOf(id) })}></a>
          <Disc name={m.nameOf(id)} tone={m.toneOf(id)} size={34} />
          <strong>{lossPoints(t.totals[id] ?? 0)}</strong>
          <span>
            {id === m.me.id ? msg.name_you({ name: m.nameOf(id) }) : m.nameOf(id)}<span class="lost-n">
              {msg.li_lost_count({ n: losses(id) })}
            </span>
          </span>
        </li>
      {/each}
    </ul>

    <a class="aw" href="#/table/{t.id}/auswertung">
      <span class="k desk-only">{msg.aw_at_table()}</span>
      <span class="line">
        {msg.table_games_count({ n: ts.games })} · {msg.li_bock_rounds({ n: ts.bockRounds })}<span class="desk-only">
          {summaryMore}
        </span>
      </span>
      <span class="go">{msg.li_auswertung()}</span>
    </a>

    <div class="filters" role="radiogroup" aria-label={msg.li_filter_label()}>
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
          <a href="#/table/{t.id}/liste/{row.handNo}" class:sel={shown?.handNo === row.handNo} class="row">
            <span class="n">{row.handNo}</span>
            {@render ini(d.who, 40)}
            <span class="txt"><strong>{d.title}</strong><small>{d.meta}{row.bock ? ' · Bock' : ''}</small></span>
            <span class="val"><strong>{d.value}</strong><small class:lost={d.lost}>{d.res}</small></span>
          </a>
        </li>
      {:else}
        <li class="empty">
          {t.scores.length ? msg.li_no_match() : msg.li_empty()}
        </li>
      {/each}
    </ol>

    <!-- desktop: score sheet -->
    <div class="panel sheet">
      <table>
        <thead>
          <tr>
            <th>{msg.li_col_no()}</th><th>{msg.li_col_game()}</th><th>{msg.li_col_announcements()}</th><th class="r">
              {msg.li_col_value()}
            </th><th>{msg.li_col_result()}</th>
            {#each columns as id (id)}<th class="c">{m.nameOf(id)}</th>{/each}
          </tr>
        </thead>
        <tbody>
          {#each rows as row (row.handNo)}
            {@const d = describe(row)}
            <tr
              class:sel={shown?.handNo === row.handNo}
              onclick={() => (location.hash = `#/table/${t.id}/liste/${row.handNo}`)}>
              <td class="n">{row.handNo}</td>
              <td>
                <a class="game" href="#/table/{t.id}/liste/{row.handNo}">
                  {@render ini(d.who, 30)}
                  <span>
                    <strong>{d.title}</strong><small>
                      {msg.sitout_deals({ name: m.nameOf(row.dealer) })}{row.bock ? ' · Bock' : ''}
                    </small>
                  </span>
                </a>
              </td>
              <td class="ann">{d.ann}</td>
              <td class="r v">{d.value}</td>
              <td class="res" class:lost={d.lost}>{d.res}</td>
              {#each columns as id (id)}
                <td class="c" class:hit={row.deltas[id] !== undefined}>
                  {row.deltas[id] !== undefined
                    ? lossEntry(row.deltas[id])
                    : row.dealer === id && !row.players.includes(id)
                      ? msg.li_role_deals()
                      : '·'}
                </td>
              {/each}
            </tr>
          {/each}
        </tbody>
        <tfoot>
          <tr>
            <td></td><td colspan="4">{msg.li_total_after({ n: t.scores.at(-1)?.handNo ?? 0 })}</td>
            {#each columns as id (id)}<td class="c">{lossPoints(t.totals[id] ?? 0)}</td>{/each}
          </tr>
        </tfoot>
      </table>
    </div>

    <section class="panel people" aria-label={msg.li_at_table()}>
      <h2>{msg.li_at_table()}</h2>
      <ul>
        {#each t.members as x (x.userId)}
          <li>
            <a href="#/table/{t.id}/liste/spieler/{x.userId}" class="p">
              <Disc name={x.name} tone={m.toneOf(x.userId)} size={36} offline={!x.online} />
              <span class="txt">
                <strong>
                  {x.userId === m.me.id ? msg.name_you({ name: x.name }) : x.name}
                </strong>{#if !t.archived}<small>
                    {role(x.userId, x.active, x.online)}
                  </small>{/if}
              </span>
              {#if x.userId === t.hostId}<span class="chip">{msg.role_host()}</span>{/if}
            </a>
          </li>
        {/each}
      </ul>
      {#if !t.archived}
        <div class="actions">
          <Button size="sm" onclick={oninvite}>{copied ? msg.link_copied() : msg.li_invite()}</Button>
          {#if m.myMember}
            <Button size="sm" onclick={() => socket.send({ type: 'setActive', active: !m.myMember!.active })}>
              {m.myMember.active ? msg.take_break() : msg.li_play_again()}
            </Button>
          {/if}
          {#if m.isHost && m.running}
            <Button size="sm" onclick={() => socket.send({ type: 'abort' })}>{msg.li_redeal()}</Button>
          {/if}
          <Button size="sm" variant="dashed" onclick={() => socket.send({ type: 'leave' })}>{msg.leave_table()}</Button>
        </div>
      {/if}
    </section>
  </section>

  {#if shown}
    {@const nb = neighbours(shown.handNo)}
    <aside class="side panel">
      <GameReport {m} row={shown} prev={nb.prev} next={nb.next} />
    </aside>
  {/if}
</div>

<style>
  .liste {
    display: grid;
    grid-template-columns: minmax(0, 1fr) 420px;
    gap: 24px;
    width: min(100%, 90rem);
    margin: 0 auto;
    padding: var(--sp-4) var(--sp-7) var(--sp-10);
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
  .nav span {
    font-size: var(--fs-sm);
    font-weight: 600;
    color: var(--muted);
  }
  .pill {
    display: grid;
    place-items: center;
    height: var(--tap);
    padding: 0 22px;
    border: var(--bw) solid var(--line);
    box-shadow: var(--shadow);
    border-radius: calc(22px * var(--radius-scale));
    background: var(--surface);
    font-size: var(--fs-md);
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
  .title .archived {
    font-weight: 700;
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
    --disc-fill-edge: var(--surface);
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
  .aw {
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
  .aw .line {
    flex: 1;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .aw .go {
    flex: none;
    font-size: 0.875rem;
    font-weight: 800;
  }
  .desk-only {
    display: none;
  }
  .filters {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
  }
  .filters button {
    height: 36px;
    padding: 0 14px;
    border: var(--bw-thin) solid var(--line);
    border-radius: calc(18px * var(--radius-scale));
    background: transparent;
    font-size: var(--fs-sm);
    font-weight: 800;
    cursor: pointer;
  }
  .filters button.on {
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
  tbody tr.sel td,
  tbody tr.sel td.c.hit {
    background: var(--you);
    color: var(--onAccent);
  }
  tbody tr.sel :is(.c, .res) {
    color: var(--onAccentMuted);
  }
  tbody tr.sel .game small {
    color: var(--onAccentMuted2);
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
  .game > span:not(.ini) {
    display: flex;
    flex-direction: column;
  }
  .game strong {
    font-weight: 800;
  }
  .game small {
    font-size: var(--fs-xs);
    color: var(--muted2);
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
  tfoot td {
    border-top: var(--bw) solid var(--line);
    font-weight: 900;
    font-family: var(--font-display);
    color: var(--ink);
  }
  tbody tr.sel .res.lost {
    color: var(--onAccent);
  }

  .people {
    display: flex;
    flex-direction: column;
    gap: 10px;
    margin-top: 8px;
    padding: 14px 16px;
  }
  .people h2 {
    font-size: var(--fs-lg);
  }
  .people ul {
    margin: 0;
    padding: 0;
    list-style: none;
  }
  .p {
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 8px 0;
    text-decoration: none;
  }
  .p .txt {
    flex: 1;
  }
  .actions {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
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

  .lost-n {
    display: none;
  }
  /* desktop: one surface tile per player instead of the table-coloured bar */
  @media (min-width: 1024px) {
    .desk-only {
      display: inline;
    }
    .aw {
      height: auto;
      padding: 10px 12px 10px 18px;
      border: 0;
      border-radius: calc(18px * var(--radius-scale));
      background: var(--table);
      color: var(--onTable);
    }
    .aw .k {
      font-size: var(--fs-sm);
      font-weight: 600;
      letter-spacing: 0.04em;
      text-transform: uppercase;
      color: var(--tableMuted);
    }
    .aw .line {
      font-size: 0.875rem;
      font-weight: 700;
    }
    .aw .go {
      display: flex;
      align-items: center;
      height: 32px;
      padding: 0 14px;
      border-radius: calc(16px * var(--radius-scale));
      background: var(--surface);
      color: var(--ink);
      font-size: var(--fs-sm);
    }
    .totals {
      grid-auto-flow: row;
      grid-template-columns: repeat(auto-fit, minmax(10rem, 1fr));
      gap: var(--sp-4);
      padding: 0;
      background: none;
      color: var(--ink);
      text-align: left;
      --disc-fill-edge: var(--line);
    }
    .totals li {
      display: grid;
      grid-template-columns: auto minmax(0, 1fr);
      grid-template-areas: 'disc num' 'disc name';
      align-items: center;
      column-gap: var(--sp-3);
      row-gap: 0;
      padding: 14px 16px;
      border: var(--bw) solid var(--line);
      box-shadow: var(--shadow);
      border-radius: var(--r-card);
      background: var(--surface);
    }
    /* Disc sets its size inline, so the larger tile disc needs !important */
    .totals li > :global(.disc) {
      grid-area: disc;
      --size: 48px !important;
    }
    .totals strong {
      grid-area: num;
      font-size: var(--fs-2xl);
      font-family: var(--font-display);
    }
    .totals span {
      grid-area: name;
      font-size: var(--fs-xs);
      color: var(--muted2);
    }
    .totals .lost-n {
      display: inline;
    }
  }

  @media (max-width: 1023px) {
    .liste {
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
