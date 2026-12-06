<script lang="ts">
  import type { HandRecord } from '@skat/api';
  import { sumPoints, type ScoreRow } from '@skat/engine';
  import { api } from '../../lib/api';
  import { TONE_TEXT, TONE_TINT, TONE_VAR, initial } from '../../lib/seats';
  import { displayHand } from '../../lib/settings.svelte';
  import { toasts } from '../../lib/toast.svelte';
  import { m as msg } from '../../paraglide/messages.js';

  import Disc from '../Disc.svelte';
  import PlayingCard from '../PlayingCard.svelte';
  import { contractWithMatadors, type TableModel } from './model';
  import ReportMeasure from './ReportMeasure.svelte';
  import ResultBreakdown from './ResultBreakdown.svelte';

  let { m, row, prev, next }: { m: TableModel; row: ScoreRow; prev: number | null; next: number | null } = $props();

  let record = $state<HandRecord | null>(null);
  // primitives, so the fetch only reruns when the hand changes, not on every table update
  const tableId = $derived(m.t.id);
  const handNo = $derived(row.handNo);
  $effect(() => {
    const no = handNo;
    record = null;
    api('GET /api/tables/:id/hands/:no', { id: tableId, no })
      .then((d) => {
        if (handNo === no) record = d.record;
      })
      .catch((e: Error) => toasts.push('error', e.message));
  });

  const r = $derived(row.result);
  const nameAt = (s: number) => m.nameOf(row.players[s]);
  const declId = $derived(r.kind === 'game' ? row.players[r.declarer]! : null);
  const headline = $derived.by(() => {
    if (r.kind === 'passed') return msg.res_passed();
    if (r.kind === 'ramsch')
      return r.durchmarsch !== null
        ? msg.gr_durchmarsch({ name: nameAt(r.durchmarsch) })
        : msg.gr_ramsch_loses({ names: r.losers.map(nameAt).join(' & '), count: r.losers.length });
    const name = nameAt(r.declarer);
    return r.won ? msg.res_player_wins({ name }) : msg.res_player_loses({ name });
  });
  const href = (n: number) => `#/table/${m.t.id}/liste/${n}`;
  const declTricks = $derived(
    r.kind === 'game' && record ? record.tricks.filter((t) => t.winner === r.declarer).length : 0,
  );
  const isNull = $derived(r.kind === 'game' && r.game.kind === 'null');
  // tinted tricks: the declarer's, or the Ramsch losers'
  const marked = $derived<number[]>(r.kind === 'game' ? [r.declarer] : r.kind === 'ramsch' ? r.losers : []);
  const ramschOrder = $derived(r.kind === 'ramsch' ? [0, 1, 2].sort((a, b) => r.points[b]! - r.points[a]!) : []);
  // Ouvert: the ten cards played face up, i.e. the hand after taking the skat and discarding
  const openCards = $derived.by(() => {
    if (!record || r.kind !== 'game' || !r.announcements.ouvert) return [];
    const { initial: deal, discarded } = record;
    const cards = [...deal.hands[r.declarer]!, ...(discarded ? deal.skat : [])];
    return displayHand(
      cards.filter((c) => !discarded?.includes(c)),
      r.game,
    );
  });
</script>

