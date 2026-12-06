<script lang="ts">
  import type { HandResult, Seat } from '@skat/engine';
  import { gameName } from '../../lib/deck';
  import { settings } from '../../lib/settings.svelte';
  import { lossEntry } from '../../lib/scoring';
  import { TONE_TEXT, TONE_VAR } from '../../lib/seats';
  import { m as msg } from '../../paraglide/messages.js';

  import { matadorText, type TableModel } from './model';

  let {
    m,
    r,
    players,
    deltas,
    measure = true,
    skatPoints,
  }: {
    m: TableModel;
    r: HandResult;
    players: number[];
    // what went onto the score sheet for this hand
    deltas: Record<number, number>;
    /** the points block above the rows; the Spielbericht shows it in its hero instead */
    measure?: boolean;
    /** Ramsch: Augen in the Skat, which go to the last trick */
    skatPoints?: number;
  } = $props();

  const seatName = (s: number) => m.nameOf(players[s]);
  // the viewer was the declarer: the value disc is theirs, so it is yellow
  const mine = $derived(r.kind === 'game' && players[r.declarer] === m.me.id);
  const listed = $derived.by(() => {
    const rows = Object.entries(deltas).map(([id, delta]) => ({ id: +id, entry: lossEntry(delta), tone: true }));
    // a won Null books nothing; it still shows as "Anna 0"
    if (!rows.length && r.kind === 'game' && r.game.kind === 'null' && r.won)
      return [{ id: players[r.declarer]!, entry: '0', tone: false }];
    return rows;
  });
  const yn = (b: boolean) => (b ? msg.rb_yes() : msg.rb_no());
  const jungfrauen = $derived(
    r.kind === 'ramsch' && r.durchmarsch === null ? ([0, 1, 2] as Seat[]).filter((s) => r.tricks[s] === 0) : [],
  );
</script>

