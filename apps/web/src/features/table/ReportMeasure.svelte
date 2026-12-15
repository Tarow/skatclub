<script lang="ts">
  import { type GameResult, HAND_SIZE, type RamschResult, type Seat, SEATS } from '@skat/engine';
  import { TONE_FILL, TONE_TEXT, TONE_VAR, initial } from '../../lib/seats';
  import { m } from '../../paraglide/messages.js';

  import type { TableModel } from './model';

  let { model, r, players }: { model: TableModel; r: GameResult | RamschResult; players: number[] } = $props();

  const tone = (s: number) => model.toneOf(players[s]!);
  const nameAt = (s: number) => model.nameOf(players[s]);
  const defenders = $derived(
    r.kind === 'game'
      ? SEATS.filter((s) => s !== r.declarer)
          .map(nameAt)
          .join(' & ')
      : '',
  );
  // a lost Null ends at the declarer's first trick, which is always the last one played; the rest were never played
  const slots = $derived(
    r.kind === 'game'
      ? Array.from({ length: HAND_SIZE }, (_, i) =>
          i >= r.tricksPlayed ? 'open' : !r.won && i === r.tricksPlayed - 1 ? 'decl' : 'def',
        )
      : [],
  );
  const jungfrau = (s: Seat) => r.kind === 'ramsch' && r.jungfrau > 0 && r.tricks[s] === 0;
  const rows = $derived(
    r.kind === 'ramsch'
      ? SEATS.map((s) => ({ s, points: r.points[s], tricks: r.tricks[s], loses: r.losers.includes(s) })).sort(
          (a, b) => b.points - a.points,
        )
      : [],
  );
</script>

<!-- desktop has the unit in this row, the phone above the bar -->
{#snippet names(unit: string)}
  {#if r.kind === 'game'}
    <div class="names" aria-hidden="true">
      <span>{nameAt(r.declarer)}</span><span class="unit">{unit}</span><span>{defenders}</span>
    </div>
  {/if}
{/snippet}

{#if r.kind === 'game' && r.game.kind === 'null'}
  {@const opp = r.tricksPlayed - r.declarerTricks}
  <div class="measure">
    <strong aria-hidden="true">{r.declarerTricks}</strong><span aria-hidden="true">{m.gr_null_measure()}</span><strong
      class="def"
      aria-hidden="true">
      {opp}
    </strong>
    <div
      class="bar slots"
      role="img"
      aria-label={m.gr_null_bar_label({ name: nameAt(r.declarer), a: r.declarerTricks, b: opp })}>
      {#each slots as slot, i (i)}<span
          class={slot}
          style:background={slot === 'decl' ? TONE_FILL[tone(r.declarer)] : undefined}></span
        >{/each}
    </div>
  </div>
  {@render names(m.gr_null_measure())}
{:else if r.kind === 'game'}
  <div class="measure">
    <strong aria-hidden="true">{r.declarerPoints}</strong><span aria-hidden="true">
      {m.gr_points_measure()}
    </span><strong class="def" aria-hidden="true">{r.defenderPoints}</strong>
    <div
      class="bar"
      role="img"
      aria-label={m.rb_bar_label({ name: nameAt(r.declarer), a: r.declarerPoints, b: r.defenderPoints })}>
      <span class="fill" style:width="{(r.declarerPoints / 120) * 100}%" style:background={TONE_FILL[tone(r.declarer)]}
      ></span
      ><span class="mark"></span>
    </div>
  </div>
  {@render names(m.gr_points_measure())}
{:else}
  <ul class="ramsch">
    {#each rows as row (row.s)}
      {@const name = nameAt(row.s)}
      <li
        aria-label={m.gr_ramsch_row_label({ name, points: row.points, n: row.tricks }) +
          (row.loses ? `, ${m.gr_loses()}` : '')}>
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
            <span
              class:end={row.points > 0 && row.points < 120}
              style:width="{(row.points / 120) * 100}%"
              style:background={TONE_VAR[tone(row.s)]}></span>
          </div>
        </div>
        <strong class:loses={row.loses} aria-hidden="true">{row.points}</strong>
      </li>
    {/each}
  </ul>
{/if}

<style>
  @import '../../styles/breakpoints.css';

  .measure {
    display: grid;
    grid-template-columns: auto minmax(0, 1fr) auto;
    grid-template-areas: 'a unit b' 'bar bar bar';
    align-items: baseline;
    gap: 6px 8px;
    margin-top: 4px;
  }
  .measure strong {
    font-size: 2.125rem;
    font-weight: 900;
    font-family: var(--font-display);
    line-height: 1;
  }
  .measure strong:first-child {
    grid-area: a;
  }
  .measure .def {
    grid-area: b;
    color: var(--mark);
  }
  .measure > span {
    grid-area: unit;
    text-align: center;
  }
  .measure > span,
  .names {
    font-size: var(--fs-xs);
    font-weight: 600;
    color: var(--muted);
  }
  .bar {
    grid-area: bar;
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
    flex: 1;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .names span:last-child {
    text-align: right;
  }
  .names .unit {
    display: none;
    flex: none;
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
    padding: 1px 8px;
    border: var(--bw-hair) solid var(--line);
    border-radius: calc(10px * var(--radius-scale));
    background: var(--surface);
    color: var(--ink);
    font-size: var(--fs-xs);
    font-weight: 800;
  }
  .rbar {
    height: 12px;
    overflow: hidden;
    border: 2px solid var(--line);
    border-radius: 6px;
    background: var(--selected);
  }
  .rbar span {
    display: block;
    height: 100%;
  }
  /* the end line keeps a white fill readable against the light track */
  .rbar .end {
    box-shadow: inset -2px 0 0 var(--line);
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
  /* desktop: the numbers sit either side of the bar */
  @media (--desktop) {
    .measure {
      grid-template-areas: 'a bar b';
      align-items: center;
      gap: 12px;
    }
    .measure strong {
      font-size: 1.625rem;
    }
    .measure > span {
      display: none;
    }
    .names .unit {
      display: block;
    }
    .bar {
      height: 14px;
    }
  }
</style>
