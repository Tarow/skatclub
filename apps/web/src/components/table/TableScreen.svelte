<script lang="ts">
  import type { Card } from '@skat/engine';
  import { onDestroy } from 'svelte';
  import { fly } from 'svelte/transition';
  import type { Me } from '../../lib/api';
  import { motion } from '../../lib/cardMotion';
  import { initial, TONE_VAR } from '../../lib/seats';
  import { socket } from '../../lib/socket.svelte';
  import { listNames } from '../../lib/i18n.svelte';
  import { copyText } from '../../lib/toast.svelte';
  import { m as msg } from '../../paraglide/messages.js';
  import Brand from '../Brand.svelte';
  import Dialog from '../Dialog.svelte';
  import Disc from '../Disc.svelte';
  import PlayingCard from '../PlayingCard.svelte';
  import ActionPanel from './ActionPanel.svelte';
  import Hand from './Hand.svelte';
  import Liste from './Liste.svelte';
  import { phaseLabel, tableModel } from './model';
  import Seat from './Seat.svelte';
  import Settlement from './Settlement.svelte';
  import SitOut from './SitOut.svelte';
  import TableCenter from './TableCenter.svelte';
  import WaitingRoom from './WaitingRoom.svelte';

  let { me, tableId, view, handNo }: { me: Me; tableId: number; view: 'table' | 'liste'; handNo: number | null } =
    $props();

  $effect(() => socket.join(tableId));
  onDestroy(() => socket.close());

  const m = $derived(socket.table ? tableModel(socket.table, me) : null);
  const t = $derived(m?.t);
  const h = $derived(m?.h ?? null);

  let discard = $state<Card[]>([]);
  let pressed = $state(false);
  let selected = $state<Card | null>(null);
  $effect(() => {
    if (h?.phase !== 'declaring') {
      discard = [];
      pressed = false;
    }
  });

  let now = $state(Date.now());
  $effect(() => {
    if (!t?.redealAt) return;
    const i = setInterval(() => (now = Date.now()), 500);
    return () => clearInterval(i);
  });
  const redealIn = $derived(t?.redealAt ? Math.max(0, Math.ceil((t.redealAt - now) / 1000)) : null);
  const offlineNames = $derived(t && m ? listNames(t.waitingFor.map(m.nameOf)) : '');

  let copied = $state(false);
  async function invite() {
    if (!(await copyText(`${location.origin}${location.pathname}#/table/${tableId}`))) return;
    copied = true;
    setTimeout(() => (copied = false), 1800);
  }

  let lastOpen = $state(false);
  const winnerSeat = $derived(h && h.trick.length === 0 && h.lastTrick ? h.lastTrick.winner : null);
  const phases = $derived(
    h?.game?.kind === 'ramsch'
      ? (['bidding', 'playing', 'done'] as const)
      : (['bidding', 'skat', 'declaring', 'playing', 'done'] as const),
  );
  const pressing = $derived(
    !!m && h?.phase === 'declaring' && h.skatTaken === true && h.declarer === m.you && !pressed,
  );
  // your own Ansage: the side column and the phone sheet need the room
  const announcing = $derived(!!m && h?.phase === 'declaring' && m.myTurn && !pressing);
  const stepNow = $derived(pressing ? 'skat' : h?.phase);
  const phaseText = (p: (typeof phases)[number]) =>
    p === 'playing' && h?.phase === 'playing' && m ? msg.table_trick_of({ n: m.trickNo }) : phaseLabel(p);
  const subtitle = $derived(
    h && t && m
      ? [
          msg.table_game_no({ n: m.gameNo }),
          h.phase === 'playing'
            ? msg.table_trick_of({ n: m.trickNo })
            : pressing
              ? msg.table_pressing()
              : phaseLabel(h.phase),
          t.currentBock && 'Bock',
        ]
          .filter(Boolean)
          .join(' · ')
      : '',
  );
