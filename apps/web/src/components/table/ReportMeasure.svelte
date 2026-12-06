<script lang="ts">
  import type { GameResult, RamschResult, Seat } from '@skat/engine';
  import { TONE_FILL, TONE_TEXT, TONE_VAR, initial } from '../../lib/seats';
  import { m as msg } from '../../paraglide/messages.js';

  import type { TableModel } from './model';

  let { m, r, players }: { m: TableModel; r: GameResult | RamschResult; players: number[] } = $props();

  const tone = (s: number) => m.toneOf(players[s]!);
  const nameAt = (s: number) => m.nameOf(players[s]);
  const defenders = $derived(
    r.kind === 'game'
      ? ([0, 1, 2] as Seat[])
          .filter((s) => s !== r.declarer)
          .map(nameAt)
          .join(' & ')
      : '',
  );
  // a lost Null ends at the declarer's first trick, which is always the last one played; the rest were never played
  const slots = $derived(
    r.kind === 'game'
      ? Array.from({ length: 10 }, (_, i) =>
          i >= r.tricksPlayed ? 'open' : !r.won && i === r.tricksPlayed - 1 ? 'decl' : 'def',
        )
      : [],
  );
  const jungfrau = (s: Seat) => r.kind === 'ramsch' && r.jungfrau > 0 && r.tricks[s] === 0;
  const rows = $derived(
    r.kind === 'ramsch'
      ? ([0, 1, 2] as Seat[])
          .map((s) => ({ s, points: r.points[s], tricks: r.tricks[s], loses: r.losers.includes(s) }))
          .sort((a, b) => b.points - a.points)
      : [],
  );
</script>

{#snippet names()}
  {#if r.kind === 'game'}
    <div class="names"><span>{nameAt(r.declarer)}</span><span>{defenders}</span></div>
  {/if}
{/snippet}

{#if r.kind === 'game' && r.game.kind === 'null'}
  {@const opp = r.tricksPlayed - r.declarerTricks}
  <div class="score">
    <strong>{r.declarerTricks}</strong><span>{msg.gr_null_measure()}</span><strong>{opp}</strong>
  </div>
  <div
    class="bar slots"
    role="img"
    aria-label={msg.gr_null_bar_label({ name: nameAt(r.declarer), a: r.declarerTricks, b: opp })}>
    {#each slots as slot, i (i)}<span
        class={slot}
        style:background={slot === 'decl' ? TONE_FILL[tone(r.declarer)] : undefined}></span
      >{/each}
  </div>
  {@render names()}
{:else if r.kind === 'game'}
  <div class="score">
    <strong>{r.declarerPoints}</strong><span>{msg.gr_points_measure()}</span><strong>{r.defenderPoints}</strong>
  </div>
  <div class="bar" role="img" aria-label={msg.rb_bar_label({ a: r.declarerPoints, b: r.defenderPoints })}>
    <span class="fill" style:width="{(r.declarerPoints / 120) * 100}%" style:background={TONE_FILL[tone(r.declarer)]}
    ></span
    ><span class="mark"></span>
  </div>
  {@render names()}
{:else}
  <ul class="ramsch">
    {#each rows as row (row.s)}
      {@const name = nameAt(row.s)}
      <li
        aria-label={msg.gr_ramsch_row_label({ name, points: row.points, n: row.tricks }) +
          (row.loses ? `, ${msg.gr_loses()}` : '')}>
        <span
          class="ini"
          aria-hidden="true"
          style:background={TONE_VAR[tone(row.s)]}
          style:color={TONE_TEXT[tone(row.s)]}>
          {initial(name)}
        </span>
        <div class="col" aria-hidden="true">
          <span class="label" class:loses={row.loses}>
            <span class="who">{name}</span>
            {#if jungfrau(row.s)}<span class="pill">Jungfrau</span>{/if}
          </span>
          <div class="rbar">
            <span style:width="{(row.points / 120) * 100}%" style:background={TONE_FILL[tone(row.s)]}></span>
          </div>
        </div>
        <strong class:loses={row.loses} aria-hidden="true">{row.points}</strong>
      </li>
    {/each}
  </ul>
{/if}

<style>
  .score {
    display: flex;
    justify-content: space-between;
    align-items: baseline;
    gap: 8px;
    margin-top: 4px;
  }
  .score strong {
    font-size: 2.125rem;
    font-weight: 900;
    font-family: var(--font-display);
    line-height: 1;
  }
  .score strong:last-child {
    color: var(--mark);
  }
  .score span,
  .names {
    font-size: var(--fs-xs);
    font-weight: 600;
    color: var(--muted);
  }
  .bar {
    position: relative;
    display: flex;
    height: 16px;
    overflow: hidden;
    border: 2px solid var(--line);
    border-radius: calc(8px * var(--radius-scale));
    background: var(--mark);
  }
  .mark {
    position: absolute;
    left: 50.8%;
    top: 0;
    bottom: 0;
    width: 3px;
    background: var(--surface);
  }
  .slots span {
    flex: 1;
  }
  .slots .open {
    background: repeating-linear-gradient(135deg, var(--tableMuted) 0 3px, var(--surface) 3px 6px);
  }
  .slots span + span {
    border-left: 2px solid var(--line);
  }
  .names {
    display: flex;
    justify-content: space-between;
    gap: 12px;
  }
  .names span {
    min-width: 0;
    max-width: 50%;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .names span + span {
    text-align: right;
  }
  .ramsch {
    display: flex;
    flex-direction: column;
    gap: 12px;
    margin: 4px 0 0;
    padding: 0;
    list-style: none;
  }
  .ramsch li {
    display: grid;
    grid-template-columns: 28px 1fr 40px;
    align-items: center;
    gap: 10px;
  }
  .ini {
    display: grid;
    place-items: center;
    width: 28px;
    height: 28px;
    border-radius: 50%;
    box-shadow: 0 0 0 1.5px var(--line);
    font-size: 0.8125rem;
    font-weight: 900;
    font-family: var(--font-display);
  }
  .col {
    display: flex;
    flex-direction: column;
    gap: 4px;
    min-width: 0;
  }
  .label {
    display: flex;
    align-items: center;
    min-width: 0;
    font-size: 0.8125rem;
    font-weight: 600;
    white-space: nowrap;
  }
  .label.loses {
    font-weight: 800;
  }
  .who {
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .pill {
    flex: none;
    margin-left: 8px;
    padding: 2px 8px;
    border-radius: calc(10px * var(--radius-scale));
    background: var(--selected);
    color: var(--ink);
    font-size: var(--fs-xs);
    font-weight: 800;
  }
  .rbar {
    height: 12px;
    overflow: hidden;
    border: 2px solid var(--line);
    border-radius: 6px;
    background: var(--surface);
  }
  .rbar span {
    display: block;
    height: 100%;
  }
  .ramsch strong {
    text-align: right;
    font-size: 1.25rem;
    font-weight: 900;
    font-family: var(--font-display);
    line-height: 1;
  }
  .ramsch strong.loses {
    font-size: 1.625rem;
  }
  @media (min-width: 1024px) {
    .names {
      display: none;
    }
  }
</style>
