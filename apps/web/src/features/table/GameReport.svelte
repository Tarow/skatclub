<script lang="ts">
  import { links } from '../../lib/routes';
  import type { HandRecord, ScoreRow } from '@skat/api';
  import { sumPoints } from '@skat/engine';
  import { api } from '../../lib/api';
  import { TONE_TEXT, TONE_TINT, TONE_VAR, initial } from '../../lib/seats';
  import { displayHand } from '../../lib/settings.svelte';
  import { toasts } from '../../lib/toast.svelte';
  import { m } from '../../paraglide/messages.js';

  import PlayingCard from '../../components/cards/PlayingCard.svelte';
  import CardZoom from '../../components/cards/CardZoom.svelte';
  import GameSummary from './GameSummary.svelte';
  import type { TableModel } from './model';

  let { model, row, prev, next }: { model: TableModel; row: ScoreRow; prev: number | null; next: number | null } =
    $props();

  let record = $state<HandRecord | null>(null);
  // primitives, so the fetch only reruns when the hand changes, not on every table update
  const tableId = $derived(model.t.id);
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
  const nameAt = (s: number) => model.nameOf(row.players[s]);
  const href = (n: number) => links.scoreSheet(model.t.id, n);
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

<article class="report">
  <div class="nav">
    <a class="pill back" href={links.scoreSheet(model.t.id)}>{m.gr_back()}</a>
    <strong>{m.table_game_no({ n: row.handNo })}</strong>
    <span class="arrows">
      <a class="round" href={prev ? href(prev) : undefined} aria-label={m.gr_prev()} aria-disabled={!prev}>‹</a>
      <a class="round" href={next ? href(next) : undefined} aria-label={m.res_next_game()} aria-disabled={!next}>›</a>
    </span>
  </div>

  <GameSummary {model} {row} />

  {#if record}
    {#if r.kind === 'ramsch'}
      <div class="panel skat ramsch">
        <div>
          <span>{m.gr_skat_points({ points: sumPoints(record.skat) })}</span>
          <CardZoom scale={2.25}>
            <div class="cards">
              {#each record.skat as c (c)}<PlayingCard card={c} size="xs" />{/each}
            </div>
          </CardZoom>
        </div>
      </div>
    {:else}
      <div class="panel skat">
        <div>
          <span>{m.res_in_skat()}</span>
          <CardZoom scale={2.25}>
            <div class="cards">
              {#each record.initial.skat as c (c)}<PlayingCard card={c} size="xs" />{/each}
            </div>
          </CardZoom>
        </div>
        {#if record.discarded}
          <div>
            <span>
              {isNull ? m.res_discarded() : m.center_discarded({ points: sumPoints(record.discarded) })}
            </span>
            <CardZoom scale={2.25}>
              <div class="cards">
                {#each record.discarded as c (c)}<PlayingCard card={c} size="xs" />{/each}
              </div>
            </CardZoom>
          </div>
        {/if}
      </div>
    {/if}

    {#if openCards.length}
      <div class="panel open">
        <span>{m.gr_open_played()}</span>
        <CardZoom>
          <div class="cards">
            {#each openCards as c (c)}<PlayingCard card={c} size="xs" />{/each}
          </div>
        </CardZoom>
      </div>
    {/if}

    {#if record.tricks.length}
      <div class="tricks-head">
        <h3>{m.gr_all_tricks()}</h3>
        {#if r.kind === 'game'}<span>
            {m.gr_trick_split({ name: nameAt(r.declarer), a: declTricks, b: record.tricks.length - declTricks })}
          </span>
        {:else if r.kind === 'ramsch'}<span>
            {ramschOrder.map((s) => `${nameAt(s)} ${r.tricks[s]}`).join(' · ')}
          </span>{/if}
      </div>
      <div class="tricks-scroll">
        <ol class="tricks">
          {#each record.tricks as t, i (i)}
            {@const taker = nameAt(t.winner)}
            <li
              style:background={marked.includes(t.winner)
                ? TONE_TINT[model.toneOf(row.players[t.winner]!)]
                : undefined}>
              <span class="sr-only">
                {isNull
                  ? m.gr_trick_aria({ n: i + 1, name: taker })
                  : m.gr_trick_aria_points({ n: i + 1, name: taker, points: t.points })}
              </span>
              <div class="th" aria-hidden="true">
                <span>{m.gr_trick_no({ n: i + 1 })}</span><span class="taker">
                  {isNull ? taker : `${taker} +${t.points}`}
                </span>
              </div>
              <CardZoom scale={2.25}>
                <div class="tc">
                  {#each t.cards as c (c.card)}
                    {@const id = record.players[c.seat]!}
                    <span class="played">
                      <PlayingCard card={c.card} size="xs" />
                      <span
                        class="ini"
                        style="background:{TONE_VAR[model.toneOf(id)]}; color:{TONE_TEXT[model.toneOf(id)]}">
                        {initial(model.nameOf(id))}
                      </span>
                    </span>
                  {/each}
                </div>
              </CardZoom>
            </li>
          {/each}
        </ol>
      </div>
    {/if}
  {/if}
</article>

<style>
  @import '../../styles/breakpoints.css';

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
    padding: 0 16px 0 12px;
    border-radius: calc(22px * var(--radius-scale));
    font-size: 0.875rem;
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

  /* desktop: compact report in the score sheet side panel, the tricks scroll inside it */
  @media (--desktop) {
    .report {
      flex: 1 1 auto;
      min-height: 0;
    }
    /* the list is already beside the report */
    .back {
      display: none;
    }
    /* one flat card: the game number is an eyebrow beside the arrows, the summary sits under it */
    .nav {
      align-items: flex-start;
      margin-bottom: calc(21px - var(--tap) - 12px);
    }
    .nav strong {
      font-size: var(--fs-xs);
      font-weight: 700;
      font-family: inherit;
      letter-spacing: 0.04em;
      text-transform: uppercase;
      color: var(--muted);
    }
    .report :global(.summary-card) {
      gap: 14px;
      overflow: visible;
      border: 0;
      box-shadow: none;
      border-radius: 0;
      background: none;
    }
    .report :global(.summary) {
      padding: 0 calc(var(--tap) * 2 + 6px) 0 0;
    }
    .report :global(.summary .measure) {
      margin-right: calc(var(--tap) * -2 - 6px);
    }
    .report :global(.summary .names) {
      display: none;
    }
    .report :global(.lines) {
      margin: 0;
      padding: 0;
      border-top: 0;
    }
    .report :global(.lines div) {
      padding: 8px 0;
      font-size: 0.875rem;
    }
    .report :global(.lines .listed) {
      padding: 10px 0 0;
    }
    .tricks-head {
      padding: 14px 0 0;
      border-top: 2px solid var(--line);
    }
    .tricks-head h3 {
      font-size: 1.0625rem;
    }
    .tricks-head span {
      display: none;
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
      --fade: 32px;
      flex: 0 1 auto;
      min-height: 12rem;
      overflow: auto;
      mask-image: linear-gradient(#000 calc(100% - var(--fade)), transparent);
    }
    /* as tall as the fade, so the last trick scrolls clear of it */
    .tricks {
      padding-bottom: var(--fade);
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
