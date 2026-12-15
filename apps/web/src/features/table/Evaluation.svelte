<script lang="ts">
  import { TERM } from '../../lib/skatTerms';
  import { links } from '../../lib/routes';
  import { gameOfKey } from '@skat/engine';
  import { gameName } from '../../lib/deck';
  import { scoreText } from '../../lib/scoring';
  import { logout } from '../../lib/session';
  import { settings } from '../../lib/settings.svelte';
  import { m } from '../../paraglide/messages.js';
  import Disc from '../../components/ui/Disc.svelte';
  import ProfileMenu from '../../components/shell/ProfileMenu.svelte';
  import { contractWithMatadors, type TableModel } from './model';
  import RulesList from './RulesList.svelte';
  import { tableStats } from './tableStats';

  let { model }: { model: TableModel } = $props();
  const t = $derived(model.t);
  const s = $derived(tableStats(t));
  const players = $derived(
    [...s.players.entries()].map(([id, p]) => ({ id, ...p })).sort((a, b) => b.delta - a.delta || a.id - b.id),
  );
  const maxGames = $derived(Math.max(1, ...s.byGame.map((g) => g.count)));
  const topText = $derived(
    s.top && {
      name: model.nameOf(s.top.declarerId),
      contract: contractWithMatadors(s.top.result),
      value: s.top.result.finalValue,
    },
  );
  const games = $derived(s.byGame.map((g) => ({ ...g, game: gameOfKey(g.key) })));
</script>

