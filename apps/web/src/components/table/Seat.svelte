<script lang="ts">
  import { type Seat, sortHand } from '@skat/engine';
  import Disc from '../Disc.svelte';
  import PlayingCard from '../PlayingCard.svelte';
  import { POSITION, type TableModel } from './model';

  let { m, seat, winner = false }: { m: TableModel; seat: Seat; winner?: boolean } = $props();

  const h = $derived(m.h!);
  const uid = $derived(m.seatUser(seat) ?? 0);
  const name = $derived(m.nameOf(uid));
  const turn = $derived(h.toAct === seat && h.phase !== 'done');
  const say = $derived(m.lastSay(seat));
  const open = $derived(h.ouvert && h.declarer === seat ? sortHand(h.ouvert, h.game ?? undefined) : null);
  const tricks = $derived(h.tricksWon[seat]);
  const kontra = $derived(h.kontra === seat ? 'sagt Kontra' : h.re && h.declarer === seat ? 'sagt Re' : null);
  const role = $derived(
    h.phase === 'bidding' || h.declarer === null
      ? POSITION[seat]
      : h.declarer === seat
        ? 'Alleinspieler'
        : 'Gegenspieler',
  );
  const line = $derived.by(() => {
    if (m.offline(seat)) return 'offline';
    if (h.phase === 'playing' || h.phase === 'done') return `${role} · ${tricks} ${tricks === 1 ? 'Stich' : 'Stiche'}`;
    if (turn) return `${role} · ist dran`;
    return `${role} · wartet`;
  });
</script>

<div class="seat" role="group" aria-label="{name}, {line}{turn ? ', am Zug' : ''}">
  <Disc {name} tone={m.seatToneOf(seat)} size={60} {turn} {winner} offline={m.offline(seat)} />
  <span class="name">{name}</span>
  {#if kontra}
    <span class="chip tomato kontra">{kontra}</span>
  {:else if say && say !== 'passt'}
    {#key say}<span class="say">{say}</span>{/key}
  {:else}
    <span class="line">{say === 'passt' ? `${POSITION[seat]} · passt` : line}</span>
  {/if}
  {#if open}
    <div class="open" aria-label="Offene Karten von {name}">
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
    border-radius: 10px;
    background: var(--seat-label-bg, transparent);
    font-size: var(--seat-name, 0.875rem);
    font-weight: 800;
  }
  .say {
    padding: 2px 8px;
    border-radius: 10px;
    background: var(--c-white);
    color: var(--c-ink);
    font-size: var(--fs-xs);
    font-weight: 800;
    animation: pop var(--dur-ring) var(--ease-out);
  }
  .kontra {
    padding: 2px 8px;
    border: 2px solid var(--c-ink);
    border-radius: 10px;
    font-size: var(--fs-xs);
    font-weight: 800;
  }
  .line {
    padding: 2px 8px;
    border-radius: 10px;
    background: var(--seat-label-bg, transparent);
    color: var(--seat-line, var(--c-on-cobalt-2));
    font-size: var(--fs-xs);
    text-align: center;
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
