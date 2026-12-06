<script lang="ts">
  import type { HandResult, Seat } from '@skat/engine';
  import { lossEntry } from '../../lib/scoring';
  import { TONE_TEXT, TONE_VAR } from '../../lib/seats';
  import { m as msg } from '../../paraglide/messages.js';

  import { calcRows, type TableModel } from './model';

  let {
    m,
    r,
    players,
    deltas,
    measure = true,
  }: {
    m: TableModel;
    r: HandResult;
    players: number[];
    // what went onto the score sheet for this hand
    deltas: Record<number, number>;
    /** Abrechnung: the points block above the rows, and no Punkte row since the standings below show it.
     * The Spielbericht shows the points in its summary card instead. */
    measure?: boolean;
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
  const calc = $derived(r.kind === 'passed' ? [] : calcRows(r, seatName));
</script>

{#snippet lines()}
  {#if calc.length || !measure}
    <dl class="panel lines" class:flush={!measure}>
      {#each calc as c, i (i)}
        <div>
          <dt>{c.label}</dt>
          <dd>{c.op}</dd>
        </div>
      {/each}
      {#if !measure}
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
      {/if}
    </dl>
  {/if}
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

  {@render lines()}
{:else if r.kind === 'ramsch'}
  {#if measure}
    <dl class="panel lines">
      {#each r.points as p, i (i)}
        <div class:lost={r.losers.includes(i as Seat)}>
          <dt>{r.losers.includes(i as Seat) ? msg.rb_loses({ name: seatName(i) }) : seatName(i)}</dt>
          <dd>{msg.rb_ramsch_line({ points: p, n: r.tricks[i] ?? 0 })}</dd>
        </div>
      {/each}
    </dl>
  {/if}
  {@render lines()}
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
    padding: 12px 0 10px;
    border-top: var(--bw) solid var(--line);
  }
  .lines .listed:first-child {
    border-top: 0;
  }
  .listed dt {
    white-space: nowrap;
    font-size: 1.0625rem;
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
    font-size: 1rem;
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