{#snippet list()}
  <div class="listed">
    <dt>{msg.rb_listed()}</dt>
    <dd>
      {#each listed as l (l.id)}
        {@const tone = m.toneOf(l.id)}
        <span
          class="chip"
          style:background={l.tone ? TONE_VAR[tone] : 'var(--surface)'}
          style:color={l.tone ? TONE_TEXT[tone] : 'var(--ink)'}>
          {m.nameOf(l.id)}
          {l.entry}
        </span>
      {:else}<span class="none">{msg.rb_nothing()}</span>{/each}
    </dd>
  </div>
{/snippet}

{#if r.kind === 'game'}
  {@const isNull = r.game.kind === 'null'}
  {@const declShare = (r.declarerPoints / 120) * 100}
  {#if measure}<div class="points">
      {#if !isNull}
        <div class="score">
          <div><strong>{r.declarerPoints}</strong><span>{msg.rb_points_of({ name: seatName(r.declarer) })}</span></div>
          <div class="value" class:mine><strong>{r.finalValue}</strong><span>{msg.rb_game_value()}</span></div>
          <div class="right">
            <strong class="def">{r.defenderPoints}</strong><span>{msg.rb_points_defenders()}</span>
          </div>
        </div>
        <div class="bar" role="img" aria-label={msg.rb_bar_label({ a: r.declarerPoints, b: r.defenderPoints })}>
          <span class="decl" style="width:{declShare}%"></span><span class="mark"></span>
        </div>
        <p class="win">{msg.rb_to_win()}</p>
      {:else}
        <div class="score">
          <div><strong>{r.declarerTricks}</strong><span>{msg.rb_tricks_of({ name: seatName(r.declarer) })}</span></div>
          <div class="value" class:mine><strong>{r.finalValue}</strong><span>{msg.rb_game_value()}</span></div>
          <div class="right">
            <strong class="def">{r.won ? msg.rb_null_none() : msg.rb_null_one()}</strong><span>
              {msg.rb_null_allowed()}
            </span>
          </div>
        </div>
      {/if}
    </div>{/if}

  <dl class="panel lines" class:flush={!measure}>
    <div>
      <dt>
        {gameName(r.game, settings.deck)}
        {#if isNull}{r.announcements.hand ? 'Hand' : ''} {r.announcements.ouvert ? 'Ouvert' : ''}
        {:else}{r.baseValue} × {r.multiplier} ({matadorText(r.matadors)}, {msg.rb_game()}{r.announcements.hand
            ? ', Hand'
            : ''}{r.schneider ? ', Schneider' : ''}{r.schwarz ? ', Schwarz' : ''}{r.announcements.schneider
            ? `, ${msg.rb_announced()}`
            : ''}){/if}{r.bock > 1 ? ` · Bock × ${r.bock}` : ''}
      </dt>
      <dd>{r.gameValue * r.bock}</dd>
    </div>
    {#if isNull}
      <div>
        <dt>{msg.rb_bid({ bid: r.bid })}</dt>
        <dd>{r.overbid ? msg.rb_overbid() : msg.rb_covered()}</dd>
      </div>
      <div>
        <dt>{r.won ? msg.rb_won() : msg.rb_lost()}</dt>
        <dd>{r.won ? msg.rb_no_trick() : msg.gr_trick_no({ n: r.tricksPlayed })}</dd>
      </div>
    {:else}
      <div>
        <dt>{msg.rb_bid_overbid({ bid: r.bid })}</dt>
        <dd>{yn(r.overbid)}</dd>
      </div>
      <div>
        <dt>Schneider · Schwarz</dt>
        <dd>{yn(r.schneider)} · {yn(r.schwarz)}</dd>
      </div>
    {/if}
    {#if r.kontra !== null}<div>
        <dt>{r.re ? msg.rb_kontra_re() : 'Kontra'}</dt>
        <dd>× {r.re ? 4 : 2}</dd>
      </div>{/if}
    {@render list()}
  </dl>
{:else if r.kind === 'ramsch'}
  {@const most = Math.max(...r.points)}
  <dl class="panel lines" class:flush={!measure}>
    {#if measure}
      {#each r.points as p, i (i)}
        <div class:lost={r.losers.includes(i as Seat)}>
          <dt>{r.losers.includes(i as Seat) ? msg.rb_loses({ name: seatName(i) }) : seatName(i)}</dt>
          <dd>{msg.rb_ramsch_line({ points: p, n: r.tricks[i] ?? 0 })}</dd>
        </div>
      {/each}
    {:else if r.durchmarsch === null}
      <div>
        <dt>{msg.rb_most_points({ name: r.losers.map(seatName).join(' & ') })}</dt>
        <dd>{most}</dd>
      </div>
    {/if}
    <div>
      <dt>{msg.rb_skat_last()}</dt>
      <dd>{seatName(r.skatTo)}{skatPoints === undefined ? '' : ` +${skatPoints}`}</dd>
    </div>
    <div>
      <dt>Jungfrau</dt>
      <dd>
        {jungfrauen.length ? jungfrauen.map(seatName).join(', ') : msg.rb_nobody()}{r.jungfrau && r.durchmarsch === null
          ? ` × ${2 ** r.jungfrau} = ${most * 2 ** r.jungfrau}`
          : ''}
      </dd>
    </div>
    <div>
      <dt>Durchmarsch</dt>
      <dd>{yn(r.durchmarsch !== null)}</dd>
    </div>
    {#if r.bock > 1}<div>
        <dt>{msg.table_bock_round()}</dt>
        <dd>× {r.bock}</dd>
      </div>{/if}
    {@render list()}
  </dl>
{/if}

<style>
  .score {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--sp-3);
  }
  .score > div {
    display: flex;
    flex-direction: column;
    min-width: 0;
    max-width: 50%;
  }
  .score > div > span {
    max-width: 100%;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .score .right {
    align-items: flex-end;
  }
  .score strong {
    font-size: 3.5rem;
    font-weight: 900;
    font-family: var(--font-display);
    line-height: 1;
  }
  .score span {
    font-size: var(--fs-sm);
    font-weight: 600;
    color: var(--muted);
  }
  .score .def {
    color: var(--mark);
  }
  .score .value {
    flex: none;
    align-items: center;
    justify-content: center;
    width: 92px;
    height: 92px;
    border: var(--bw) solid var(--line);
    box-shadow: var(--shadow);
    border-radius: 50%;
    background: var(--surface);
  }
  .score .value.mine {
    background: var(--you);
    color: var(--onAccent);
  }
  .score .value.mine span {
    color: var(--onAccent);
  }
  .score .value strong {
    font-size: 2rem;
    font-family: var(--font-display);
  }
  .score .value span {
    font-size: var(--fs-label);
    font-weight: 700;
    color: var(--ink);
  }
  .bar {
    position: relative;
    display: flex;
    height: 24px;
    margin-top: 14px;
    overflow: hidden;
    border: var(--bw) solid var(--line);
    box-shadow: var(--shadow);
    border-radius: calc(10px * var(--radius-scale));
    background: var(--table);
  }
  .decl {
    background: var(--fill);
  }
  .mark {
    position: absolute;
    left: 50.8%;
    top: -2px;
    bottom: -2px;
    width: 4px;
    background: var(--you);
  }
  .win {
    margin-top: 4px;
    text-align: center;
    font-size: var(--fs-xs);
    font-weight: 700;
  }
  .lines {
    margin-top: 16px;
    padding: 6px 18px;
  }
  .lines.flush {
    margin-top: 0;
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
    padding-top: 12px;
  }
  .listed dt {
    white-space: nowrap;
    font-size: var(--fs-lg);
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
    font-size: var(--fs-md);
    font-weight: 900;
    font-family: var(--font-display);
  }
  .none {
    color: var(--muted);
  }
  .lines .lost dt {
    font-weight: 800;
    color: var(--alert);
  }
</style>
