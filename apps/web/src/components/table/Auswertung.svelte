<script lang="ts">
  import { gameName } from '../../lib/deck';
  import { logout } from '../../lib/session';
  import { settings } from '../../lib/settings.svelte';
  import { m as msg } from '../../paraglide/messages.js';
  import Disc from '../Disc.svelte';
  import ProfileMenu from '../ProfileMenu.svelte';
  import SuitIcon from '../SuitIcon.svelte';
  import { contractName, matadorText, type TableModel } from './model';
  import { type GameKey, tableStats } from './tableStats';

  let { m }: { m: TableModel } = $props();
  const t = $derived(m.t);
  const s = $derived(tableStats(t));
  const players = $derived(
    [...s.players.entries()].map(([id, p]) => ({ id, ...p })).sort((a, b) => a.loss - b.loss || a.id - b.id),
  );
  const maxGames = $derived(Math.max(1, ...s.byGame.map((g) => g.count)));
  const topText = $derived.by(() => {
    const top = s.top;
    if (!top || top.row.result.kind !== 'game') return null;
    const r = top.row.result;
    const contract = `${contractName(r.game, r.announcements)}${r.game.kind === 'null' ? '' : ` ${matadorText(r.matadors)}`}`;
    return { name: m.nameOf(top.declarerId), contract, value: top.value };
  });
  const label = (k: GameKey) =>
    k === 'ramsch'
      ? 'Ramsch'
      : gameName(k === 'grand' || k === 'null' ? { kind: k } : { kind: 'suit', trump: k }, settings.deck);
</script>

