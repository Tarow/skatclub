<script lang="ts">
  import type { Seat } from '@skat/engine';
  import { displayHand } from '../../lib/settings.svelte';
  import Disc from '../Disc.svelte';
  import PlayingCard from '../PlayingCard.svelte';
  import { m as msg } from '../../paraglide/messages.js';
  import { position, type TableModel } from './model';

  let { m, seat, winner = false }: { m: TableModel; seat: Seat; winner?: boolean } = $props();

  const h = $derived(m.h!);
  const uid = $derived(m.seatUser(seat) ?? 0);
  const name = $derived(m.nameOf(uid));
  const turn = $derived(h.toAct === seat && h.phase !== 'done');
  const say = $derived(m.lastSay(seat));
  const open = $derived(h.ouvert && h.declarer === seat ? displayHand(h.ouvert, h.game ?? undefined) : null);
  const kontra = $derived.by(() => {
    if (h.kontra === seat) return msg.seat_says_kontra();
    return h.re && h.declarer === seat ? msg.seat_says_re() : null;
  });
  const passed = $derived(m.passed(seat));
  const offline = $derived(m.offline(seat));
  const playing = $derived(h.phase === 'playing' || h.phase === 'done');
  const role = $derived(m.roleOf(seat));
  // the role stays in the label for screen readers; on screen only offline and passing show
  const srLine = $derived.by(() => {
    if (offline) return msg.seat_offline();
    if (passed) return msg.seat_passed({ position: position(seat) });
    if (playing) return role;
    return turn ? msg.seat_to_act({ role }) : msg.seat_waiting({ role });
  });
  const line = $derived(offline ? msg.seat_offline() : passed ? msg.bid_passes() : '');
</script>

<div
  class="seat"
  role="group"
  aria-label={turn ? msg.seat_label_turn({ name, line: srLine }) : msg.seat_label({ name, line: srLine })}>
  <Disc {name} tone={m.seatToneOf(seat)} size={60} {turn} {winner} {offline} />
  <span class="name">{name}</span>
  {#if kontra}
    <span class="chip seat2 kontra">{kontra}</span>
  {:else if say && !passed}
    {#key say}<span class="say">{say}</span>{/key}
  {:else if line}
    <!-- desktop-only, except offline; the phone seat shows the name alone -->
    <span class="line" class:keep={offline}>{line}</span>
  {/if}
  {#if open}
    <div class="open" aria-label={msg.seat_open_cards({ name })}>
      {#each open as c (c)}<PlayingCard card={c} size="xs" />{/each}
    </div>
  {/if}
</div>

<style>
  .seat {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 5px;
    min-width: 0;
  }
  .seat :global(.disc) {
    width: var(--seat-disc, 60px);
    height: var(--seat-disc, 60px);
    font-size: calc(var(--seat-disc, 60px) * 0.43);
    border-width: 3px;
  }
  .name {
    padding: 2px 8px;
    border-radius: calc(10px * var(--radius-scale));
    background: var(--seat-label-bg, transparent);
    font-size: var(--seat-name, 0.875rem);
    font-weight: 800;
  }
  .say {
    padding: 2px 8px;
    border-radius: calc(10px * var(--radius-scale));
    background: var(--surface);
    color: var(--ink);
    font-size: var(--fs-xs);
    font-weight: 800;
    animation: pop var(--dur-ring) var(--ease-out);
  }
  .kontra {
    padding: 2px 8px;
    border: var(--bw-thin) solid var(--line);
    border-radius: calc(10px * var(--radius-scale));
    font-size: var(--fs-xs);
    font-weight: 800;
  }
  .line {
    padding: 2px 8px;
    border-radius: calc(10px * var(--radius-scale));
    background: var(--seat-label-bg, transparent);
    color: var(--seat-line, var(--tableMuted));
    font-size: var(--fs-xs);
    text-align: center;
  }
  @media (max-width: 1023px) {
    .line:not(.keep) {
      display: none;
    }
  }
  .open {
    display: flex;
    margin-top: 4px;
  }
  .open > :global(.card + .card) {
    margin-left: -24px;
  }
  @keyframes pop {
    from {
      transform: scale(0.8);
      opacity: 0;
    }
  }
</style>
