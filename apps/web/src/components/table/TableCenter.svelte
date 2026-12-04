<script lang="ts">
  import { type Card, sumPoints } from '@skat/engine';
  import { socket } from '../../lib/socket.svelte';
  import { m as msg } from '../../paraglide/messages.js';

  import PlayingCard from '../PlayingCard.svelte';
  import type { TableModel } from './model';
  import TrickArea from './TrickArea.svelte';

  let { m, discard }: { m: TableModel; discard: Card[] } = $props();

  const h = $derived(m.h!);
  const b = $derived(h.bidding);
  const canTake = $derived(m.myTurn && h.phase === 'skat');
  const pressing = $derived(h.phase === 'declaring' && h.declarer === m.you && h.skatTaken === true);
  // big bid disc (desktop): who is speaking and who listens
  const speaker = $derived(b.awaiting === 'bidder' ? b.bidder : b.listener);
  const listener = $derived(b.awaiting === 'bidder' ? b.listener : b.bidder);
  const myBid = $derived(m.myTurn && h.phase === 'bidding');
</script>

<div class="table" class:wide={h.phase === 'playing'}>
  {#if h.phase === 'playing'}
    <TrickArea {m} />
  {:else if pressing}
    <div class="stack">
      <div class="cards">
        {#each [0, 1] as i (i)}
          {#if discard[i]}
            <PlayingCard card={discard[i]} size="sm" />
          {:else}
            <span class="empty" aria-hidden="true"></span>
          {/if}
        {/each}
      </div>
      <span class="label">
        {discard.length ? msg.center_discarded({ points: sumPoints(discard) }) : msg.act_discard_title()}
      </span>
    </div>
  {:else if canTake}
    <button class="stack take" onclick={() => socket.act({ type: 'takeSkat' })}>
      <span class="cards">
        <span class="ring"><PlayingCard size="sm" /></span>
        <span class="ring"><PlayingCard size="sm" /></span>
      </span>
      <span class="label">{msg.phase_skat()}</span>
    </button>
  {:else}
    <div class="stack skat">
      <div class="cards">
        <span class="tilt-l"><PlayingCard size="xs" /></span>
        <span class="tilt-r"><PlayingCard size="xs" /></span>
      </div>
      <span class="label">
        {#if h.phase === 'bidding'}Skat{:else if h.declarer !== null}{h.phase === 'skat'
            ? msg.center_deciding({ name: m.seatName(h.declarer) })
            : msg.act_declarer_declaring({ name: m.seatName(h.declarer) })}{/if}
      </span>
    </div>
    {#if h.phase === 'bidding' && speaker !== null}
      <div class="bid" class:mine={myBid} aria-hidden="true">
        <span>{speaker === m.you ? msg.act_you_bid() : msg.center_says({ name: m.seatName(speaker) })}</span>
        <strong>{b.value || 18}</strong>
        {#if listener !== null}<span>
            {listener === m.you ? msg.center_you_listen() : msg.center_listens({ name: m.seatName(listener) })}
          </span>{/if}
      </div>
    {/if}
  {/if}
</div>

<style>
  .table {
    position: relative;
    display: grid;
    place-items: center;
    width: var(--circle, 230px);
    aspect-ratio: 1;
    border-radius: 50%;
    background: var(--circle-bg, var(--felt));
    color: var(--onTable);
  }
  .stack {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 10px;
  }
  .cards {
    display: flex;
    gap: 8px;
  }
  .label {
    font-size: 0.875rem;
    font-weight: 800;
    text-align: center;
    white-space: nowrap;
  }
  .skat .cards {
    gap: 6px;
  }
  .skat :global(.card) {
    --w: 50px;
  }
  .tilt-l {
    transform: rotate(-5deg);
  }
  .tilt-r {
    transform: rotate(4deg);
  }
  .take {
    border: 0;
    background: none;
    color: inherit;
    cursor: pointer;
    --card-focus: var(--onTable);
  }
  .take :global(.card) {
    --w: 62px;
  }
  .ring {
    border-radius: calc(8px * var(--radius-scale));
    box-shadow: 0 0 0 4px var(--you);
  }
  .take:focus-visible {
    outline-color: var(--onTable);
    border-radius: calc(16px * var(--radius-scale));
  }
  .empty {
    display: block;
    width: var(--card-w-sm);
    aspect-ratio: var(--card-ratio);
    border: 3px dashed var(--tableDash);
    border-radius: calc(6px * var(--radius-scale));
  }
  .bid {
    display: none;
  }

  /* desktop: the bid is the centre of attention, the face-down skat steps back */
  @media (min-width: 1024px) {
    .skat:has(+ .bid) {
      display: none;
    }
    .take :global(.card),
    .stack:not(.skat) :global(.card) {
      --w: 86px;
    }
    .empty {
      width: 86px;
    }
    .label {
      font-size: var(--fs-md);
    }
    .bid {
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      width: 51%;
      aspect-ratio: 1;
      border: 3px solid var(--line);
      border-radius: 50%;
      background: var(--surface);
      color: var(--ink);
      font-size: var(--fs-md);
      font-weight: 700;
    }
    .bid.mine {
      background: var(--you);
      color: var(--onAccent);
    }
    .bid strong {
      font-size: 6.875rem;
      font-weight: 900;
      font-family: var(--font-display);
      font-stretch: var(--wdth-bid);
      line-height: 0.9;
    }
  }
</style>
