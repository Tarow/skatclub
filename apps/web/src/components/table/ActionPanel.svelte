<script lang="ts">
  import {
    BASE_VALUE,
    BID_VALUES,
    type Card,
    effectiveSuit,
    GRAND_BASE,
    type GameType,
    matadors,
    nullValue,
    SUITS,
  } from '@skat/engine';
  import { cardName, gameName } from '../../lib/deck';
  import { tap } from '../../lib/pointer';
  import { settings } from '../../lib/settings.svelte';
  import { socket } from '../../lib/socket.svelte';
  import Button from '../Button.svelte';
  import SuitIcon from '../SuitIcon.svelte';
  import { matadorText, type TableModel } from './model';

  let {
    m,
    discard = $bindable(),
    pressed = $bindable(false),
    selected,
    onLastTrick,
  }: { m: TableModel; discard: Card[]; pressed?: boolean; selected: Card | null; onLastTrick: () => void } = $props();

  const h = $derived(m.h!);
  const b = $derived(h.bidding);
  const nextBids = $derived(BID_VALUES.filter((v) => v > b.value).slice(0, 5));

  // Kontra/Re can be declined locally; the prompt comes back only for the next hand
  let reDismissed = $state(false);
  $effect(() => {
    if (!h.canRe) reDismissed = false;
  });

  // Drücken comes first, then the Ansage; the engine takes both in one declare action.
  // TableScreen owns `pressed` and resets it when the hand leaves the declaring phase.

  let game = $state<GameType>({ kind: 'suit', trump: 'C' });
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
  const nullVal = $derived(nullValue({ hand: isHand, ouvert, schneider: false, schwarz: false }));

  // the lowest value this game can have with the chosen announcements, to compare with the bid
  const preview = $derived.by(() => {
    if (game.kind === 'null') return { text: `Null${isHand ? ' Hand' : ''}${ouvert ? ' Ouvert' : ''}`, value: nullVal };
    if (game.kind === 'ramsch') return null;
    const mat = matadors(h.hand, game);
    const n = Math.abs(mat);
    const extra = ouvert ? 5 : schwarz ? 4 : schneider ? 2 : 0;
    const levels = n + 1 + (isHand ? 1 : 0) + extra;
    const base = game.kind === 'grand' ? GRAND_BASE : BASE_VALUE[game.trump];
    const parts = [matadorText(mat), `Spiel ${n + 1}`, isHand && 'Hand', extra && 'Ansagen'].filter(Boolean);
    return { text: `${parts.join(' · ')} · ${base} × ${levels}`, value: base * levels };
  });
  const enough = $derived(!preview || preview.value >= h.bid);
  const ready = $derived((!needsDiscard || discard.length === 2) && (game.kind !== 'null' || nullVal >= h.bid));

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

  const followHint = $derived.by(() => {
    if (!h.trick.length || !h.game) return 'Du spielst aus';
    if (h.legal.length === h.hand.length) return 'frei · nicht bedienbar';
    const lead = effectiveSuit(h.trick[0]!.card, h.game);
    const what = lead === 'T' ? 'Trumpf' : settings.deck.suits[lead].name;
    return `${what} bedienen · ${h.legal.length} ${h.legal.length === 1 ? 'Karte' : 'Karten'}`;
  });
  const history = $derived(
    h.bidLog
      .slice(-3)
      .map((e) =>
        e.action.type === 'bid' ? `${e.action.value}` : e.action.type === 'hold' ? '✓' : `${m.seatName(e.seat)} passt`,
      )
      .join(' · '),
  );
  const actor = $derived(h.toAct === null ? '' : `${m.seatName(h.toAct)} ist dran`);
</script>

