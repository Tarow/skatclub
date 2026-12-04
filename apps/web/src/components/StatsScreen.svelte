<script lang="ts">
  import type { Stats } from '@skat/api';
  import type { Suit } from '@skat/engine';
  import { api, describeError, type Me } from '../lib/api';
  import { gameName } from '../lib/deck';
  import { dateFmt, numFmt, rich } from '../lib/i18n.svelte';
  import { lossPoints } from '../lib/scoring';
  import { userTone } from '../lib/seats';
  import { settings } from '../lib/settings.svelte';
  import { m } from '../paraglide/messages.js';
  import Disc from './Disc.svelte';
  import PageHead from './PageHead.svelte';
  import SuitIcon from './SuitIcon.svelte';

  let { userId, me }: { userId: number; me: Me } = $props();

  let data = $state<Stats | null>(null);
  let error = $state<unknown>(null);
  // 0 = all tables
  let table = $state(0);
  $effect(() => {
    const id = userId;
    const t = table;
    (t ? api('GET /api/users/:id/stats/:table', { id, table: t }) : api('GET /api/users/:id/stats', { id }))
      .then((d) => {
        if (userId === id && table === t) data = d;
      })
      .catch((e) => (error = e));
  });

  const isSuit = (g: string | null): g is Suit => !!g && ['C', 'S', 'H', 'D'].includes(g);
  const pct = (a: number, b: number) => (b ? numFmt({ style: 'percent' }).format(a / b) : '–');
  const label = (game: string | null) => {
    if (!game) return '–';
    if (game === 'ramsch') return 'Ramsch';
    if (isSuit(game)) return gameName({ kind: 'suit', trump: game }, settings.deck);
    return gameName({ kind: game as 'grand' }, settings.deck);
  };
  const own = $derived(data ? data.user.id === me.id : false);
  const scope = $derived(table ? (data?.tableList.find((x) => x.id === table)?.name ?? '') : m.st_all_tables());
  const maxLoss = $derived(Math.max(1, ...(data?.perTable.map((p) => lossPoints(p.delta)) ?? [])));
  const day = (ts: number) =>
    new Date(ts).toDateString() === new Date().toDateString()
      ? m.time_today()
      : dateFmt({ day: '2-digit', month: '2-digit' }).format(ts);
</script>

