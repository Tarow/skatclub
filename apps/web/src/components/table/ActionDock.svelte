<script lang="ts">
  import { BASE_VALUE, BID_VALUES, type Card, GRAND_BASE, type GameType, nullValue, SUITS } from '@skat/engine';
  import { fly } from 'svelte/transition';
  import { motion } from '../../lib/cardMotion';
  import { gameName } from '../../lib/deck';
  import { settings } from '../../lib/settings.svelte';
  import { socket } from '../../lib/socket.svelte';
  import Button from '../Button.svelte';
  import PlayingCard from '../PlayingCard.svelte';
  import SuitIcon from '../SuitIcon.svelte';
  import type { TableModel } from './model';

  let { m, discard = $bindable() }: { m: TableModel; discard: Card[] } = $props();

  const h = $derived(m.h!);
  const b = $derived(h.bidding);
  const nextBids = $derived(BID_VALUES.filter((v) => v > b.value).slice(0, 6));

  let game = $state<GameType>({ kind: 'grand' });
  let schneider = $state(false);
  let schwarz = $state(false);
  let ouvert = $state(false);

  const options: { game: GameType; base: number }[] = [
    ...SUITS.map((s) => ({ game: { kind: 'suit', trump: s } as GameType, base: BASE_VALUE[s] })),
    { game: { kind: 'grand' }, base: GRAND_BASE },
    { game: { kind: 'null' }, base: 23 },
  ];
  const same = (x: GameType, y: GameType) => JSON.stringify(x) === JSON.stringify(y);
  const isHand = $derived(h.announcements.hand);
  const needsDiscard = $derived(h.phase === 'declaring' && h.skatTaken === true);
  const nullTooLow = $derived(
    game.kind === 'null' && nullValue({ hand: isHand, ouvert, schneider: false, schwarz: false }) < h.bid,
  );
  const ready = $derived((!needsDiscard || discard.length === 2) && !nullTooLow);

  function declare() {
    socket.act({
      type: 'declare',
      game,
      discard: needsDiscard ? discard : undefined,
      schneider: game.kind !== 'null' && schneider,
      schwarz: game.kind !== 'null' && schwarz,
      ouvert: (game.kind === 'null' || isHand) && ouvert,
    });
  }
</script>