{#snippet player(id: number, role: string)}
  <div class="pl">
    <Disc name={m.nameOf(id)} tone={m.toneOf(id)} size={40} />
    <strong>{m.nameOf(id)}</strong>
    <small>{role}</small>
  </div>
{/snippet}

<article class="report">
  <div class="nav">
    <a class="pill back" href="#/table/{m.t.id}/liste">{msg.gr_back()}</a>
    <strong>{msg.table_game_no({ n: row.handNo })}</strong>
    <span class="arrows">
      <a class="round" href={prev ? href(prev) : undefined} aria-label={msg.gr_prev()} aria-disabled={!prev}>‹</a>
      <a class="round" href={next ? href(next) : undefined} aria-label={msg.res_next_game()} aria-disabled={!next}>›</a>
    </span>
  </div>

  <header class="on-table">
    <div class="chips">
      {#if row.bock}<span class="chip outline">{msg.table_bock_round()}</span>{/if}
      {#if r.kind === 'game'}<span class="chip outline">{msg.table_bid_at({ bid: r.bid })}</span>{/if}
      {#if r.kind === 'ramsch'}<span class="chip outline">{msg.gr_all_passed()}</span>{/if}
      <span class="chip outline">{msg.sitout_deals({ name: m.nameOf(row.dealer) })}</span>
    </div>
    <h2 class="display">{headline}</h2>
    {#if r.kind === 'game'}<p>{contractWithMatadors(r)}</p>{/if}
    {#if r.kind === 'ramsch'}<p>{msg.gr_ramsch_sub()}</p>{/if}
    {#if r.kind !== 'passed'}<ReportMeasure {m} {r} players={row.players} />{/if}
  </header>

  {#if r.kind === 'game' && declId !== null}
    <div class="panel vs">
      {@render player(declId, msg.role_declarer())}
      <div class="defenders">
        {#each row.players.filter((p) => p !== declId) as p (p)}{@render player(p, msg.role_defender())}{/each}
      </div>
    </div>
  {/if}

  {#if r.kind !== 'passed'}
    <ResultBreakdown
      {m}
      {r}
      players={row.players}
      deltas={row.deltas}
      measure={false}
      skatPoints={record ? sumPoints(record.skat) : undefined} />
  {/if}

  {#if record}
    {#if r.kind === 'ramsch'}
      <div class="panel skat ramsch">
        <div>
          <span>{msg.gr_skat_points({ points: sumPoints(record.skat) })}</span>
          <div class="cards">
            {#each record.skat as c (c)}<PlayingCard card={c} size="xs" />{/each}
          </div>
        </div>
        <p>{msg.gr_skat_to({ name: nameAt(r.skatTo) })}<br />{msg.gr_last_trick()}</p>
      </div>
    {:else}
      <div class="panel skat">
        <div>
          <span>{msg.res_in_skat()}</span>
          <div class="cards">
            {#each record.initial.skat as c (c)}<PlayingCard card={c} size="xs" />{/each}
          </div>
        </div>
        {#if record.discarded}
          <div>
            <span>
              {isNull ? msg.res_discarded() : msg.center_discarded({ points: sumPoints(record.discarded) })}
            </span>
            <div class="cards">
              {#each record.discarded as c (c)}<PlayingCard card={c} size="xs" />{/each}
            </div>
          </div>
        {/if}
      </div>
    {/if}

    {#if openCards.length}
      <div class="panel open">
        <span>{msg.gr_open_played()}</span>
        <div class="cards">
          {#each openCards as c (c)}<PlayingCard card={c} size="xs" />{/each}
        </div>
      </div>
    {/if}

    {#if record.tricks.length}
      <div class="tricks-head">
        <h3>{msg.gr_all_tricks()}</h3>
        {#if r.kind === 'game'}<span>
            {msg.gr_trick_split({ name: nameAt(r.declarer), a: declTricks, b: record.tricks.length - declTricks })}
          </span>
        {:else if r.kind === 'ramsch'}<span>
            {ramschOrder.map((s) => `${nameAt(s)} ${r.tricks[s]}`).join(' · ')}
          </span>{/if}
      </div>
      <div class="tricks-scroll">
        <ol class="tricks">
          {#each record.tricks as t, i (i)}
            {@const taker = nameAt(t.winner)}
            <li style:background={marked.includes(t.winner) ? TONE_TINT[m.toneOf(row.players[t.winner]!)] : undefined}>
              <span class="sr-only">
                {isNull
                  ? msg.gr_trick_aria({ n: i + 1, name: taker })
                  : msg.gr_trick_aria_points({ n: i + 1, name: taker, points: t.points })}
              </span>
              <div class="th" aria-hidden="true">
                <span>{msg.gr_trick_no({ n: i + 1 })}</span><span class="taker">
                  {isNull ? taker : `${taker} +${t.points}`}
                </span>
              </div>
              <div class="tc">
                {#each t.cards as c (c.card)}
                  {@const id = record.players[c.seat]!}
                  <span class="played">
                    <PlayingCard card={c.card} size="xs" />
                    <span class="ini" style="background:{TONE_VAR[m.toneOf(id)]}; color:{TONE_TEXT[m.toneOf(id)]}">
                      {initial(m.nameOf(id))}
                    </span>
                  </span>
                {/each}
              </div>
            </li>
          {/each}
        </ol>
      </div>
    {/if}
  {/if}
</article>

<style>
  .report {
    display: flex;
    flex-direction: column;
    gap: 12px;
  }
  .nav {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--sp-3);
  }
  .nav strong {
    font-size: var(--fs-lg);
    font-weight: 900;
    font-family: var(--font-display);
  }
  .pill,
  .round {
    display: grid;
    place-items: center;
    height: var(--tap);
    border: var(--bw) solid var(--line);
    box-shadow: var(--shadow);
    background: var(--surface);
    font-weight: 800;
    text-decoration: none;
  }
  .pill {
    padding: 0 22px;
    border-radius: calc(22px * var(--radius-scale));
    font-size: var(--fs-md);
  }
  .arrows {
    display: flex;
    gap: 6px;
  }
  .round {
    width: var(--tap);
    border-radius: 50%;
    font-size: 1rem;
  }
  .round[aria-disabled='true'] {
    border-style: dashed;
    border-color: var(--disabled);
    color: var(--disabled);
    background: transparent;
  }
  header {
    display: flex;
    flex-direction: column;
    gap: 12px;
    padding: 18px;
    border-radius: calc(28px * var(--radius-scale));
    background: var(--table);
    color: var(--onTable);
  }
  .chips {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
  }
  .chips .chip {
    font-size: var(--fs-xs);
  }
  h2 {
    font-size: 2.375rem;
    font-family: var(--font-display);
    font-stretch: 115%;
    line-height: 0.95;
  }
  header p {
    font-size: 1rem;
    font-weight: 700;
  }
  .vs {
    display: flex;
    flex-direction: column;
    padding: 6px 16px;
  }
  .defenders {
    padding-top: 2px;
    border-top: var(--bw-hair) solid var(--divider);
  }
  .pl {
    display: flex;
    align-items: center;
    gap: 12px;
    min-height: 52px;
  }
  .pl strong {
    flex: 1;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    font-size: var(--fs-md);
    font-weight: 800;
  }
  .pl small {
    flex: none;
    font-size: var(--fs-xs);
    color: var(--muted);
  }
  .skat {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 12px;
    padding: 14px 16px;
  }
  .skat span {
    display: block;
    margin-bottom: 8px;
    font-size: var(--fs-sm);
    font-weight: 800;
  }
  .cards {
    display: flex;
    gap: 6px;
  }
  .skat.ramsch {
    display: flex;
    align-items: center;
    justify-content: space-between;
  }
  .skat.ramsch p {
    font-size: var(--fs-sm);
    font-weight: 600;
    color: var(--muted);
    text-align: right;
  }
  .open {
    padding: 14px 16px;
  }
  .open span {
    display: block;
    margin-bottom: 8px;
    font-size: var(--fs-sm);
    font-weight: 800;
  }
  .open .cards {
    flex-wrap: wrap;
  }
  .open :global(.card) {
    --w: 46px;
  }
  .tricks-head {
    display: flex;
    justify-content: space-between;
    align-items: baseline;
    padding: 4px 2px 0;
  }
  h3 {
    font-size: 1.375rem;
  }
  .tricks-head span {
    font-size: var(--fs-sm);
    font-weight: 600;
    color: var(--muted);
  }
  .tricks {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 8px;
    margin: 0;
    padding: 0;
    list-style: none;
  }
  .tricks li {
    display: flex;
    flex-direction: column;
    gap: 6px;
    padding: 8px 10px 10px;
    border: var(--bw-thin) solid var(--line);
    border-radius: var(--r-field);
    background: var(--surface);
  }
  .taker {
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .th {
    display: flex;
    justify-content: space-between;
    gap: 6px;
    font-size: var(--fs-xs);
    font-weight: 800;
  }
  .tc {
    display: flex;
    justify-content: center;
    gap: 5px;
  }
  .played {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 4px;
  }
  .ini {
    display: grid;
    line-height: 1;
    place-items: center;
    width: 18px;
    height: 18px;
    border-radius: 50%;
    box-shadow: 0 0 0 var(--bw-hair) var(--line);
    font-size: 9px;
    font-weight: 900;
    font-family: var(--font-display);
    color: var(--ink);
  }

  /* desktop: compact report in the Liste side panel, the tricks scroll inside it */
  @media (min-width: 1024px) {
    .report {
      flex: 1 1 auto;
      min-height: 0;
    }
    .skat {
      display: flex;
      align-items: flex-start;
      gap: 24px;
      padding: 0;
      border: 0;
      box-shadow: none;
      background: none;
    }
    .skat span {
      margin-bottom: 6px;
      font-size: 0.8125rem;
      white-space: nowrap;
    }
    .cards,
    .tc {
      gap: 5px;
    }
    .skat :global(.card),
    .tricks :global(.card) {
      --w: 36px;
    }
    .tricks-scroll {
      flex: 0 1 auto;
      min-height: 12rem;
      overflow: auto;
      mask-image: linear-gradient(#000 85%, transparent);
    }
    .tricks {
      padding-bottom: 12px;
    }
    .tricks li {
      gap: 5px;
      padding: 6px 8px 8px;
      border-radius: calc(16px * var(--radius-scale));
    }
    .played {
      gap: 3px;
    }
    .ini {
      width: 16px;
      height: 16px;
      font-size: 8px;
    }
  }
</style>