<div class="auswertung">
  <header>
    <div class="lead">
      <a class="back" href="#/table/{t.id}/liste">{msg.gr_back()}</a>
      <div class="titles">
        <h1 class="display">{msg.aw_title()}</h1>
        <span>{t.name}</span>
      </div>
    </div>
    <span class="menu"><ProfileMenu me={m.me} onLogout={logout} /></span>
  </header>

  <section class="summary on-table" aria-labelledby="aw-sum">
    <h2 id="aw-sum" class="kicker">{msg.aw_at_table()}</h2>
    <dl>
      <div>
        <dt>{msg.aw_games()}</dt>
        <dd>{s.games}</dd>
      </div>
      <div>
        <dt>{msg.rule_bock_rounds()}</dt>
        <dd>{s.bockRounds}</dd>
      </div>
      <div>
        <dt>Ramsch</dt>
        <dd>{s.ramsch}</dd>
      </div>
      <div class="top">
        <dt>
          <span class="desk-only">
            {topText ? msg.aw_top_desk({ name: topText.name, contract: topText.contract }) : msg.aw_top()}
          </span>
          <span class="phone-only">{msg.aw_top()}</span>
        </dt>
        <dd>{topText?.value ?? '–'}</dd>
        {#if topText}
          <span class="phone-only top-line">{topText.name} · {topText.contract} · {topText.value}</span>
        {/if}
      </div>
    </dl>
  </section>

  <div class="cards">
    <section class="panel card" aria-labelledby="aw-players">
      <h2 id="aw-players" class="kicker">{msg.aw_players()}</h2>
      <div class="table" role="table" aria-labelledby="aw-players">
        <div class="tr th" role="row">
          <span role="columnheader">{msg.aw_col_player()}</span>
          <span role="columnheader" class="r">
            <span class="desk-only">{msg.scoring_losses_only()}</span><span class="phone-only">
              {msg.aw_col_loss()}
            </span>
          </span>
          <span role="columnheader" class="r">{msg.aw_col_solo()}</span>
        </div>
        {#each players as p (p.id)}
          <a class="tr" role="row" href="#/table/{t.id}/auswertung/spieler/{p.id}">
            <span role="cell" class="who">
              <Disc name={m.nameOf(p.id)} tone={m.toneOf(p.id)} size={40} />
              <strong>{p.id === m.me.id ? msg.name_you({ name: m.nameOf(p.id) }) : m.nameOf(p.id)}</strong>
            </span>
            <span role="cell" class="r loss">{p.loss}</span>
            <span role="cell" class="r">{msg.aw_of({ a: p.soloWon, b: p.soloPlayed })}</span>
          </a>
        {/each}
      </div>
    </section>

    <section class="panel card" aria-labelledby="aw-games">
      <h2 id="aw-games" class="kicker">{msg.aw_games_kinds()}</h2>
      <dl class="bars">
        {#each s.byGame as g (g.key)}
          <div>
            <dt>
              {#if g.key.length === 1}<SuitIcon
                  suit={g.key as 'C'}
                  deck={settings.deckId}
                  size="0.95em"
                  cut="var(--surface)" />{/if}
              {label(g.key)}
            </dt>
            <span class="track" aria-hidden="true"><span style="width:{(g.count / maxGames) * 100}%"></span></span>
            <dd>{g.count}</dd>
          </div>
        {/each}
      </dl>
    </section>
  </div>
</div>

<style>
  .auswertung {
    min-height: 100dvh;
    display: flex;
    flex-direction: column;
    gap: 20px;
    padding: 0 28px 28px;
    background: var(--paper);
    color: var(--ink);
  }
  .auswertung :global(:focus-visible) {
    outline-color: var(--focus);
  }
  header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 22px;
    height: 72px;
  }
  .lead {
    display: flex;
    align-items: center;
    gap: 14px;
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
    font-size: var(--fs-md);
    font-weight: 600;
    color: var(--muted);
  }
  .kicker {
    font-size: var(--fs-xs);
    font-weight: 700;
    letter-spacing: 0.06em;
    text-transform: uppercase;
    color: var(--muted);
  }
  .phone-only {
    display: none;
  }
  .summary {
    display: flex;
    flex-direction: column;
    gap: 14px;
    padding: 18px 22px;
    border-radius: var(--r-card);
    background: var(--table);
    color: var(--onTable);
  }
  .summary .kicker {
    color: var(--tableMuted);
  }
  .summary dl {
    display: grid;
    grid-template-columns: 1fr 1fr 1fr 2fr;
    gap: 20px;
    align-items: end;
  }
  .summary div {
    display: flex;
    flex-direction: column-reverse;
    gap: 6px;
  }
  .summary dd {
    font-size: 2.5rem;
    font-weight: 900;
    font-family: var(--font-display);
    font-stretch: var(--wdth-bid);
    font-variant-numeric: tabular-nums;
    line-height: 1;
  }
  .summary dt {
    font-size: var(--fs-sm);
    font-weight: 600;
    color: var(--tableMuted);
  }
  .cards {
    display: grid;
    grid-template-columns: minmax(0, 1.3fr) minmax(0, 1fr);
    gap: 20px;
    align-items: stretch;
  }
  .card {
    display: flex;
    flex-direction: column;
    gap: 12px;
    padding: 16px 18px;
  }
  .table {
    display: flex;
    flex-direction: column;
  }
  .tr {
    display: grid;
    grid-template-columns: minmax(0, 1fr) 110px 120px;
    gap: 12px;
    align-items: center;
    min-height: 60px;
    border-top: var(--bw-hair) solid var(--divider);
    color: var(--ink);
    text-decoration: none;
  }
  .th {
    min-height: 0;
    padding-bottom: 8px;
    border-top: 0;
    font-size: var(--fs-xs);
    font-weight: 700;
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
  }
  .loss {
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
    display: grid;
    grid-template-columns: 84px 1fr 28px;
    gap: 14px 12px;
    align-items: center;
    margin-top: 6px;
  }
  .bars div {
    display: contents;
  }
  .bars dt {
    display: flex;
    align-items: center;
    gap: 4px;
    font-size: 0.875rem;
    font-weight: 700;
  }
  .track {
    height: 14px;
    border-radius: calc(7px * var(--radius-scale));
    background: var(--selected);
  }
  .track span {
    display: block;
    height: 100%;
    border-radius: calc(7px * var(--radius-scale));
    background: var(--fill);
  }
  .bars dd {
    text-align: right;
    font-size: 0.875rem;
    font-weight: 800;
    font-variant-numeric: tabular-nums;
  }

  @media (max-width: 760px) {
    .auswertung {
      gap: 12px;
      padding: calc(env(safe-area-inset-top) + 10px) 16px 16px;
    }
    header {
      height: auto;
    }
    .menu,
    .desk-only {
      display: none;
    }
    .phone-only {
      display: inline;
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
      font-weight: 500;
    }
    .summary {
      padding: 16px 18px;
    }
    .summary dl {
      grid-template-columns: repeat(3, 1fr);
      gap: 10px;
    }
    .summary dd {
      font-size: 1.5rem;

      font-family: var(--font-display);
      font-stretch: 100%;
    }
    .summary div {
      gap: 4px;
    }
    .summary dt {
      font-size: var(--fs-xs);
    }
    .summary .top {
      grid-column: 1 / -1;
      flex-direction: row;
      justify-content: space-between;
      align-items: center;
      gap: 10px;
      padding-top: 12px;
      border-top: var(--bw-hair) solid color-mix(in srgb, var(--onTable) 20%, transparent);
    }
    .summary .top dd {
      display: none;
    }
    .top-line {
      font-size: 0.875rem;
      font-weight: 800;
      text-align: right;
    }
    .cards {
      grid-template-columns: 1fr;
      gap: 12px;
    }
    .card {
      padding: 14px 14px 6px;
      gap: 8px;
    }
    .tr {
      grid-template-columns: minmax(0, 1fr) 64px 92px;
      gap: 10px;
      min-height: 0;
      padding: 8px 4px;
    }
    .th {
      padding: 0 4px;
      font-size: var(--fs-label);
    }
    .who {
      gap: 10px;
    }
    .who :global(.disc) {
      --size: 34px !important;
    }
    .loss {
      font-size: 1.125rem;
    }
    .r {
      font-size: 0.875rem;
    }
  }
</style>
