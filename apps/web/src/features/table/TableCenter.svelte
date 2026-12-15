<script lang="ts">
  import { type Card, sumPoints } from '@skat/engine';
  import { socket } from '../../lib/socket.svelte';
  import { m } from '../../paraglide/messages.js';

  import PlayingCard from '../../components/cards/PlayingCard.svelte';
  import type { TableModel } from './model';
  import TrickArea from './TrickArea.svelte';

  /** announcing: your own declaration, after discarding */
  let { model, discard, announcing = false }: { model: TableModel; discard: Card[]; announcing?: boolean } = $props();

  const h = $derived(model.h!);
  const b = $derived(h.bidding);
  const canTake = $derived(model.myTurn && h.phase === 'skat');
  // a finished hand still on the table is its last trick playing out
  const tricks = $derived(h.phase === 'playing' || (h.phase === 'done' && !!h.lastTrick));
  const pressing = $derived(h.phase === 'declaring' && h.declarer === model.you && h.skatTaken === true);
  // big bid disc (desktop): the bid that stands and who stands by it, "Anna hält 20"
  const standing = $derived.by(() => {
    if (!b.value) return null;
    if (b.awaiting === 'listener')
      return b.bidder === model.you ? m.act_you_bid() : m.center_says({ name: model.seatName(b.bidder) });
    if (b.listener === null) return null;
    return b.listener === model.you ? m.center_you_hold() : m.center_holds({ name: model.seatName(b.listener) });
  });
</script>

<div class="table" class:wide={tricks}>
  {#if tricks}
    <TrickArea {model} />
  {:else if announcing}
    <div class="bid" aria-hidden="true"><span>{m.center_bid()}</span><strong>{h.bid}</strong></div>
  {:else if pressing}
    <!-- the picked cards stay lifted in the hand; the felt only says what they are worth -->
    <span class="label">{m.center_discarded({ points: sumPoints(discard) })}</span>
  {:else if canTake}
    <button class="stack take" aria-label={m.act_take_skat()} onclick={() => socket.act({ type: 'takeSkat' })}>
      <span class="cards">
        <span class="ring"><PlayingCard size="sm" /></span>
        <span class="ring"><PlayingCard size="sm" /></span>
      </span>
    </button>
  {:else}
    <div class="stack skat">
      <div class="cards">
        <span class="tilt-l"><PlayingCard size="xs" /></span>
        <span class="tilt-r"><PlayingCard size="xs" /></span>
      </div>
      <span class="label">
        {#if h.phase === 'bidding'}Skat{:else if h.declarer !== null}{h.phase === 'skat'
            ? m.center_deciding({ name: model.seatName(h.declarer) })
            : m.act_declarer_declaring({ name: model.seatName(h.declarer) })}{/if}
      </span>
    </div>
    {#if h.phase === 'bidding' && standing}
      <div class="bid" aria-hidden="true">
        <span>{standing}</span>
        <strong>{b.value}</strong>
      </div>
    {/if}
  {/if}
</div>

<style>
  @import '../../styles/breakpoints.css';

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
  /* the bid replaces the face-down skat: on the phone it fills the felt, on desktop a disc on it */
  .skat:has(+ .bid) {
    display: none;
  }
  .bid {
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    color: var(--onTable);
    font-size: var(--fs-md);
    font-weight: 700;
  }
  .bid span {
    color: var(--tableMuted);
  }
  .bid strong {
    font-size: 4.75rem;
    font-weight: 900;
    font-family: var(--font-display);
    font-stretch: var(--wdth-bid);
    line-height: 0.9;
  }

  /* desktop: the bid is the centre of attention, the face-down skat steps back;
     cqw is the table's width, so everything grows with it */
  @media (--desktop) {
    .take :global(.card),
    .stack:not(.skat) :global(.card) {
      --w: max(70px, 20cqw);
    }
    .skat :global(.card) {
      --w: max(44px, 11.5cqw);
    }
    .label {
      font-size: clamp(var(--fs-md), 3.4cqw, 1.5rem);
    }
    .bid {
      width: 51%;
      aspect-ratio: 1;
      border-radius: 50%;
      background: var(--felt);
      font-size: clamp(var(--fs-md), 3.4cqw, 1.5rem);
    }
    .bid strong {
      font-size: max(5rem, 25.5cqw);
    }
  }
</style>
