<script lang="ts">
  import type { HandResult, Seat } from '@skat/engine';
  import { gameName } from '../../lib/deck';
  import { settings } from '../../lib/settings.svelte';
  import { lossEntry } from '../../lib/scoring';
  import { m as msg } from '../../paraglide/messages.js';

  import { matadorText, type TableModel } from './model';

  let {
    m,
    r,
    players,
    deltas,
  }: {
    m: TableModel;
    r: HandResult;
    players: number[];
    // what went onto the score sheet for this hand
    deltas: Record<number, number>;
  } = $props();

  const seatName = (s: number) => m.nameOf(players[s]);
  // the viewer was the declarer: the value disc is theirs, so it is yellow
  const mine = $derived(r.kind === 'game' && players[r.declarer] === m.me.id);
  const listed = $derived(Object.entries(deltas).map(([id, delta]) => ({ name: m.nameOf(+id), delta })));
  const yn = (b: boolean) => (b ? msg.rb_yes() : msg.rb_no());
</script>

{#snippet list()}
  <div class="listed">
    <dt>{msg.rb_listed()}</dt>
    <dd>
      {#each listed as l (l.name)}<span class="chip seat2">{l.name} {lossEntry(l.delta)}</span>{:else}<span
          class="none">
          {msg.rb_nothing()}
        </span>{/each}
    </dd>
  </div>
{/snippet}

{#if r.kind === 'game'}
  {@const isNull = r.game.kind === 'null'}
  {@const declShare = (r.declarerPoints / 120) * 100}
  <div class="points">
    {#if !isNull}
      <div class="score">
        <div><strong>{r.declarerPoints}</strong><span>{msg.rb_points_of({ name: seatName(r.declarer) })}</span></div>
        <div class="value" class:mine><strong>{r.finalValue}</strong><span>{msg.rb_game_value()}</span></div>
        <div class="right"><strong class="def">{r.defenderPoints}</strong><span>{msg.rb_points_defenders()}</span></div>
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
  </div>

  <dl class="panel lines">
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
    <div>
      <dt>{msg.rb_bid_overbid({ bid: r.bid })}</dt>
      <dd>{yn(r.overbid)}</dd>
    </div>
    {#if !isNull}<div>
        <dt>Schneider · Schwarz</dt>
        <dd>{yn(r.schneider)} · {yn(r.schwarz)}</dd>
      </div>{/if}
    {#if r.kontra !== null}<div>
        <dt>{r.re ? msg.rb_kontra_re() : 'Kontra'}</dt>
        <dd>× {r.re ? 4 : 2}</dd>
      </div>{/if}
    {@render list()}
  </dl>
{:else if r.kind === 'ramsch'}
  <dl class="panel lines">
    {#each r.points as p, i (i)}
      <div class:lost={r.losers.includes(i as Seat)}>
        <dt>{r.losers.includes(i as Seat) ? msg.rb_loses({ name: seatName(i) }) : seatName(i)}</dt>
        <dd>{msg.rb_ramsch_line({ points: p, n: r.tricks[i] ?? 0 })}</dd>
      </div>
    {/each}
    {#if r.durchmarsch !== null}<div>
        <dt>Durchmarsch</dt>
        <dd>{seatName(r.durchmarsch)}</dd>
      </div>{/if}
    {#if r.jungfrau}<div>
        <dt>Jungfrau</dt>
        <dd>× {r.jungfrau + 1}</dd>
      </div>{/if}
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