{#snippet suit(game: string)}
  {#if isSuit(game)}<span class="glyph">
      <SuitIcon suit={game} deck={settings.deckId} size="1em" cut="var(--surface)" />
    </span>{/if}
{/snippet}

<section class="stats">
  <PageHead title={own || !data ? m.st_mine() : data.user.username}>
    {#if data && data.tableList.length}
      <label class="filter">
        <span class="sr-only">{m.st_filter()}</span>
        <select bind:value={table}>
          <option value={0}>{m.st_all_tables()}</option>
          {#each data.tableList as x (x.id)}<option value={x.id}>{x.name}</option>{/each}
        </select>
      </label>
    {/if}
  </PageHead>

  {#if error}
    <p class="field-error">{describeError(error)}</p>
  {:else if !data}
    <div class="loading" aria-busy="true"></div>
  {:else if !data.summary.handsPlayed && !table}
    <p class="panel muted none">
      {#each rich(m.st_none({ link: '\u0001' }), [m.st_none_link()]) as part, i (i)}{#if part.bold}<a href="#/">
            {part.text}
          </a>{:else}{part.text}{/if}{/each}
    </p>
  {:else}
    {@const s = data.summary}
    <div class="grid">
      <div class="col">
        <section class="panel card">
          <h2 class="kicker">{m.st_overall({ scope })}</h2>
          <dl class="kpis">
            <div>
              <dt>{m.aw_games()}</dt>
              <dd>{s.handsPlayed}</dd>
            </div>
            <div>
              <dt>{m.st_decl_won()}</dt>
              <dd>{pct(s.declarerWins, s.declarerGames)}</dd>
            </div>
            <div>
              <dt>{m.st_decl_games()}</dt>
              <dd>{s.declarerGames}</dd>
            </div>
            <div>
              <dt>{m.pc_avg_bid()}</dt>
              <dd>{s.avgBid ?? '–'}</dd>
            </div>
          </dl>
        </section>

        <section class="panel card favourites">
          <div class="head">
            <h2>{m.st_favorites()}</h2>
            <span>{m.st_share_won()}</span>
          </div>
          {#if data.byGame.length}
            <ul class="bars">
              {#each data.byGame as g (g.game)}
                <li>
                  <span class="name">{@render suit(g.game)}{label(g.game)}</span>
                  <span class="track">
                    <span class="fill" style="width:{s.declarerGames ? (g.games / s.declarerGames) * 100 : 0}%"></span>
                  </span>
                  <span class="num">{pct(g.wins, g.games)}</span>
                </li>
              {/each}
            </ul>
          {:else}
            <p class="muted">{m.st_no_decl()}</p>
          {/if}
        </section>

        <section class="panel card last10">
          <div class="head">
            <h2>{m.st_last10()}</h2>
            <span>{m.st_legend()}</span>
          </div>
          {#if data.lastSolo.length}
            <ol class="streak">
              {#each data.lastSolo as won, i (i)}
                <li class:lost={!won}>
                  {#if !won}<span aria-hidden="true">✕</span>{/if}<span class="sr-only">
                    {won ? m.li_won() : m.li_lost()}
                  </span>
                </li>
              {/each}
            </ol>
          {:else}
            <p class="muted">{m.st_no_own()}</p>
          {/if}
        </section>
      </div>

      <div class="wide">
        {#if data.perTable.length}
          <section class="panel card chart-card">
            <div class="head">
              <h2>{own ? m.st_per_table_own() : m.st_per_table()}</h2>
              <span>{m.st_per_table_hint({ n: data.perTable.length })}</span>
            </div>
            <ol class="chart" style="--n:{data.perTable.length}">
              {#each data.perTable as p (p.tableId)}
                {@const v = lossPoints(p.delta)}
                <li title={p.tableName} class:sel={p.tableId === table}>
                  <span class="stack">
                    <span class="v">{v}</span>
                    <span class="bar" class:you={own} style="height:{(v / maxLoss) * 100}%"></span>
                  </span>
                  <span class="d">{day(p.lastAt)}</span>
                </li>
              {/each}
            </ol>
          </section>
        {/if}

        <div class="pair">
          {#if data.versus.length}
            <section class="panel card">
              <h2>{m.st_versus()}</h2>
              <ul class="versus">
                {#each data.versus as v (v.userId)}
                  <li>
                    <Disc name={v.name} tone={userTone(me.id, v.userId)} size={36} />
                    <span>{m.pc_vs({ name: v.name, pct: pct(v.wins, v.games) })}</span>
                    <strong>{v.wins} : {v.games - v.wins}</strong>
                  </li>
                {/each}
              </ul>
            </section>
          {/if}
          <section class="panel card">
            <h2>{m.st_more()}</h2>
            <dl class="facts">
              <div>
                <dt>{m.st_balance()}</dt>
                <dd>{lossPoints(s.totalDelta)}</dd>
              </div>
              <div>
                <dt>{m.st_def_won()}</dt>
                <dd>{pct(s.defenderWins, s.defenderGames)}</dd>
              </div>
              <div>
                <dt>{m.st_kontra()}</dt>
                <dd>{s.kontraGiven}</dd>
              </div>
              <div>
                <dt>{m.st_ramsch()}</dt>
                <dd>{s.ramschHands} · {s.ramschLosses}</dd>
              </div>
              <div>
                <dt>{m.st_worst()}</dt>
                <dd>{lossPoints(s.worstHand)}</dd>
              </div>
            </dl>
          </section>
        </div>
      </div>
    </div>
  {/if}
</section>

<style>
  .stats {
    display: flex;
    flex-direction: column;
    gap: 20px;
  }
  .filter {
    position: relative;
  }
  /* the chevron is a mask, so it takes the theme ink */
  .filter::after {
    content: '';
    position: absolute;
    right: calc(14px + var(--bw));
    top: calc(50% - 6px);
    width: 12px;
    height: 12px;
    background: var(--ink);
    mask: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='12' height='12'%3E%3Cpath d='M2.5 4.5L6 8l3.5-3.5' fill='none' stroke='black' stroke-width='2.2' stroke-linecap='round'/%3E%3C/svg%3E");
    pointer-events: none;
  }
  .filter select {
    height: var(--tap);
    padding: 0 36px 0 16px;
    border: var(--bw) solid var(--line);
    box-shadow: var(--shadow);
    border-radius: calc(22px * var(--radius-scale));
    background: var(--surface);
    color: var(--ink);
    font: inherit;
    font-size: 0.875rem;
    font-weight: 800;
    appearance: none;
    max-width: 14rem;
    cursor: pointer;
  }
  .loading {
    height: 12rem;
    border-radius: var(--r-card);
    background: var(--divider);
  }
  .none {
    padding: 18px;
  }
  .grid {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 20px;
    align-items: start;
  }
  .col,
  .wide {
    display: flex;
    flex-direction: column;
    gap: 20px;
    min-width: 0;
  }
  .wide {
    grid-column: span 2;
  }
  .pair {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 20px;
    align-items: start;
  }
  .card {
    display: flex;
    flex-direction: column;
    gap: 12px;
    padding: 16px 18px;
  }
  .kicker {
    font-size: var(--fs-xs);
    font-weight: 700;
    letter-spacing: 0.06em;
    text-transform: uppercase;
    color: var(--muted);
  }
  h2 {
    font-size: 1rem;
    font-weight: 900;
    font-family: var(--font-display);
  }
  .head {
    display: flex;
    justify-content: space-between;
    align-items: baseline;
    gap: 10px;
  }
  .head span,
  .muted {
    font-size: var(--fs-xs);
    font-weight: 600;
    color: var(--muted);
  }
  .kpis {
    display: grid;
    grid-template-columns: repeat(2, 1fr);
    gap: 14px;
  }
  .kpis div,
  .facts div {
    display: flex;
    flex-direction: column-reverse;
    gap: 4px;
  }
  .kpis dd {
    font-size: 2.5rem;
    font-weight: 900;
    font-family: var(--font-display);
    font-stretch: var(--wdth-bid);
    font-variant-numeric: tabular-nums;
    line-height: 1;
  }
  .kpis dt {
    font-size: var(--fs-sm);
    font-weight: 600;
    color: var(--muted);
  }
  .bars {
    display: grid;
    grid-template-columns: 72px 1fr 40px;
    gap: 8px;
    align-items: center;
    margin: 0;
    padding: 0;
    list-style: none;
  }
  .bars li {
    display: contents;
  }
  .name {
    display: flex;
    align-items: center;
    gap: 3px;
    font-size: 0.875rem;
    font-weight: 700;
  }
  .glyph {
    display: inline-flex;
  }
  .track {
    height: 14px;
    border-radius: calc(7px * var(--radius-scale));
    background: var(--selected);
  }
  .fill {
    display: block;
    height: 100%;
    border-radius: calc(7px * var(--radius-scale));
    background: var(--fill);
  }
  .num {
    text-align: right;
    font-size: 0.875rem;
    font-weight: 700;
  }
  .streak {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
    margin: 0;
    padding: 0;
    list-style: none;
  }
  .streak li {
    display: grid;
    place-items: center;
    width: 26px;
    height: 26px;
    border-radius: 50%;
    background: var(--fill);
  }
  .streak li.lost {
    border: var(--bw-thin) solid var(--line);
    background: var(--seat2);
    color: var(--onAccent);
    font-size: var(--fs-xs);
    font-weight: 900;
    font-family: var(--font-display);
  }
  .chart {
    display: grid;
    grid-template-columns: repeat(var(--n), minmax(0, 1fr));
    gap: 16px;
    height: 200px;
    margin: 0;
    padding: 0 6px;
    list-style: none;
  }
  .chart li {
    display: grid;
    grid-template-rows: minmax(0, 1fr) auto;
    min-width: 0;
  }
  .stack {
    display: flex;
    flex-direction: column;
    justify-content: flex-end;
    align-items: center;
    gap: 6px;
    min-height: 0;
  }
  .chart .v {
    font-size: var(--fs-xs);
    font-weight: 700;
  }
  .bar {
    width: 100%;
    max-width: 72px;
    min-height: 2px;
    border: var(--bw-thin) solid var(--line);
    border-bottom: 0;
    border-radius: calc(6px * var(--radius-scale)) calc(6px * var(--radius-scale)) 0 0;
    background: var(--surface);
  }
  .bar.you {
    background: var(--you);
  }
  .chart .d {
    margin: 0 -8px;
    padding-top: 8px;
    border-top: var(--bw) solid var(--line);
    text-align: center;
    font-size: var(--fs-xs);
    font-weight: 600;
    color: var(--muted);
  }
  .chart li.sel .d {
    color: var(--ink);
    font-weight: 800;
  }
  .versus {
    display: grid;
    grid-template-columns: 36px 1fr auto;
    gap: 10px 12px;
    align-items: center;
    margin: 0;
    padding: 0;
    list-style: none;
  }
  .versus li {
    display: contents;
  }
  .versus span {
    font-size: 0.875rem;
    font-weight: 700;
  }
  .versus strong {
    text-align: right;
    font-size: var(--fs-md);
    font-weight: 900;
    font-family: var(--font-display);
  }
  .facts {
    display: flex;
    flex-direction: column;
  }
  .facts div {
    flex-direction: row;
    justify-content: space-between;
    gap: 10px;
    padding: 8px 0;
  }
  .facts div + div {
    border-top: var(--bw-hair) solid var(--divider);
  }
  .facts dt {
    order: -1;
    font-size: 0.875rem;
    font-weight: 600;
  }
  .facts dd {
    font-size: 0.875rem;
    font-weight: 800;
  }

  @media (max-width: 1100px) {
    .grid {
      grid-template-columns: 1fr 1fr;
    }
    .wide {
      grid-column: 1 / -1;
    }
  }
  @media (max-width: 760px) {
    .stats {
      gap: 12px;
    }
    .grid,
    .pair {
      grid-template-columns: 1fr;
      gap: 12px;
    }
    .col,
    .wide {
      gap: 12px;
    }
    .kpis dd {
      font-size: 1.75rem;

      font-family: var(--font-display);
    }
    .chart {
      gap: 8px;
      height: 160px;
    }
    .chart .d {
      margin: 0 -4px;
    }
  }
</style>