{#if h.canKontra || h.canRe}
  <div class="dock compact" transition:fly={{ y: 10, duration: motion(220) }}>
    <span class="prompt">{h.canRe ? 'Die Gegenspieler haben Kontra gegeben.' : 'Zweifelst du am Spiel?'}</span>
    <Button variant="danger" size="sm" onclick={() => socket.act({ type: h.canRe ? 're' : 'kontra' })}>
      {h.canRe ? 'Re geben' : 'Kontra geben'}
    </Button>
  </div>
{/if}

{#if m.myTurn && h.phase === 'bidding'}
  <div class="dock" role="group" aria-label="Reizen" transition:fly={{ y: 10, duration: motion(220) }}>
    {#if b.awaiting === 'listener'}
      <span class="prompt"><strong>{m.seatName(b.bidder)}</strong> reizt <strong>{b.value}</strong>.</span>
      <Button variant="primary" onclick={() => socket.act({ type: 'hold' })}>Ja, {b.value}</Button>
      <Button variant="ghost" tone="light" onclick={() => socket.act({ type: 'pass' })}>Passe</Button>
    {:else if b.step === 3}
      <span class="prompt">Alle anderen haben gepasst.</span>
      <Button variant="primary" onclick={() => socket.act({ type: 'bid', value: 18 })}>18 spielen</Button>
      <Button variant="ghost" tone="light" onclick={() => socket.act({ type: 'pass' })}>Einpassen</Button>
    {:else}
      <span class="prompt">{b.value ? `Gereizt bis ${b.value}.` : 'Du reizt.'} Was sagst du?</span>
      <div class="values" role="group" aria-label="Reizwert">
        {#each nextBids as v, i (v)}
          <button class="value" class:first={i === 0} onclick={() => socket.act({ type: 'bid', value: v })}>{v}</button>
        {/each}
      </div>
      <Button variant="ghost" tone="light" onclick={() => socket.act({ type: 'pass' })}>Passe</Button>
    {/if}
  </div>
{:else if m.myTurn && h.phase === 'skat'}
  <div class="dock" role="group" aria-label="Skat" transition:fly={{ y: 10, duration: motion(220) }}>
    <span class="prompt">Du spielst, gereizt bis <strong>{h.bid}</strong>.</span>
    <Button variant="primary" onclick={() => socket.act({ type: 'takeSkat' })}>Skat aufnehmen</Button>
    <Button variant="ghost" tone="light" onclick={() => socket.act({ type: 'playHand' })}>Hand spielen</Button>
  </div>
{:else if m.myTurn && h.phase === 'declaring'}
  <div class="dock declare" role="group" aria-label="Spiel ansagen" transition:fly={{ y: 10, duration: motion(240) }}>
    {#if needsDiscard}
      <div class="discard">
        <div class="slots" aria-label="Gedrückte Karten">
          {#each [0, 1] as i (i)}
            {#if discard[i]}
              <button class="slot filled" aria-label="Zurück auf die Hand" onclick={() => (discard = discard.filter((_, j) => j !== i))}>
                <PlayingCard card={discard[i]} size="sm" />
              </button>
            {:else}
              <span class="slot" aria-hidden="true"></span>
            {/if}
          {/each}
        </div>
        <p>
          <strong>Drücken</strong>
          <span>{discard.length === 2 ? 'Zwei Karten liegen im Skat.' : 'Tippe zwei Karten deiner Hand an, die in den Skat sollen.'}</span>
        </p>
      </div>
    {/if}

    <div class="games" role="radiogroup" aria-label="Spielart">
      {#each options as o (JSON.stringify(o.game))}
        <button role="radio" aria-checked={same(game, o.game)} class="game" class:on={same(game, o.game)} onclick={() => (game = o.game)}>
          <span class="icon">
            {#if o.game.kind === 'suit'}
              <SuitIcon suit={o.game.trump} deck={settings.deckId} size="1.25rem" cut="var(--c-paper)" />
            {:else}
              <span class="glyph">{o.game.kind === 'grand' ? 'G' : '0'}</span>
            {/if}
          </span>
          <span class="name">{gameName(o.game, settings.deck)}</span>
          <span class="base">{o.game.kind === 'null' ? nullValue({ hand: isHand, ouvert, schneider: false, schwarz: false }) : o.base}</span>
        </button>
      {/each}
    </div>

    <div class="foot">
      <div class="anns">
        {#if game.kind !== 'null' && isHand}
          <label><input class="switch" type="checkbox" bind:checked={schneider} /> Schneider</label>
          <label><input class="switch" type="checkbox" bind:checked={schwarz} /> Schwarz</label>
        {/if}
        {#if game.kind === 'null' || isHand}
          <label><input class="switch" type="checkbox" bind:checked={ouvert} /> Ouvert</label>
        {/if}
        {#if nullTooLow}<span class="warn">Null ist weniger wert als dein Reizwert {h.bid}.</span>{/if}
      </div>
      <Button variant="primary" onclick={declare} disabled={!ready}>Spiel ansagen</Button>
    </div>
  </div>
{/if}

<style>
  .dock {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    justify-content: center;
    gap: var(--sp-2);
    padding: var(--sp-2) var(--sp-2) var(--sp-2) var(--sp-5);
    border-radius: var(--r-lg);
    background: var(--c-paper);
    color: var(--c-ink);
    box-shadow: var(--sh-3);
    max-width: 100%;
  }
  .compact {
    padding-block: 6px;
  }
  .prompt {
    margin-right: var(--sp-2);
    color: var(--c-ink-2);
    font-size: var(--fs-md);
  }
  .prompt strong {
    color: var(--c-ink);
    font-weight: var(--fw-bold);
  }
  .values {
    display: flex;
    gap: 4px;
    padding: 3px;
    border-radius: var(--r-pill);
    background: #ece8de;
  }
  .value {
    min-width: 2.75rem;
    height: 2.15rem;
    border: 0;
    border-radius: var(--r-pill);
    background: transparent;
    color: var(--c-ink);
    font-weight: var(--fw-bold);
    font-size: var(--fs-md);
    cursor: pointer;
    transition: background var(--dur-2);
  }
  .value:hover {
    background: #fff;
  }
  .value.first {
    background: var(--c-gold);
    color: var(--c-on-gold);
  }
  .value.first:hover {
    background: var(--c-gold-strong);
  }

  .declare {
    display: grid;
    gap: var(--sp-4);
    width: min(42rem, 100%);
    padding: var(--sp-4);
    justify-content: stretch;
  }
  .discard {
    display: flex;
    align-items: center;
    gap: var(--sp-4);
  }
  .slots {
    display: flex;
    gap: var(--sp-2);
  }
  .slot {
    display: block;
    width: var(--card-w-sm);
    aspect-ratio: var(--card-ratio);
    border-radius: 5px;
    border: 1.5px dashed rgb(32 39 34 / 0.22);
  }
  .slot.filled {
    border: 0;
    padding: 0;
    background: none;
    cursor: pointer;
  }
  .discard p {
    display: grid;
    gap: 2px;
    font-size: var(--fs-sm);
    color: var(--c-ink-2);
  }
  .discard p strong {
    color: var(--c-ink);
    font-size: var(--fs-md);
  }
  .games {
    display: grid;
    grid-template-columns: repeat(6, 1fr);
    gap: var(--sp-2);
  }
  .game {
    display: grid;
    justify-items: center;
    gap: 4px;
    padding: var(--sp-3) var(--sp-1) var(--sp-2);
    border: 0;
    border-radius: var(--r-md);
    background: #efebe1;
    color: var(--c-ink);
    cursor: pointer;
    transition:
      background var(--dur-2),
      box-shadow var(--dur-2);
  }
  .game:hover {
    background: #e7e2d6;
  }
  .game.on {
    background: #fff;
    box-shadow:
      inset 0 0 0 1.5px var(--c-gold-deep),
      0 4px 12px -6px rgb(0 0 0 / 0.3);
  }
  .icon {
    display: grid;
    place-items: center;
    height: 1.4rem;
  }
  .glyph {
    font-weight: var(--fw-heavy);
    font-size: 1.05rem;
    letter-spacing: -0.04em;
  }
  .name {
    font-size: var(--fs-sm);
    font-weight: var(--fw-semibold);
  }
  .base {
    font-size: var(--fs-xs);
    color: var(--c-ink-2);
  }
  .foot {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--sp-4);
    flex-wrap: wrap;
  }
  .anns {
    display: flex;
    align-items: center;
    gap: var(--sp-5);
    flex-wrap: wrap;
  }
  .anns label {
    display: flex;
    align-items: center;
    gap: var(--sp-2);
    font-size: var(--fs-md);
    font-weight: var(--fw-medium);
    cursor: pointer;
  }
  .anns :global(input.switch) {
    background: #ddd8cc;
    box-shadow: none;
  }
  .anns :global(input.switch:not(:checked)::after) {
    background: #fff;
  }
  .warn {
    color: #b3432f;
    font-size: var(--fs-sm);
  }
  @media (max-width: 760px) {
    .dock {
      padding: var(--sp-2) var(--sp-3);
    }
    .prompt {
      width: 100%;
      text-align: center;
      margin: 0;
    }
    .values .value:nth-child(n + 5) {
      display: none;
    }
    .games {
      grid-template-columns: repeat(3, 1fr);
    }
  }
</style>