{#snippet stat(value: number | string, label: string)}
  <div class="stat">
    <strong>{value}</strong>
    <span>{label}</span>
  </div>
{/snippet}

<div class="evaluation">
  <header>
    <div class="lead">
      <a class="back" href={links.scoreSheet(t.id)}>{m.gr_back()}</a>
      <div class="titles">
        <h1 class="display">{m.ev_title()}</h1>
        <span>{t.name}</span>
      </div>
    </div>
    <span class="menu"><ProfileMenu me={model.me} onLogout={logout} /></span>
  </header>

  <div class="grid">
    <section class="band on-table" aria-label={m.ev_title()}>
      <div class="cell">{@render stat(s.games, m.ev_games())}</div>
      <div class="cell pair">
        {@render stat(s.bockRounds, m.rule_bock_rounds())}
        {@render stat(s.ramsch, TERM.ramsch)}
      </div>
      <div class="cell top">
        <div class="stat desk-only">
          <strong>{topText?.value ?? '–'}</strong>
          <span>{topText ? m.ev_top_desk({ name: topText.name, contract: topText.contract }) : m.ev_top()}</span>
        </div>
        <div class="top-row phone-only">
          <span>{m.ev_top()}</span>
          {#if topText}
            <strong>{topText.name} · {topText.contract} · <b>{topText.value}</b></strong>
          {:else}
            <strong>–</strong>
          {/if}
        </div>
      </div>
    </section>

    <section class="panel card" aria-labelledby="aw-players">
      <h2 id="aw-players" class="sr-only">{m.ev_players()}</h2>
      <div class="table" role="table" aria-labelledby="aw-players">
        <div class="tr th" role="row">
          <span role="columnheader">#</span>
          <span role="columnheader">{m.ev_col_player()}</span>
          <span role="columnheader" class="r">{m.ev_col_loss()}</span>
          <span role="columnheader" class="r">{m.ev_col_solo()}</span>
        </div>
        {#each players as p, i (p.id)}
          <a class="tr" role="row" href={links.player(t.id, 'evaluation', p.id)}>
            <span role="cell" class="place">{i + 1}.</span>
            <span role="cell" class="who">
              <Disc name={model.nameOf(p.id)} tone={model.toneOf(p.id)} size={40} />
              <strong>{model.nameOf(p.id)}</strong>
            </span>
            <span role="cell" class="r total">{scoreText(model.direction, p.delta)}</span>
            <span role="cell" class="r">{p.soloPlayed}</span>
          </a>
        {/each}
      </div>
    </section>

    <section class="panel card" aria-labelledby="aw-games">
      <div class="head">
        <h2 id="aw-games">{m.ev_games_kinds()}</h2>
        <span>{m.ev_games()}</span>
      </div>
      <dl class="bars">
        {#each games as g (g.key)}
          <div>
            <dt>{gameName(g.game, settings.deck)}</dt>
            <span class="track" aria-hidden="true"><span style="width:{(g.count / maxGames) * 100}%"></span></span>
            <dd>{g.count}</dd>
          </div>
        {/each}
        <div class="sum">
          <dt>{m.ev_total()}</dt>
          <dd>{s.games}</dd>
        </div>
      </dl>
    </section>

    <RulesList settings={t.settings} variant="titled" />
  </div>
</div>

<style>
  @import '../../styles/breakpoints.css';

  .evaluation {
    min-height: 100dvh;
    display: flex;
    flex-direction: column;
    padding: 0 28px 28px;
    background: var(--paper);
    color: var(--ink);
  }
  .evaluation :global(:focus-visible) {
    outline-color: var(--focus);
  }
  header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 22px;
    height: 72px;
    margin-bottom: 4px;
  }
  .lead {
    display: flex;
    align-items: center;
    gap: 16px;
    min-width: 0;
  }
  .back {
    flex: none;
    display: grid;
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
    white-space: nowrap;
    text-decoration: none;
  }
  .titles {
    display: flex;
    align-items: baseline;
    gap: 14px;
    min-width: 0;
  }
  h1 {
    font-size: 2.5rem;
    font-family: var(--font-display);
    line-height: 1;
  }
  .titles span {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    font-size: 1rem;
    font-weight: 700;
    color: var(--muted);
  }
  .phone-only {
    display: none;
  }
  /* band and cards share one set of columns so their edges line up */
  .grid {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 20px;
    align-items: stretch;
  }
  .band {
    grid-column: 1 / -1;
    display: grid;
    grid-template-columns: subgrid;
    border-radius: var(--r-card);
    background: var(--table);
    color: var(--onTable);
  }
  .cell {
    min-width: 0;
    padding: 18px 20px;
  }
  .cell + .cell {
    box-shadow: -10px 0 0 -9px color-mix(in srgb, var(--onTable) 14%, var(--table));
  }
  .pair {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 20px;
  }
  .stat {
    display: flex;
    flex-direction: column;
    gap: 8px;
    min-width: 0;
  }
  .stat strong {
    font-size: 2.5rem;
    font-weight: 900;
    font-family: var(--font-display);
    font-stretch: var(--wdth-bid);
    font-variant-numeric: tabular-nums;
    line-height: 1;
  }
  .stat span {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    font-size: var(--fs-sm);
    font-weight: 600;
    color: var(--tableMuted);
  }
  .card {
    display: flex;
    flex-direction: column;
    gap: 8px;
    min-width: 0;
    padding: 16px 18px;
  }
  .head {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 10px;
    height: 22px;
  }
  .head h2 {
    font-size: 1rem;
    font-weight: 900;
    white-space: nowrap;
  }
  .head span {
    font-size: var(--fs-xs);
    font-weight: 600;
    color: var(--muted);
    white-space: nowrap;
  }
  .table {
    display: flex;
    flex-direction: column;
  }
  .tr {
    display: grid;
    grid-template-columns: 22px minmax(0, 1fr) 56px 84px;
    gap: 12px;
    align-items: center;
    height: 68px;
    border-top: var(--bw-hair) solid var(--divider);
    color: var(--ink);
    text-decoration: none;
  }
  .th {
    height: 22px;
    margin-bottom: 8px;
    border-top: 0;
    font-size: var(--fs-xs);
    font-weight: 600;
    color: var(--muted);
  }
  .place {
    font-size: var(--fs-md);
    font-weight: 800;
    font-variant-numeric: tabular-nums;
    color: var(--muted);
  }
  .r {
    text-align: right;
    font-size: var(--fs-md);
    font-weight: 700;
    font-variant-numeric: tabular-nums;
  }
  .th .r {
    font-size: inherit;
    font-weight: inherit;
  }
  .total {
    font-size: 1.375rem;
    font-weight: 900;
    font-family: var(--font-display);
  }
  .who {
    display: flex;
    align-items: center;
    gap: 12px;
    min-width: 0;
  }
  .who strong {
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    font-size: 1rem;
    font-weight: 800;
  }
  .bars {
    flex: 1;
    display: flex;
    flex-direction: column;
  }
  .bars div {
    display: grid;
    grid-template-columns: 64px minmax(0, 1fr) 24px;
    gap: 10px;
    align-items: center;
    height: 34px;
  }
  .bars dt {
    font-size: 0.875rem;
    font-weight: 700;
  }
  .track {
    height: 10px;
    overflow: hidden;
    border-radius: calc(5px * var(--radius-scale));
    background: var(--selected);
  }
  .track span {
    display: block;
    height: 100%;
    border-radius: calc(5px * var(--radius-scale));
    background: var(--table);
  }
  .bars dd {
    text-align: right;
    font-size: var(--fs-md);
    font-weight: 900;
    font-variant-numeric: tabular-nums;
  }
  .bars .sum {
    display: flex;
    justify-content: space-between;
    margin-top: auto;
    border-top: var(--bw) solid var(--line);
  }

  @media (--phone) {
    .evaluation {
      padding: calc(env(safe-area-inset-top) + 10px) 16px 24px;
    }
    header {
      height: auto;
      margin-bottom: 14px;
    }
    .menu,
    .desk-only {
      display: none;
    }
    .phone-only {
      display: flex;
    }
    .lead {
      gap: 12px;
    }
    .titles {
      flex-direction: column;
      gap: 0;
      line-height: 1.2;
    }
    h1 {
      font-size: var(--fs-xl);
      font-stretch: 100%;
    }
    .titles span {
      font-size: var(--fs-sm);
      font-weight: 600;
    }
    .grid {
      grid-template-columns: minmax(0, 1fr);
      gap: 12px;
    }
    .band {
      grid-template-columns: repeat(3, minmax(0, 1fr));
      gap: 12px;
      padding: 16px 18px;
    }
    .cell,
    .pair {
      display: contents;
    }
    .cell + .cell {
      box-shadow: none;
    }
    .top-row {
      grid-column: 1 / -1;
      justify-content: space-between;
      align-items: baseline;
      gap: 10px;
      padding-top: 12px;
      border-top: var(--bw-hair) solid color-mix(in srgb, var(--onTable) 14%, var(--table));
    }
    .top-row span {
      white-space: nowrap;
      font-size: var(--fs-sm);
      font-weight: 600;
      color: var(--tableMuted);
    }
    .top-row strong {
      min-width: 0;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
      font-size: 0.875rem;
      font-weight: 800;
    }
    .top-row b {
      font-weight: 900;
      font-variant-numeric: tabular-nums;
    }
    .stat {
      gap: 6px;
    }
    .stat strong {
      font-size: 1.75rem;
    }
    .stat span {
      font-size: var(--fs-xs);
    }
    .card {
      gap: 6px;
      padding: 14px 16px;
    }
    .tr {
      grid-template-columns: 18px minmax(0, 1fr) 52px 80px;
      gap: 10px;
      height: 56px;
    }
    .th {
      height: 22px;
      margin-bottom: 6px;
    }
    .place {
      font-size: 0.875rem;
    }
    .who {
      gap: 10px;
    }
    .who :global(.disc) {
      --size: 34px !important;
      border-width: 2px;
    }
    .who strong {
      font-size: var(--fs-md);
    }
    .total {
      font-size: 1.125rem;
    }
    .r {
      font-size: 0.875rem;
    }
    .bars div {
      height: 30px;
    }
    .bars .sum {
      height: 36px;
      margin-top: 4px;
    }
  }
</style>
