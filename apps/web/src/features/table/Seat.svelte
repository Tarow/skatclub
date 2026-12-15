<script lang="ts">
  import type { Seat } from '@skat/engine';
  import { TONE_TEXT, TONE_VAR } from '../../lib/seats';
  import { displayHand } from '../../lib/settings.svelte';
  import Disc from '../../components/ui/Disc.svelte';
  import PlayingCard from '../../components/cards/PlayingCard.svelte';
  import CardZoom from '../../components/cards/CardZoom.svelte';
  import { m } from '../../paraglide/messages.js';
  import { position, type TableModel } from './model';

  let { model, seat, winner = false }: { model: TableModel; seat: Seat; winner?: boolean } = $props();

  const h = $derived(model.h!);
  const uid = $derived(model.seatUser(seat) ?? 0);
  const name = $derived(model.nameOf(uid));
  const turn = $derived(h.toAct === seat && h.phase !== 'done');
  const open = $derived(h.ouvert && h.declarer === seat ? displayHand(h.ouvert, h.game ?? undefined) : null);
  const kontra = $derived.by(() => {
    if (h.kontra === seat) return m.seat_says_kontra();
    return h.re && h.declarer === seat ? m.seat_says_re() : null;
  });
  const passed = $derived(model.passed(seat));
  const offline = $derived(model.offline(seat));
  const playing = $derived(h.phase === 'playing' || h.phase === 'done');
  const role = $derived(model.roleOf(seat));
  // the role stays in the label for screen readers; on screen only offline and passing show
  const srLine = $derived.by(() => {
    if (offline) return m.seat_offline();
    if (passed) return m.seat_passed({ position: position(seat) });
    if (playing) return role;
    return turn ? m.seat_to_act({ role }) : m.seat_waiting({ role });
  });
  const line = $derived(offline ? m.seat_offline() : passed ? m.bid_passes() : '');
</script>

<div
  class="seat"
  role="group"
  aria-label={turn ? m.seat_label_turn({ name, line: srLine }) : m.seat_label({ name, line: srLine })}>
  <Disc {name} tone={model.seatToneOf(seat)} size={60} {turn} {winner} {offline} />
  <span class="name">{name}</span>
  {#if kontra}
    <span
      class="chip player kontra"
      style:--chip-bg={TONE_VAR[model.seatToneOf(seat)]}
      style:--chip-fg={TONE_TEXT[model.seatToneOf(seat)]}>
      {kontra}
    </span>
  {:else if line}
    <!-- desktop-only, except offline; the phone seat shows the name alone -->
    <span class="line" class:keep={offline}>{line}</span>
  {/if}
  {#if open}
    <CardZoom>
      <div class="open" aria-label={m.seat_open_cards({ name })}>
        {#each open as c (c)}<PlayingCard card={c} size="xs" />{/each}
      </div>
    </CardZoom>
  {/if}
</div>

<style>
  @import '../../styles/breakpoints.css';

  .seat {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 5px;
    min-width: 0;
  }
  .seat :global(.disc) {
    width: var(--seat-disc, 48px);
    height: var(--seat-disc, 48px);
    font-size: calc(var(--seat-disc, 48px) * 0.43);
    border-width: 3px;
  }
  .name {
    padding: 2px 8px;
    border-radius: calc(10px * var(--radius-scale));
    background: var(--seat-label-bg, transparent);
    font-size: var(--seat-name, 0.8125rem);
    font-weight: 800;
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
  @media not (--desktop) {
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
</style>