</script>

{#snippet trickCards()}
  {#if h?.lastTrick}
    <div class="last">
      {#each h.lastTrick.cards as c (c.card)}
        {@const tone = m!.seatToneOf(c.seat)}
        <span>
          <PlayingCard card={c.card} size="sm" />
          <b style="background:{TONE_VAR[tone]}" class:ink={tone === 'ink'}>
            {initial(m!.nameOf(m!.seatUser(c.seat)))}
          </b>
        </span>
      {/each}
    </div>
  {/if}
{/snippet}

{#if !m || !t}
  <div class="connecting on-cobalt">
    <span class="spinner" aria-hidden="true"></span>
    <p>{msg.table_connecting()}</p>
  </div>
{:else if view === 'liste'}
  <Liste {m} {handNo} oninvite={invite} {copied} />
{:else if !h}
  <WaitingRoom {m} oninvite={invite} {copied} />
{:else}
  <div class="screen on-cobalt" class:playing={h.phase === 'playing'} class:announcing>
    <header class="bar">
      <span class="brand"><Brand /></span>
      <div class="titles">
        <strong>{t.name}</strong>
        <span>{subtitle}</span>
      </div>
      <ol class="phases" aria-label={msg.table_phases_label()}>
        {#each phases as p (p)}
          <li class:now={stepNow === p} aria-current={stepNow === p ? 'step' : undefined}>{phaseText(p)}</li>
        {/each}
      </ol>
      <a class="liste-btn" href="#/table/{t.id}/liste">{msg.table_liste()}</a>
    </header>

    {#if t.waitingFor.length}
      <div class="banner" role="status" transition:fly={{ y: -10, duration: motion(220) }}>
        {msg.table_offline({ names: offlineNames, count: t.waitingFor.length })}
        {#if redealIn !== null}
          {msg.table_redeal_in({ names: offlineNames, count: t.waitingFor.length, seconds: redealIn })}
        {:else}
          {msg.table_too_few()}
        {/if}
      </div>
    {/if}

    {#if m.contractLine}
      <div class="contract">
        <strong>{m.contractLine}</strong>
        {#if h.kontra !== null}
          <span class="chip tomato">{h.re ? 'Kontra · Re' : 'Kontra'}</span>
        {:else}
          <span class="chip">{msg.table_bid_at({ bid: h.bid })}</span>
        {/if}
      </div>
    {:else if h.phase === 'skat' && h.declarer === m.you}
      <div class="contract you">
        <strong>{msg.table_you_play()}</strong><span>{msg.table_won_bidding({ bid: h.bid })}</span>
      </div>
    {/if}

    <section class="stage" aria-label={msg.table_stage_label()}>
      <div class="ring">
        <div class="seat-l"><Seat {m} seat={m.seatAt(1)} winner={winnerSeat === m.seatAt(1)} /></div>
        {#if m.sittingOut.length}<div class="sitout"><SitOut {m} /></div>{/if}
        <div class="seat-r"><Seat {m} seat={m.seatAt(2)} winner={winnerSeat === m.seatAt(2)} /></div>
        <div class="center"><TableCenter {m} {discard} /></div>
        {#if m.you !== null}
          <div class="me-chip" class:turn={m.myTurn}>
            <Disc name={me.displayName} tone="you" size={34} winner={winnerSeat === m.you} />
            <span>
              {#if m.myTurn}{msg.table_me_turn({
                  role: m.roleOf(m.you),
                })}{:else if h.phase === 'playing'}{msg.table_me_tricks({
                  n: h.tricksWon[m.you] ?? 0,
                })}{:else}{msg.table_me_role({ role: m.roleOf(m.you) })}{/if}
            </span>
          </div>
        {/if}
      </div>
    </section>

    <aside class="side" class:merge={h.phase === 'playing' && !!m.contractLine && !!h.game}>
      {#if m.contractLine && h.game}
        <div class="panel game-card">
          <span class="kicker">{msg.table_the_game()}</span>
          <strong>{m.contractLine}</strong>
          <div class="chips">
            <span class="chip">{msg.table_bid_at({ bid: h.bid })}</span>
            {#if t.currentBock}<span class="chip">{msg.table_bock_round()}</span>{/if}
            <span class="chip" class:tomato={h.kontra !== null}>
              {h.kontra === null ? msg.table_no_kontra() : h.re ? 'Kontra · Re' : 'Kontra'}
            </span>
          </div>
        </div>
      {/if}
      <div class="sheet">
        <ActionPanel {m} bind:discard bind:pressed {selected} onLastTrick={() => (lastOpen = true)} />
      </div>
      {#if h.phase === 'playing' && h.lastTrick}
        <div class="panel last-card">
          <div class="row">
            <strong>{msg.table_last_trick()}</strong><span>{m.seatName(h.lastTrick.winner)} +{h.lastTrick.points}</span>
          </div>
          {@render trickCards()}
        </div>
      {/if}
      <a class="mini on-cobalt" href="#/table/{t.id}/liste">
        <span class="row">
          <strong>{msg.table_liste()}</strong><span>
            {t.bockRemaining > 0
              ? msg.table_bock_left({ n: t.bockRemaining })
              : msg.table_games_count({ n: t.scores.length })}
          </span>
        </span>
        <span class="totals">
          {#each t.members as x (x.userId)}
            <span><small>{x.userId === me.id ? msg.seat_you() : x.name}</small><b>{t.totals[x.userId] ?? 0}</b></span>
          {/each}
        </span>
      </a>
    </aside>

    {#if m.you !== null}
      <div class="hand-bar">
        <div class="hand-label">
          <strong>{msg.table_your_hand()}</strong>
          <span>{h.phase === 'bidding' ? msg.table_skat_hidden() : msg.table_cards_count({ n: h.hand.length })}</span>
        </div>
        {#key t.handNo + '-' + t.dealer}
          <Hand {m} bind:discard bind:selected />
        {/key}
      </div>
    {/if}

    {#if h.phase === 'done' && t.lastResult}
      <Settlement {m} />
    {/if}
  </div>
{/if}

<Dialog bind:open={lastOpen} title={msg.table_last_trick()}>
  {#if h?.lastTrick && m}
    <p class="last-note">
      {h.lastTrick.winner === m.you
        ? msg.table_last_trick_you({ points: h.lastTrick.points })
        : msg.table_last_trick_player({ name: m.seatName(h.lastTrick.winner), points: h.lastTrick.points })}
    </p>
    {@render trickCards()}
  {/if}
</Dialog>

<style>
  .connecting {
    min-height: 100dvh;
    display: grid;
    place-content: center;
    justify-items: center;
    gap: var(--sp-4);
    background: var(--c-cobalt);
    color: var(--c-on-cobalt-2);
    font-weight: 600;
  }
  .spinner {
    width: 2rem;
    height: 2rem;
    border-radius: 50%;
    border: 3px solid var(--c-table);
    border-top-color: var(--c-you);
    animation: spin 0.9s linear infinite;
  }
  @keyframes spin {
    to {
      transform: rotate(360deg);
    }
  }

  /* ---------- phone (default) ---------- */
  .screen {
    min-height: 100dvh;
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    grid-template-rows: auto auto auto 1fr auto auto;
    grid-template-areas:
      'head'
      'banner'
      'contract'
      'stage'
      'hand'
      'sheet';
    background: var(--c-cobalt);
    color: var(--c-on-cobalt);
    --card-focus: var(--c-white);
  }
  .bar {
    grid-area: head;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--sp-3);
    padding: calc(env(safe-area-inset-top) + 8px) 16px 8px;
  }
  .brand,
  .phases {
    display: none;
  }
  .titles {
    display: flex;
    flex-direction: column;
    min-width: 0;
  }
  .titles strong {
    font-size: var(--fs-xl);
    font-weight: 800;
    font-stretch: var(--wdth-title);
    line-height: 1.1;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .titles span {
    font-size: var(--fs-sm);
    color: var(--c-on-cobalt-2);
  }
  .liste-btn {
    flex: none;
    display: grid;
    place-items: center;
    height: var(--tap);
    padding: 0 18px;
    border-radius: 22px;
    background: var(--c-white);
    color: var(--c-ink);
    font-size: var(--fs-md);
    font-weight: 800;
    text-decoration: none;
  }
  .banner {
    grid-area: banner;
    margin: 0 16px 6px;
    padding: 8px 14px;
    border: var(--bw) solid var(--c-ink);
    border-radius: var(--r-tile);
    background: var(--c-tomato);
    color: var(--c-ink);
    font-size: var(--fs-sm);
    font-weight: 700;
  }
  .contract {
    grid-area: contract;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--sp-3);
    margin: 6px 16px 0;
    padding: 8px 8px 8px 16px;
    border-radius: var(--r-tile);
    background: var(--c-white);
    color: var(--c-ink);
  }
  .contract strong {
    font-size: 1rem;
    font-weight: 800;
  }
  .contract.you {
    padding: 10px 16px;
    border: var(--bw) solid var(--c-ink);
    background: var(--c-you);
  }
  .contract.you span {
    font-size: var(--fs-sm);
    font-weight: 700;
  }
  .stage {
    grid-area: stage;
    display: flex;
    flex-direction: column;
    min-height: 0;
  }
  .ring {
    flex: 1;
    display: grid;
    grid-template-columns: 1fr auto 1fr;
    grid-template-rows: auto 1fr;
    grid-template-areas:
      'l o r'
      'c c c';
    align-items: start;
    padding: 14px 24px 8px;
  }
  .seat-l {
    grid-area: l;
    justify-self: start;
  }
  .seat-r {
    grid-area: r;
    justify-self: end;
  }
  .sitout {
    grid-area: o;
    padding-top: 14px;
  }
  .center {
    grid-area: c;
    align-self: center;
    display: grid;
    place-items: center;
    padding: 18px 0 10px;
    --circle: min(230px, 60vw);
  }
  .playing .center {
    --circle: min(250px, 66vw);
  }
  .me-chip {
    display: none;
  }
  .side {
    display: contents;
  }
  .game-card,
  .last-card,
  .mini {
    display: none;
  }
  .sheet {
    grid-area: sheet;
    padding: 16px 16px calc(env(safe-area-inset-bottom) + 12px);
    border-radius: var(--r-sheet) var(--r-sheet) 0 0;
    background: var(--c-cream);
    color: var(--c-ink);
    z-index: var(--z-sheet);
    --card-focus: var(--c-ink);
  }
  .sheet :global(:focus-visible) {
    outline-color: var(--c-cobalt);
  }
  .hand-bar {
    grid-area: hand;
    padding: 0 8px 12px;
    z-index: var(--z-hand);
  }
  .hand-label {
    display: none;
  }
  /* while playing, the cream sheet reaches up behind the hand, as one bottom sheet */
  .playing .hand-bar {
    padding-top: 6px;
    border-radius: var(--r-sheet) var(--r-sheet) 0 0;
    background: var(--c-cream);
    --card-focus: var(--c-ink);
  }
  .playing .sheet {
    border-radius: 0;
  }
  .playing:has(.hand-bar) .sheet {
    padding-top: 4px;
  }
  /* phone Ansage: the table steps aside so the whole choice fits above the fold, as in the design */
  .announcing .stage {
    visibility: hidden;
    max-height: 0;
  }

  .last {
    display: flex;
    gap: 10px;
  }
  .last span {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 6px;
  }
  .last b {
    display: grid;
    place-items: center;
    width: 22px;
    height: 22px;
    border: 2px solid var(--c-ink);
    border-radius: 50%;
    font-size: var(--fs-label);
    font-weight: 900;
    color: var(--c-ink);
  }
  .last b.ink {
    color: var(--c-white);
  }
  .last-note {
    margin-bottom: var(--sp-4);
    font-size: var(--fs-md);
    font-weight: 600;
  }

  /* ---------- desktop ---------- */
  @media (min-width: 1024px) {
    .screen {
      height: 100dvh;
      min-height: 0;
      /* 400px panels plus the 28px page margin, which .side keeps as its right padding */
      grid-template-columns: minmax(0, 1fr) 428px;
      grid-template-rows: 72px auto minmax(0, 1fr) auto;
      grid-template-areas:
        'head head'
        'banner side'
        'stage side'
        'hand hand';
      column-gap: 28px;
      background: var(--c-cream);
      color: var(--c-ink);
      --card-focus: var(--c-ink);
    }
    .screen :global(:focus-visible) {
      outline-color: var(--c-cobalt);
    }
    .bar {
      gap: 22px;
      padding: 0 28px;
    }
    .brand {
      display: block;
    }
    .titles {
      flex-direction: row;
      gap: 0.25em;
    }
    .titles strong {
      font-size: var(--fs-md);
      font-weight: 600;
      font-stretch: 100%;
      color: var(--c-muted);
    }
    .titles strong::after {
      content: ' ·';
    }
    .titles span {
      font-size: var(--fs-md);
      font-weight: 600;
      color: var(--c-muted);
    }
    .phases {
      flex: 1;
      display: flex;
      justify-content: center;
      gap: 6px;
      margin: 0;
      padding: 0;
      list-style: none;
    }
    .phases li {
      padding: 8px 14px;
      border-radius: 18px;
      font-size: 0.875rem;
      font-weight: 700;
      color: var(--c-muted);
    }
    .phases li.now {
      background: var(--c-ink);
      color: var(--c-white);
    }
    .liste-btn {
      border: var(--bw) solid var(--c-ink);
    }
    .banner {
      margin: 0 0 0 28px;
    }
    .contract {
      display: none;
    }
    .stage {
      display: grid;
      place-items: center;
      padding: 0 0 32px 28px;
    }
    .ring {
      position: relative;
      flex: none;
      display: block;
      width: min(430px, 54vh);
      aspect-ratio: 1;
      padding: 0;
    }
    .center {
      position: absolute;
      inset: 0;
      padding: 0;
      --circle: 100%;
      --circle-bg: var(--c-cobalt);
    }
    .playing .center {
      --circle: 100%;
    }
    .seat-l,
    .seat-r {
      position: absolute;
      top: 28%;
      /* above the played cards, so a tilted card never hides a seat's label */
      z-index: 5;
      --seat-disc: 94px;
      --seat-name: 1rem;
      --seat-label-bg: var(--c-cream);
      --seat-line: var(--c-ink);
    }
    .seat-l {
      left: -62px;
    }
    .seat-r {
      right: -62px;
    }
    .sitout {
      position: absolute;
      left: 50%;
      top: -24px;
      z-index: 2;
      padding: 0;
      transform: translateX(-50%);
      --out-dir: row;
      --out-pad: 4px 12px 4px 4px;
      --out-bg: var(--c-cream);
      --out-edge: var(--c-muted);
      --out-text: var(--c-muted);
    }
    .sitout :global(br) {
      display: none;
    }
    .me-chip {
      position: absolute;
      left: 50%;
      bottom: 14px;
      z-index: 4;
      transform: translateX(-50%);
      display: flex;
      align-items: center;
      gap: 8px;
      padding: 5px 14px 5px 5px;
      border: var(--bw) solid var(--c-ink);
      border-radius: 24px;
      background: var(--c-white);
      color: var(--c-ink);
      font-size: 0.875rem;
      font-weight: 800;
      white-space: nowrap;
    }
    .me-chip.turn {
      background: var(--c-you);
      font-weight: 900;
    }
    .side {
      grid-area: side;
      display: flex;
      flex-direction: column;
      gap: 14px;
      min-height: 0;
      overflow: auto;
      padding: 14px 28px 16px 0;
    }
    /* panels keep their height; a shrunken panel let its content spill over the border */
    .side > * {
      flex: none;
    }
    /* while playing, the game and the turn share one panel so the column fits beside the table */
    .side.merge {
      gap: 12px;
      padding-bottom: 12px;
    }
    .side.merge .game-card {
      padding-bottom: 0;
      border-bottom: 0;
      border-radius: var(--r-card) var(--r-card) 0 0;
    }
    .side.merge .last-card {
      gap: 10px;
      padding: 12px 20px 14px;
    }
    .side.merge .mini {
      gap: 6px;
      padding: 14px 20px;
    }
    .announcing .stage {
      visibility: visible;
      max-height: none;
    }
    .announcing .mini {
      display: none;
    }
    .side.merge .sheet {
      margin-top: -12px;
      padding-top: 12px;
      padding-bottom: 18px;
      --panel-gap: 10px;
      border-top: 0;
      border-radius: 0 0 var(--r-card) var(--r-card);
    }
    .game-card {
      display: flex;
      flex-direction: column;
      gap: 8px;
      padding: 18px 20px;
    }
    .kicker {
      font-size: var(--fs-xs);
      font-weight: 700;
      letter-spacing: 0.04em;
      color: var(--c-muted);
    }
    .game-card strong {
      font-size: var(--fs-2xl);
      font-weight: 900;
      font-stretch: var(--wdth-title);
      line-height: 1.1;
    }
    .chips {
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
    }
    .sheet,
    .playing .sheet {
      padding: 20px;
      border: var(--bw) solid var(--c-ink);
      border-radius: var(--r-card);
      background: var(--c-white);
    }
    .last-card {
      display: flex;
      flex-direction: column;
      gap: 12px;
      padding: 16px 20px;
    }
    .row {
      display: flex;
      justify-content: space-between;
      align-items: baseline;
    }
    .row strong {
      font-size: var(--fs-lg);
      font-weight: 900;
    }
    .row span {
      font-size: var(--fs-sm);
      font-weight: 600;
      color: var(--c-muted);
    }
    .mini {
      display: flex;
      flex-direction: column;
      gap: 10px;
      padding: 16px 20px;
      border-radius: var(--r-card);
      background: var(--c-cobalt);
      color: var(--c-white);
      text-decoration: none;
    }
    .mini .row span {
      color: var(--c-on-cobalt-2);
    }
    .mini:focus-visible {
      outline-color: var(--c-cobalt);
    }
    .totals {
      display: grid;
      grid-auto-flow: column;
      grid-auto-columns: 1fr;
      gap: 6px;
      text-align: center;
    }
    .totals span {
      display: flex;
      flex-direction: column;
      min-width: 0;
    }
    .totals small {
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
      font-size: var(--fs-sm);
      font-weight: 700;
    }
    .totals b {
      font-size: 1.375rem;
      font-weight: 900;
    }
    .hand-bar,
    .playing .hand-bar {
      display: flex;
      align-items: flex-start;
      gap: 24px;
      min-height: 180px;
      padding: 0 28px 18px;
      border-top: var(--bw) solid var(--c-ink);
      border-radius: 0;
      background: var(--c-white);
    }
    .hand-label {
      align-self: center;
      display: flex;
      flex: none;
      flex-direction: column;
      gap: 4px;
      width: 150px;
    }
    .hand-label strong {
      font-size: var(--fs-lg);
      font-weight: 900;
    }
    .hand-label span {
      font-size: var(--fs-sm);
      color: var(--c-muted);
    }
  }
</style>
