<script lang="ts">
  import {
    BASE_VALUE,
    BID_VALUES,
    type Card,
    GRAND_BASE,
    type GameType,
    MIN_BID,
    NULL_VALUE,
    type HandView,
    baseValue,
    gameKey,
    levelsOf,
    matadors,
    nullValue,
    SUITS,
  } from '@skat/engine';
  import { gameName } from '../../lib/deck';
  import { settings } from '../../lib/settings.svelte';
  import { socket } from '../../lib/socket.svelte';
  import { m as msg } from '../../paraglide/messages.js';
  import Button from '../Button.svelte';
  import SuitIcon from '../SuitIcon.svelte';
  import { matadorText, type TableModel } from './model';
  import PlayButton from './PlayButton.svelte';

  let {
    m,
    discard = $bindable(),
    pressed = $bindable(false),
    selected,
  }: { m: TableModel; discard: Card[]; pressed?: boolean; selected: Card | null } = $props();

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
    ...SUITS.map((trump) => ({ game: { kind: 'suit', trump } as const, base: BASE_VALUE[trump] })),
    { game: { kind: 'grand' }, base: GRAND_BASE },
    { game: { kind: 'null' }, base: NULL_VALUE.plain },
  ];
  const same = (x: GameType, y: GameType) => gameKey(x) === gameKey(y);
  const isHand = $derived(h.announcements.hand);
  const needsDiscard = $derived(h.phase === 'declaring' && h.skatTaken === true);
  const nullVal = $derived(nullValue({ hand: isHand, ouvert, schneider: false, schwarz: false }));

  // the lowest value this game can have with the chosen announcements, to compare with the bid
  const preview = $derived.by(() => {
    if (game.kind === 'null') return { text: `Null${isHand ? ' Hand' : ''}${ouvert ? ' Ouvert' : ''}`, value: nullVal };
    if (game.kind === 'ramsch') return null;
    const mat = matadors(h.hand, game);
    const n = Math.abs(mat);
    // announcing Schwarz implies Schneider, Ouvert implies both, as the engine applies them
    const announced = schneider || schwarz || ouvert;
    const ann = { hand: isHand, schneider: announced, schwarz: schwarz || ouvert, ouvert };
    const levels = n + 1 + levelsOf(ann, false, false).length;
    const base = baseValue(game);
    const parts = [
      matadorText(mat),
      msg.act_level({ n: n + 1 }),
      isHand && 'Hand',
      announced && msg.act_announcements(),
    ].filter(Boolean);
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

  function logEntry({ seat, action }: HandView['bidLog'][number]): string {
    if (action.type === 'bid') return `${action.value}`;
    if (action.type === 'hold') return '✓';
    return seat === m.you ? msg.act_log_pass_you() : msg.act_log_pass({ name: m.seatName(seat) });
  }
  const history = $derived(h.bidLog.slice(-3).map(logEntry).join(' · '));
  const actor = $derived(h.toAct === null ? '' : msg.act_turn_of({ name: m.seatName(h.toAct) }));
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
      {m.myMember?.active ? msg.act_watching_next() : msg.act_watching_break()}
    </p>
  {:else if h.canRe && !reDismissed}
    <!-- the seat tag shows the Kontra; this line is for screen readers -->
    <p class="sr-only">{msg.act_kontra_said({ name: m.seatName(h.kontra ?? 0) })}</p>
    <div class="row re">
      <Button size="lg" onclick={() => (reDismissed = true)}>{msg.act_re_skip()}</Button>
      <Button size="lg" variant="you" onclick={() => socket.act({ type: 're' })}>Re!</Button>
    </div>
  {:else if h.phase === 'bidding'}
    {#if !m.myTurn}
      {@render head(actor, false, history)}
    {:else if b.awaiting === 'listener'}
      <!-- the bid disc on the felt says who bid what -->
      <div class="row bid">
        <Button size="lg" onclick={() => socket.act({ type: 'pass' })}>{msg.act_pass()}</Button>
        <Button size="lg" variant="you" onclick={() => socket.act({ type: 'hold' })}>
          {msg.act_hold({ value: b.value })}
        </Button>
      </div>
    {:else if b.step === 3}
      {@render head(msg.act_all_passed(), true)}
      <div class="row bid">
        <Button size="lg" onclick={() => socket.act({ type: 'pass' })}>{msg.act_pass_in()}</Button>
        <Button size="lg" variant="you" onclick={() => socket.act({ type: 'bid', value: MIN_BID })}>
          {msg.act_play_18()}
        </Button>
      </div>
    {:else}
      {#if nextBids.length > 1}
        <div class="jump" role="group" aria-label={msg.act_jump()}>
          <span>{msg.act_jump()}</span>
          {#each nextBids.slice(1) as v (v)}
            <button onclick={() => socket.act({ type: 'bid', value: v })}>{v}</button>
          {/each}
        </div>
      {/if}
      <div class="row bid">
        <Button size="lg" onclick={() => socket.act({ type: 'pass' })}>{msg.act_pass()}</Button>
        <Button size="lg" variant="you" onclick={() => socket.act({ type: 'bid', value: nextBids[0]! })}>
          {msg.act_bid_value({ value: nextBids[0]! })}
        </Button>
      </div>
    {/if}
  {:else if h.phase === 'skat'}
    {#if m.myTurn}
      <strong class="title desk">{msg.act_skat_title()}</strong>
      <div class="row narrow">
        <Button size="lg" onclick={() => socket.act({ type: 'playHand' })}>{msg.act_play_hand()}</Button>
        <Button size="lg" variant="primary" onclick={() => socket.act({ type: 'takeSkat' })}>
          {msg.act_take_skat()}
        </Button>
      </div>
    {:else}
      {@render head(
        msg.act_declarer_deciding({ name: m.seatName(h.declarer ?? 0), bid: h.bid }),
        false,
        msg.act_skat_or_hand(),
      )}
    {/if}
  {:else if h.phase === 'declaring'}
    {#if !m.myTurn}
      {@render head(
        msg.act_declarer_declaring({ name: m.seatName(h.declarer ?? 0) }),
        false,
        msg.table_bid_at({ bid: h.bid }),
      )}
    {:else if needsDiscard && !pressed}
      <!-- the hand shows what is picked and the felt what it is worth -->
      <p class="sr-only" role="status">{msg.act_chosen_of_two({ n: discard.length })}</p>
      <div class="row">
        <Button size="lg" disabled={!discard.length} onclick={() => (discard = [])}>{msg.act_put_back()}</Button>
        <Button size="lg" variant="primary" disabled={discard.length !== 2} onclick={() => (pressed = true)}>
          {msg.act_discard_continue()}
        </Button>
      </div>
    {:else}
      <!-- desktop has the bid on the felt -->
      <div class="title-row">
        <span class="side bid-at">{msg.table_bid_at({ bid: h.bid })}</span>
        {#if needsDiscard}<button class="link" onclick={() => (pressed = false)}>
            {msg.act_change_discard()}
          </button>{/if}
      </div>
      <div class="games" role="radiogroup" aria-label={msg.act_game_type()}>
        {#each options as o (gameKey(o.game))}
          {@const on = same(game, o.game)}
          <button role="radio" aria-checked={on} class="game" class:on onclick={() => (game = o.game)}>
            <span class="gname">
              {#if o.game.kind === 'suit'}<span class="g">
                  <SuitIcon
                    suit={o.game.trump}
                    deck={settings.deckId}
                    size="100%"
                    cut={on ? 'var(--you)' : 'var(--surface)'} />
                </span>{/if}
              {gameName(o.game, settings.deck)}
            </span>
            <span class="base">
              {o.game.kind === 'null' ? nullVal : o.base}
            </span>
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
        <span class="ann static" class:on={isHand}>Hand</span>
        <label class="ann" class:on={ouvert} class:off={game.kind !== 'null' && !isHand}>
          <input
            type="checkbox"
            class="sr-only"
            bind:checked={ouvert}
            disabled={game.kind !== 'null' && !isHand} />Ouvert
        </label>
      </div>
      <!-- the value is on the button; the breakdown only shows when it does not reach the bid -->
      {#if preview && !enough}
        <div class="value">
          <span>{preview.text}</span>
          <strong>{preview.value} <small class:bad={!enough}>{enough ? `≥ ${h.bid} ✓` : `< ${h.bid}`}</small></strong>
        </div>
      {/if}
      <Button size="lg" variant="you" block disabled={!ready} onclick={declare}>
        {msg.act_declare({ game: gameName(game, settings.deck) })}{preview ? ` · ${preview.value}` : ''}
      </Button>
    {/if}
  {:else if h.phase === 'playing'}
    <!-- phone only: desktop has the play button in the hand bar; the last trick is in the Tischmenü (phone)
         or its own panel (desktop), Kontra is a pill above the hand -->
    <div class="play-row"><PlayButton {m} {selected} /></div>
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
    border: var(--bw) solid var(--line);
    box-shadow: var(--shadow);
    border-radius: var(--r-tile);
    background: var(--surface);
    font-size: var(--fs-md);
    font-weight: 900;
    font-family: var(--font-display);
  }
  .side {
    font-size: var(--fs-sm);
    font-weight: 700;
    color: var(--muted);
    text-align: right;
  }
  .row {
    display: grid;
    grid-template-columns: minmax(0, 1fr) minmax(0, 1.6fr);
    gap: 10px;
  }
  .play-row {
    display: grid;
  }
  .row.narrow {
    grid-template-columns: 1fr 1.4fr;
  }
  .row.re {
    grid-template-columns: minmax(0, 1fr) minmax(0, 1.4fr);
  }
  /* stretched by the grid, so the label gets the width instead of the padding */
  .row :global(.btn) {
    padding-inline: 8px;
  }
  .desk {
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
    color: var(--muted);
  }
  .jump button {
    flex: 1;
    height: var(--tap);
    border: var(--bw-thin) solid var(--line);
    border-radius: calc(22px * var(--radius-scale));
    background: var(--surface);
    font-size: 1rem;
    font-weight: 800;
    cursor: pointer;
  }
  .title {
    font-size: var(--fs-md);
    font-weight: 800;
  }
  .link {
    margin-left: auto;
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
    color: var(--muted2);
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
    height: 60px;
    border: var(--bw) solid var(--line);
    box-shadow: var(--shadow);
    border-radius: var(--r-tile);
    background: var(--surface);
    cursor: pointer;
  }
  .game.on {
    background: var(--you);
    color: var(--onAccent);
    box-shadow: var(--sh-pop);
  }
  .gname {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    font-size: var(--fs-lg);
    font-weight: 900;
    font-family: var(--font-display);
  }
  .g {
    display: inline-block;
    width: 0.95em;
    height: 0.95em;
  }
  .base {
    font-size: var(--fs-label);
    font-weight: 600;
    color: var(--muted);
  }
  .game.on .base {
    color: var(--onAccent);
  }
  .anns {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
  }
  .ann {
    display: inline-flex;
    align-items: center;
    height: var(--tap);
    padding: 0 16px;
    border: var(--bw-thin) solid var(--line);
    border-radius: calc(22px * var(--radius-scale));
    background: var(--surface);
    font-size: var(--fs-sm);
    font-weight: 800;
    cursor: pointer;
  }
  .ann.on {
    background: var(--fill);
    color: var(--onFill);
  }
  .ann.off,
  .ann.static:not(.on) {
    border-style: dashed;
    border-color: var(--disabled);
    background: transparent;
    color: var(--muted);
    font-weight: 700;
    cursor: default;
  }
  .ann.static {
    cursor: default;
  }
  .ann:has(:focus-visible) {
    outline: 3px solid var(--focus);
    outline-offset: 4px;
  }
  .value {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: var(--sp-3);
    padding: 10px 14px;
    border: var(--bw-thin) solid var(--line);
    border-radius: var(--r-field);
    background: var(--surface);
    font-size: 0.875rem;
    font-weight: 600;
  }
  .value strong {
    font-size: 1.125rem;
    font-weight: 900;
    font-family: var(--font-display);
    white-space: nowrap;
  }
  .value small {
    font-size: var(--fs-xs);
    font-weight: 700;
    color: var(--pik);
  }
  .value small.bad {
    color: var(--alert);
  }

  /* desktop side panel: display heading, then full-width actions with the main one on top */
  @media (min-width: 1024px) {
    .bid-at {
      display: none;
    }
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
    .play-row {
      display: none;
    }
    .title {
      font-size: 1.375rem;
      font-weight: 900;
      font-family: var(--font-display);
      font-stretch: var(--wdth-title);
      line-height: 1.15;
    }
    .desk {
      display: block;
    }
    .row.bid > :global(:last-child) {
      height: var(--btn-h-main);
    }
    .game {
      height: 64px;
    }
    .note {
      font-size: var(--fs-md);
    }
    .jump button {
      flex: none;
      width: var(--tap);
      height: var(--tap);
      border-radius: 50%;
    }
    .jump span {
      width: auto;
      margin-right: 2px;
    }
  }
</style>
