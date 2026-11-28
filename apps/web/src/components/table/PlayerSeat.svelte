<script lang="ts">
  import type { Seat } from '@skat/engine';
  import Avatar from '../Avatar.svelte';
  import PlayingCard from '../PlayingCard.svelte';
  import { sortHand } from '@skat/engine';
  import { POSITION, type Place, type TableModel } from './model';

  let { m, seat, place }: { m: TableModel; seat: Seat; place: Place } = $props();

  const h = $derived(m.h!);
  const uid = $derived(m.seatUser(seat) ?? 0);
  const turn = $derived(h.toAct === seat && h.phase !== 'done');
  const say = $derived(m.lastSay(seat));
  const open = $derived(h.ouvert && h.declarer === seat ? sortHand(h.ouvert, h.game ?? undefined) : null);
  const count = $derived(h.handCounts[seat]);
  const showTricks = $derived(h.phase === 'playing' || h.phase === 'done');
  const kontra = $derived(h.kontra === seat ? 'Kontra' : h.re && h.declarer === seat ? 'Re' : null);
</script>

<div class="seat {place}" class:turn aria-label="{m.nameOf(uid)}, {POSITION[seat]}{turn ? ', am Zug' : ''}">
  <div class="who">
    <Avatar name={m.nameOf(uid)} id={uid} size="2.75rem" active={turn} offline={m.offline(seat)} />
    <div class="text">
      <strong>{m.nameOf(uid)}</strong>
      <span>{turn ? 'Am Zug' : POSITION[seat]}{m.offline(seat) ? ', offline' : ''}</span>
    </div>
    {#if say}
      {#key say}<span class="say" class:pass={say === 'Passe'}>{say}</span>{/key}
    {/if}
  </div>

  <div class="tags">
    {#if h.declarer === seat && h.phase !== 'bidding'}<span class="tag decl">Alleinspieler</span>{/if}
    {#if kontra}<span class="tag kontra">{kontra}</span>{/if}
    {#if showTricks}<span class="tag">{h.tricksWon[seat]} {h.tricksWon[seat] === 1 ? 'Stich' : 'Stiche'}</span>{/if}
  </div>

  {#if open}
    <div class="open" aria-label="Offene Karten">
      {#each open as c (c)}<PlayingCard card={c} size="sm" />{/each}
    </div>
  {:else if count > 0}
    <div class="backs" style="--n:{count}" aria-label="{count} Karten">
      {#each Array(count) as _, i (i)}
        <span class="b" style="--i:{i}"><PlayingCard size="sm" /></span>
      {/each}
    </div>
  {/if}
</div>

<style>
  .seat {
    display: grid;
    gap: var(--sp-2);
    align-content: start;
    justify-items: start;
    color: var(--c-on-felt);
  }
  .right {
    justify-items: end;
  }
  .bottom {
    justify-items: center;
  }
  .who {
    position: relative;
    display: flex;
    align-items: center;
    gap: var(--sp-3);
  }
  .right .who {
    flex-direction: row-reverse;
    text-align: right;
  }
  .text {
    display: grid;
    gap: 2px;
  }
  strong {
    font-weight: var(--fw-semibold);
    font-size: var(--fs-md);
  }
  .text span {
    font-size: var(--fs-sm);
    color: var(--c-on-felt-2);
    transition: color var(--dur-3);
  }
  .turn .text span {
    color: var(--c-gold-strong);
    font-weight: var(--fw-semibold);
  }
  .say {
    padding: 5px 11px;
    border-radius: var(--r-pill) var(--r-pill) var(--r-pill) 3px;
    background: var(--c-paper);
    color: var(--c-ink);
    font-weight: var(--fw-bold);
    font-size: var(--fs-md);
    box-shadow: var(--sh-2);
    animation: pop var(--dur-3) var(--ease-out);
  }
  .right .say {
    border-radius: var(--r-pill) var(--r-pill) 3px var(--r-pill);
  }
  .say.pass {
    background: rgb(255 255 255 / 0.14);
    color: var(--c-on-felt);
    font-weight: var(--fw-medium);
    box-shadow: none;
  }
  @keyframes pop {
    from {
      opacity: 0;
      transform: scale(0.8) translateY(4px);
    }
  }
  .tags {
    display: flex;
    gap: var(--sp-1);
    min-height: 1.4rem;
  }
  .tag {
    padding: 3px 9px;
    border-radius: var(--r-pill);
    background: rgb(255 255 255 / 0.08);
    color: var(--c-on-felt-2);
    font-size: var(--fs-xs);
    font-weight: var(--fw-semibold);
  }
  .tag.decl {
    background: transparent;
    color: var(--c-gold-strong);
    box-shadow: inset 0 0 0 1px rgb(198 166 107 / 0.6);
  }
  .tag.kontra {
    background: var(--c-danger);
    color: #fff;
  }
  .backs {
    position: relative;
    height: calc(var(--card-w-sm) * 1.48 + 0.6rem);
    width: calc(var(--card-w-sm) + (var(--n) - 1) * 0.72rem + 0.8rem);
    margin-top: var(--sp-1);
  }
  .b {
    position: absolute;
    top: 0;
    left: calc(var(--i) * 0.72rem);
    transform: rotate(calc((var(--i) - (var(--n) - 1) / 2) * 3deg));
    transform-origin: 50% 140%;
    transition:
      left var(--dur-3) var(--ease-out),
      transform var(--dur-3) var(--ease-out);
  }
  .right .backs {
    direction: rtl;
  }
  .right .b {
    left: auto;
    right: calc(var(--i) * 0.72rem);
  }
  .open {
    display: flex;
    flex-wrap: wrap;
    gap: 3px;
    max-width: 17rem;
  }
  .right .open {
    justify-content: flex-end;
  }
  @media (max-width: 760px) {
    .say {
      display: none;
    }
    .backs {
      --card-w-sm: 1.7rem;
      height: 3rem;
      width: calc(1.7rem + (var(--n) - 1) * 0.32rem + 0.4rem);
    }
    .b {
      left: calc(var(--i) * 0.32rem);
    }
    .right .b {
      right: calc(var(--i) * 0.32rem);
    }
    .text span {
      font-size: var(--fs-xs);
    }
    .who {
      gap: var(--sp-2);
    }
    .who :global(.avatar) {
      --size: 2.2rem !important;
    }
    .open {
      max-width: 11rem;
    }
    .open :global(.card) {
      --w: 1.9rem;
    }
  }
</style>
