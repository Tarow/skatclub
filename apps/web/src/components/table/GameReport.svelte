<script lang="ts">
  import type { Card, ScoreRow, Seat, TrickRecord } from '@skat/engine';
  import { api } from '../../lib/api';
  import { TONE_VAR, initial } from '../../lib/seats';
  import { toasts } from '../../lib/toast.svelte';
  import { m as msg } from '../../paraglide/messages.js';

  import Disc from '../Disc.svelte';
  import PlayingCard from '../PlayingCard.svelte';
  import { contractName, type TableModel } from './model';
  import ResultBreakdown from './ResultBreakdown.svelte';

  let { m, row, prev, next }: { m: TableModel; row: ScoreRow; prev: number | null; next: number | null } = $props();

  interface HandRecord {
    initial: { skat: Card[] };
    discarded: Card[] | null;
    tricks: TrickRecord[];
    players: number[];
  }

  let record = $state<HandRecord | null>(null);
  // primitives, so the fetch only reruns when the hand changes, not on every table update
  const tableId = $derived(m.t.id);
  const handNo = $derived(row.handNo);
  $effect(() => {
    const no = handNo;
    record = null;
    api<{ record: HandRecord }>(`/api/tables/${tableId}/hands/${no}`)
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
      return r.durchmarsch !== null ? msg.gr_durchmarsch({ name: nameAt(r.durchmarsch) }) : 'Ramsch';
    const name = nameAt(r.declarer);
    return r.won ? msg.res_player_wins({ name }) : msg.res_player_loses({ name });
  });
  const listed = $derived(Object.entries(row.deltas).map(([id, delta]) => ({ name: m.nameOf(+id), delta })));
  const href = (n: number) => `#/table/${m.t.id}/liste/${n}`;
  const declTricks = $derived(
    r.kind === 'game' && record ? record.tricks.filter((t) => t.winner === r.declarer).length : 0,
  );
</script>

<article class="report">
  <div class="nav">
    <a class="pill back" href="#/table/{m.t.id}/liste">{msg.gr_back()}</a>
    <strong>{msg.table_game_no({ n: row.handNo })}</strong>
    <span class="arrows">
      <a class="round" href={prev ? href(prev) : undefined} aria-label={msg.gr_prev()} aria-disabled={!prev}>‹</a>
      <a class="round" href={next ? href(next) : undefined} aria-label={msg.res_next_game()} aria-disabled={!next}>›</a>
    </span>
  </div>

  <header class="on-cobalt">
    <div class="chips">
      {#if row.bock}<span class="chip outline">{msg.table_bock_round()}</span>{/if}
      {#if r.kind === 'game'}<span class="chip outline">{msg.table_bid_at({ bid: r.bid })}</span>{/if}
      <span class="chip outline">{msg.sitout_deals({ name: m.nameOf(row.dealer) })}</span>
    </div>
    <h2 class="display">{headline}</h2>
    {#if r.kind === 'game'}<p>{contractName(r.game, r.announcements)}</p>{/if}
  </header>

  {#if r.kind === 'game' && declId !== null}
    <div class="panel vs">
      <span class="side">
        <Disc name={m.nameOf(declId)} tone={m.toneOf(declId)} size={40} />
        <span><strong>{m.nameOf(declId)}</strong><small>{msg.role_declarer()}</small></span>
      </span>
      <span class="gegen">{msg.gr_versus()}</span>
      <span class="side">
        <span class="stack">
          {#each row.players.filter((p) => p !== declId) as p (p)}<Disc
              name={m.nameOf(p)}
              tone={m.toneOf(p)}
              size={40} />{/each}
        </span>
        <span>
          <strong>
            {row.players
              .filter((p) => p !== declId)
              .map((p) => m.nameOf(p))
              .join(' & ')}
          </strong><small>{msg.role_defender()}</small>
        </span>
      </span>
    </div>
  {/if}

  {#if r.kind !== 'passed'}
    <ResultBreakdown {r} seatName={nameAt} mine={declId === m.me.id} {listed} />
  {/if}

  {#if record}
    <div class="panel skat">
      <div>
        <span>{msg.res_in_skat()}</span>
        <div class="cards">
          {#each record.initial.skat as c (c)}<PlayingCard card={c} size="xs" />{/each}
        </div>
      </div>
      {#if record.discarded}
        <div>
          <span>{msg.res_discarded()}</span>
          <div class="cards">
            {#each record.discarded as c (c)}<PlayingCard card={c} size="xs" />{/each}
          </div>
        </div>
      {/if}
    </div>

    {#if record.tricks.length}
      <div class="tricks-head">
        <h3>{msg.gr_all_tricks()}</h3>
        {#if r.kind === 'game'}<span>
            {msg.gr_trick_split({ name: nameAt(r.declarer), a: declTricks, b: record.tricks.length - declTricks })}
          </span>{/if}
      </div>
      <ol class="tricks">
        {#each record.tricks as t, i (i)}
          <li class:decl={r.kind === 'game' && t.winner === r.declarer}>
            <div class="th">
              <span>{msg.gr_trick_no({ n: i + 1 })}</span><span>{nameAt(t.winner)} +{t.points}</span>
            </div>
            <div class="tc">
              {#each t.cards as c (c.card)}
                {@const id = record.players[c.seat as Seat]!}
                <span class="played">
                  <PlayingCard card={c.card} size="xs" />
                  <span class="ini" style="background:{TONE_VAR[m.toneOf(id)]}" class:ink={m.toneOf(id) === 'ink'}>
                    {initial(m.nameOf(id))}
                  </span>
                </span>
              {/each}
            </div>
          </li>
        {/each}
      </ol>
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
  }
  .pill,
  .round {
    display: grid;
    place-items: center;
    height: var(--tap);
    border: var(--bw) solid var(--c-ink);
    background: var(--c-white);
    font-weight: 800;
    text-decoration: none;
  }
  .pill {
    padding: 0 22px;
    border-radius: 22px;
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
    border-color: var(--c-disabled);
    color: var(--c-disabled);
    background: transparent;
  }
  header {
    display: flex;
    flex-direction: column;
    gap: 12px;
    padding: 18px;
    border-radius: 28px;
    background: var(--c-cobalt);
    color: var(--c-white);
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
    font-stretch: 115%;
    line-height: 0.95;
  }
  header p {
    font-size: 1rem;
    font-weight: 700;
  }
  .vs {
    display: flex;
    align-items: center;
    gap: 12px;
    padding: 14px 16px;
  }
  .side {
    display: flex;
    align-items: center;
    gap: 8px;
  }
  .side > span:last-child {
    display: flex;
    flex-direction: column;
  }
  .side strong {
    font-size: var(--fs-md);
    font-weight: 800;
  }
  .side small {
    font-size: var(--fs-xs);
    color: var(--c-muted);
  }
  .stack {
    display: flex;
  }
  .stack > :global(* + *) {
    margin-left: -10px;
  }
  .gegen {
    flex: 1;
    text-align: center;
    font-size: var(--fs-sm);
    font-weight: 700;
    color: var(--c-muted);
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
    color: var(--c-muted);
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
    border: 2px solid var(--c-ink);
    border-radius: var(--r-field);
    background: var(--c-white);
  }
  .tricks li.decl {
    background: var(--c-lost-tint);
  }
  .th {
    display: flex;
    justify-content: space-between;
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
    box-shadow: 0 0 0 1.5px var(--c-ink);
    font-size: 9px;
    font-weight: 900;
    color: var(--c-ink);
  }
  .ini.ink {
    color: var(--c-white);
  }
</style>