{#snippet head(chip: string, mine: boolean, side?: string)}
  <div class="head">
    <span class="chip" class:you={mine} class:wait={!mine}>{chip}</span>
    {#if side}<span class="side">{side}</span>{/if}
  </div>
{/snippet}

<div class="panel-body">
  {#if m.you === null}
    <p class="note">
      Du schaust zu{m.myMember?.active ? ' und spielst in einer der nächsten Runden mit.' : ' und machst gerade Pause.'}
    </p>
  {:else if h.canRe && !reDismissed}
    <div class="msg">
      <span class="dot" aria-hidden="true"></span><strong>
        {m.seatName(h.kontra ?? 0)} sagt Kontra. Das Spiel zählt doppelt.
      </strong>
    </div>
    <p class="note">Mit Re verdoppelst du noch einmal. Das geht, bis du deine erste Karte spielst.</p>
    <div class="row re">
      <Button size="lg" onclick={() => (reDismissed = true)}>Ohne Re weiter</Button>
      <Button size="lg" variant="you" onclick={() => socket.act({ type: 're' })}>Re!</Button>
    </div>
  {:else if h.phase === 'bidding'}
    {#if !m.myTurn}
      {@render head(actor, false, history)}
    {:else if b.awaiting === 'listener'}
      {@render head(`${m.seatName(b.bidder)} sagt ${b.value}`, true, history)}
      <div class="row">
        <Button size="lg" onclick={() => socket.act({ type: 'pass' })}>Passe</Button>
        <Button size="lg" variant="you" onclick={() => socket.act({ type: 'hold' })}>Ja, {b.value}</Button>
      </div>
    {:else if b.step === 3}
      {@render head('Alle haben gepasst', true)}
      <div class="row">
        <Button size="lg" onclick={() => socket.act({ type: 'pass' })}>Einpassen</Button>
        <Button size="lg" variant="you" onclick={() => socket.act({ type: 'bid', value: 18 })}>18 spielen</Button>
      </div>
    {:else}
      {@render head(b.listener !== null ? `Du sagst · ${m.seatName(b.listener)} hört` : 'Du sagst', true, history)}
      {#if nextBids.length > 1}
        <div class="jump" role="group" aria-label="Springen">
          <span>Springen</span>
          {#each nextBids.slice(1) as v (v)}
            <button onclick={() => socket.act({ type: 'bid', value: v })}>{v}</button>
          {/each}
        </div>
      {/if}
      <div class="row">
        <Button size="lg" onclick={() => socket.act({ type: 'pass' })}>Passe</Button>
        <Button size="lg" variant="you" onclick={() => socket.act({ type: 'bid', value: nextBids[0]! })}>
          {nextBids[0]} sagen
        </Button>
      </div>
    {/if}
  {:else if h.phase === 'skat'}
    {#if m.myTurn}
      <strong class="title">Skat aufnehmen oder Hand spielen?</strong>
      <p class="note">
        Bei Hand spielst du ohne Skat. Das zählt eine Stufe mehr, und du darfst Schneider, Schwarz und Ouvert ansagen.
      </p>
      <div class="row narrow">
        <Button size="lg" onclick={() => socket.act({ type: 'playHand' })}>Hand spielen</Button>
        <Button size="lg" variant="primary" onclick={() => socket.act({ type: 'takeSkat' })}>Skat aufnehmen</Button>
      </div>
    {:else}
      {@render head(`${m.seatName(h.declarer ?? 0)} spielt, gereizt ${h.bid}`, false, 'Skat oder Hand')}
    {/if}
  {:else if h.phase === 'declaring'}
    {#if !m.myTurn}
      {@render head(`${m.seatName(h.declarer ?? 0)} sagt an`, false, `gereizt ${h.bid}`)}
    {:else if needsDiscard && !pressed}
      <strong class="title desk">Zwei Karten drücken</strong>
      {#if h.skat}
        <p class="info">
          Im Skat waren <b>{cardName(h.skat[0]!, settings.deck)}</b> und <b>{cardName(h.skat[1]!, settings.deck)}</b>.
          Wähle zwei Karten zum Drücken.
        </p>
      {/if}
      {@render head(
        `${discard.length} von 2 gewählt`,
        true,
        discard.length === 2 ? `${tap.verb} zum Tauschen` : `${tap.imperative} zwei Karten an`,
      )}
      <div class="row">
        <Button size="lg" disabled={!discard.length} onclick={() => (discard = [])}>Zurücklegen</Button>
        <Button size="lg" variant="primary" disabled={discard.length !== 2} onclick={() => (pressed = true)}>
          Drücken & weiter
        </Button>
      </div>
    {:else}
      <div class="title-row">
        <strong class="title big">Was spielst du?</strong>
        <!-- the bid also shows in the value line below, so the link can take its place -->
        {#if needsDiscard}<button class="link" onclick={() => (pressed = false)}>‹ Drücken ändern</button>
        {:else}<span class="side">gereizt {h.bid}</span>{/if}
      </div>
      <div class="games" role="radiogroup" aria-label="Spielart">
        {#each options as o (JSON.stringify(o.game))}
          {@const on = same(game, o.game)}
          <button role="radio" aria-checked={on} class="game" class:on onclick={() => (game = o.game)}>
            <span class="gname">
              {#if o.game.kind === 'suit'}<span class="g">
                  <SuitIcon
                    suit={o.game.trump}
                    deck={settings.deckId}
                    size="100%"
                    cut={on ? 'var(--c-you)' : 'var(--c-white)'} />
                </span>{/if}
              {gameName(o.game, settings.deck)}
            </span>
            <span class="base">{o.game.kind === 'null' ? nullVal : on ? `Grundwert ${o.base}` : o.base}</span>
          </button>
        {/each}
      </div>
      <div class="anns">
        {#if game.kind !== 'null'}
          <label class="ann" class:on={schneider} class:off={!isHand}>
            <input type="checkbox" class="sr-only" bind:checked={schneider} disabled={!isHand} />Schneider
          </label>
          <label class="ann" class:on={schwarz} class:off={!isHand}>
            <input type="checkbox" class="sr-only" bind:checked={schwarz} disabled={!isHand} />Schwarz
          </label>
        {/if}
        <span class="ann static" class:on={isHand}>{isHand ? 'Hand' : 'Hand · nur ohne Skat'}</span>
        <label class="ann" class:on={ouvert} class:off={game.kind !== 'null' && !isHand}>
          <input
            type="checkbox"
            class="sr-only"
            bind:checked={ouvert}
            disabled={game.kind !== 'null' && !isHand} />Ouvert
        </label>
      </div>
      {#if preview}
        <div class="value">
          <span>{preview.text}</span>
          <strong>{preview.value} <small class:bad={!enough}>{enough ? `≥ ${h.bid} ✓` : `< ${h.bid}`}</small></strong>
        </div>
      {/if}
      <Button size="lg" variant="primary" block disabled={!ready} onclick={declare}>
        {gameName(game, settings.deck)} ansagen
      </Button>
    {/if}
  {:else if h.phase === 'playing'}
    {@render head(m.myTurn ? 'Du bist dran' : actor, m.myTurn, m.myTurn ? followHint : `Stich ${m.trickNo} / 10`)}
    <div class="row" class:single={!m.myTurn && !h.canKontra}>
      {#if h.canKontra}
        <Button size="lg" onclick={() => socket.act({ type: 'kontra' })}>Kontra</Button>
      {:else}
        <!-- desktop shows the last trick in its own panel -->
        <span class="last-btn">
          <Button size="lg" disabled={!h.lastTrick} onclick={onLastTrick}>Letzter Stich</Button>
        </span>
      {/if}
      {#if m.myTurn}
        <Button
          size="lg"
          variant="primary"
          disabled={!selected}
          onclick={() => selected && socket.act({ type: 'play', card: selected })}>
          {selected ? `${cardName(selected, settings.deck)} spielen` : 'Karte wählen'}
        </Button>
      {/if}
    </div>
  {/if}
</div>

<style>
  .panel-body {
    display: flex;
    flex-direction: column;
    gap: 12px;
  }
  .head,
  .title-row {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: var(--sp-3);
  }
  .chip.wait {
    padding: 7px 14px;
    border: var(--bw) solid var(--c-ink);
    border-radius: var(--r-tile);
    background: var(--c-white);
    font-size: var(--fs-md);
    font-weight: 900;
  }
  .side {
    font-size: var(--fs-sm);
    font-weight: 700;
    color: var(--c-muted);
    text-align: right;
  }
  .row {
    display: grid;
    grid-template-columns: minmax(0, 1fr) minmax(0, 1.6fr);
    gap: 10px;
  }
  .row.narrow {
    grid-template-columns: 1fr 1.4fr;
  }
  .row.re {
    grid-template-columns: minmax(0, 1fr) minmax(0, 1.4fr);
  }
  .row.single {
    grid-template-columns: 1fr;
  }
  /* stretched by the grid, so the label gets the width instead of the padding */
  .row :global(.btn) {
    padding-inline: 8px;
  }
  .last-btn {
    display: contents;
  }
  .title.desk {
    display: none;
  }
  .jump {
    display: flex;
    gap: 8px;
    align-items: center;
  }
  .jump span {
    width: 58px;
    font-size: var(--fs-sm);
    font-weight: 700;
    color: var(--c-muted);
  }
  .jump button {
    flex: 1;
    height: 48px;
    border: 2px solid var(--c-ink);
    border-radius: 24px;
    background: var(--c-white);
    font-size: 1rem;
    font-weight: 800;
    cursor: pointer;
  }
  .title {
    font-size: var(--fs-md);
    font-weight: 800;
  }
  .title.big {
    font-size: 1.375rem;
    font-weight: 900;
    font-stretch: var(--wdth-title);
  }
  .title-row .side {
    margin-left: auto;
  }
  .link {
    border: 0;
    background: none;
    font-size: var(--fs-sm);
    font-weight: 700;
    text-decoration: underline;
    cursor: pointer;
  }
  .note {
    font-size: var(--fs-sm);
    line-height: 1.45;
    color: var(--c-text-2);
  }
  .info {
    padding: 10px 16px;
    border-radius: var(--r-tile);
    background: var(--c-white);
    font-size: 0.875rem;
    font-weight: 700;
    line-height: 1.4;
  }
  .msg {
    display: flex;
    align-items: center;
    gap: 10px;
    font-size: var(--fs-lg);
  }
  .dot {
    flex: none;
    width: 12px;
    height: 12px;
    border-radius: 50%;
    background: var(--c-tomato);
    box-shadow: 0 0 0 2px var(--c-ink);
  }
  .games {
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    gap: 8px;
  }
  .game {
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 2px;
    height: 64px;
    border: var(--bw) solid var(--c-ink);
    border-radius: var(--r-tile);
    background: var(--c-white);
    cursor: pointer;
  }
  .game.on {
    background: var(--c-you);
    box-shadow: var(--sh-pop);
  }
  .gname {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    font-size: var(--fs-lg);
    font-weight: 900;
  }
  .g {
    display: inline-block;
    width: 0.95em;
    height: 0.95em;
  }
  .base {
    font-size: var(--fs-label);
    font-weight: 600;
    color: var(--c-muted);
  }
  .game.on .base {
    color: var(--c-ink);
  }
  .anns {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
  }
  .ann {
    display: inline-flex;
    align-items: center;
    height: 40px;
    padding: 0 14px;
    border: 2px solid var(--c-ink);
    border-radius: 20px;
    background: var(--c-white);
    font-size: var(--fs-sm);
    font-weight: 800;
    cursor: pointer;
  }
  .ann.on {
    background: var(--c-ink);
    color: var(--c-white);
  }
  .ann.off,
  .ann.static:not(.on) {
    border-style: dashed;
    border-color: var(--c-disabled);
    background: transparent;
    color: var(--c-muted);
    font-weight: 700;
    cursor: default;
  }
  .ann.static {
    cursor: default;
  }
  .ann:has(:focus-visible) {
    outline: 3px solid var(--c-cobalt);
    outline-offset: 4px;
  }
  .value {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: var(--sp-3);
    padding: 10px 14px;
    border: 2px solid var(--c-ink);
    border-radius: var(--r-field);
    background: var(--c-white);
    font-size: 0.875rem;
    font-weight: 600;
  }
  .value strong {
    font-size: 1.125rem;
    font-weight: 900;
    white-space: nowrap;
  }
  .value small {
    font-size: var(--fs-xs);
    font-weight: 700;
    color: var(--suit-pik);
  }
  .value small.bad {
    color: var(--c-error);
  }

  /* desktop side panel: display heading, then full-width actions with the main one on top */
  @media (min-width: 1024px) {
    .panel-body {
      gap: var(--panel-gap, 14px);
    }
    .row,
    .row.narrow,
    .row.re {
      grid-template-columns: 1fr;
    }
    .row > :global(:last-child) {
      order: -1;
    }
    .last-btn {
      display: none;
    }
    .title,
    .msg strong {
      font-size: 1.375rem;
      font-weight: 900;
      font-stretch: var(--wdth-title);
      line-height: 1.15;
    }
    .title.desk {
      display: block;
    }
    .msg {
      align-items: flex-start;
    }
    .dot {
      margin-top: 0.45em;
    }
    .note {
      font-size: var(--fs-md);
    }
    .info {
      padding: 0;
      font-size: var(--fs-md);
      font-weight: 500;
      line-height: 1.5;
    }
    .info b {
      font-weight: 900;
    }
    .jump button {
      flex: none;
      width: 46px;
      height: 46px;
      border-radius: 50%;
    }
    .jump span {
      flex: 1;
    }
  }
</style>
