<script lang="ts">
  import { links, type TableTab } from '../../lib/routes';
  import type { Card } from '@skat/engine';
  import { onDestroy, untrack } from 'svelte';
  import { fly } from 'svelte/transition';
  import type { Me } from '../../lib/api';
  import { motion, trickShownMs } from '../../lib/cardMotion';
  import { logout } from '../../lib/session';
  import { settings } from '../../lib/settings.svelte';
  import { turnChime } from '../../lib/sound';
  import { initial, TONE_TEXT, TONE_VAR } from '../../lib/seats';
  import { socket } from '../../lib/socket.svelte';
  import { listNames } from '../../lib/format';
  import { CopyFeedback } from '../../lib/toast.svelte';
  import { m } from '../../paraglide/messages.js';
  import ProfileMenu from '../../components/shell/ProfileMenu.svelte';
  import Dialog from '../../components/ui/Dialog.svelte';
  import Disc from '../../components/ui/Disc.svelte';
  import PlayingCard from '../../components/cards/PlayingCard.svelte';
  import CardZoom from '../../components/cards/CardZoom.svelte';
  import ActionPanel from './ActionPanel.svelte';
  import ArchiveDialog from './ArchiveDialog.svelte';
  import Hand from './Hand.svelte';
  import PlayButton from './PlayButton.svelte';
  import Evaluation from './Evaluation.svelte';
  import ScoreSheet from './ScoreSheet.svelte';
  import ScoreSheetCard from './ScoreSheetCard.svelte';
  import PhaseSteps from './PhaseSteps.svelte';
  import PlayerCard from './PlayerCard.svelte';
  import PreStart from './PreStart.svelte';
  import TableMenu from './TableMenu.svelte';
  import { phaseLabel, tableModel } from './model';
  import Seat from './Seat.svelte';
  import Settlement from './Settlement.svelte';
  import SitOut from './SitOut.svelte';
  import TableCenter from './TableCenter.svelte';

  let {
    me,
    tableId,
    view,
    handNo,
    playerId,
    invite,
  }: {
    me: Me;
    tableId: number;
    view: TableTab;
    handNo: number | null;
    playerId: number | null;
    invite: string | null;
  } = $props();

  // the invitation only matters for the first join; switching tabs drops it from the link
  $effect(() =>
    socket.join(
      tableId,
      untrack(() => invite ?? undefined),
    ),
  );
  onDestroy(() => socket.close());

  const model = $derived(socket.table ? tableModel(socket.table, me) : null);
  const t = $derived(model?.t);
  const h = $derived(model?.h ?? null);

  let discard = $state<Card[]>([]);
  let pressed = $state(false);
  let selected = $state<Card | null>(null);
  $effect(() => {
    if (h?.phase !== 'declaring') {
      discard = [];
      pressed = false;
    }
  });

  // chime once each time the turn comes to you
  let wasMyTurn = false;
  $effect(() => {
    const mine = !!model?.myTurn;
    if (mine && !wasMyTurn && settings.turnSound) turnChime();
    wasMyTurn = mine;
  });

  let now = $state(Date.now());
  $effect(() => {
    if (!t?.redealAt) return;
    const i = setInterval(() => (now = Date.now()), 500);
    return () => clearInterval(i);
  });
  const redealIn = $derived(t?.redealAt ? Math.max(0, Math.ceil((t.redealAt - now) / 1000)) : null);
  const offlineNames = $derived(t && model ? listNames(t.waitingFor.map(model.nameOf)) : '');

  const link = new CopyFeedback();
  const shareLink = () => link.copy(`${location.origin}${location.pathname}${links.table(tableId, t?.inviteCode)}`);

  let lastOpen = $state(false);
  const winnerSeat = $derived(h && h.trick.length === 0 && h.lastTrick ? h.lastTrick.winner : null);
  const phases = $derived(
    h?.game?.kind === 'ramsch'
      ? (['bidding', 'playing', 'done'] as const)
      : (['bidding', 'skat', 'declaring', 'playing', 'done'] as const),
  );
  const pressing = $derived(
    !!model && h?.phase === 'declaring' && h.skatTaken === true && h.declarer === model.you && !pressed,
  );
  // your own declaration: the side column and the phone sheet need the room
  const announcing = $derived(!!model && h?.phase === 'declaring' && model.myTurn && !pressing);
  const stepNow = $derived(pressing ? 'skat' : h?.phase);
  const subtitle = $derived.by(() => {
    if (!model) return '';
    if (!h) return m.wr_present({ n: model.t.members.length, seats: model.capacity });
    return m.table_game_no({ n: model.gameNo });
  });
  const kontraTone = $derived(model && h?.kontra != null ? model.seatToneOf(h.kontra) : undefined);
  // before the game is announced the declarer's chip says so, in their yellow
  const declaringYou = $derived(
    !!model && !!h && h.declarer === model.you && (h.phase === 'skat' || h.phase === 'declaring'),
  );
  const meLine = $derived.by(() => {
    if (!model || !h || model.you === null) return '';
    if (declaringYou && !announcing)
      return h.phase === 'skat' ? m.table_you_play_bid({ bid: h.bid }) : m.table_you_play();
    return m.seat_you();
  });
  let menuOpen = $state(false);
  let rulesOpen = $state(false);
  let leaveOpen = $state(false);
  let archiveOpen = $state(false);

  // the last trick plays out on the table before the result replaces it
  let holding = $state(false);
  let holdTimer: ReturnType<typeof setTimeout> | undefined;
  let prevPhase: string | undefined;
  $effect(() => {
    const p = h?.phase;
    if (p === 'done' && prevPhase === 'playing') {
      holding = true;
      clearTimeout(holdTimer);
      holdTimer = setTimeout(() => (holding = false), trickShownMs());
    } else if (p !== 'done') holding = false;
    prevPhase = p;
  });
  onDestroy(() => clearTimeout(holdTimer));
  const settling = $derived(h?.phase === 'done' && !!t?.lastResult && !holding);
  // after Nächstes Spiel: announce the new hand and move focus to the table
  let awaitingNext = $state(false);
  let announce = $state('');
  let stage = $state<HTMLElement>();
  $effect(() => {
    if (!awaitingNext || !model || !h || h.phase === 'done') return;
    awaitingNext = false;
    announce = `${m.table_game_no({ n: model.gameNo })} · ${phaseLabel(h.phase)}`;
    stage?.focus();
  });
  // "Bockrunde 3/3": a Bockrunde is one hand per member dealt in, and rounds queue up
  const bockLine = $derived.by(() => {
    if (!model || !t?.currentBock) return null;
    const n = t.players.length + model.sittingOut.length;
    if (!n) return m.table_bock_round();
    return `${m.table_bock_round()} ${n - ((t.bockRemaining - 1) % n)}/${n}`;
  });
</script>

{#snippet trickCards()}
  {#if h?.lastTrick}
    <CardZoom>
      <div class="last">
        {#each h.lastTrick.cards as c (c.card)}
          {@const tone = model!.seatToneOf(c.seat)}
          <span>
            <PlayingCard card={c.card} size="sm" />
            <b style="background:{TONE_VAR[tone]}; color:{TONE_TEXT[tone]}">
              {initial(model!.nameOf(model!.seatUser(c.seat)))}
            </b>
          </span>
        {/each}
      </div>
    </CardZoom>
  {/if}
{/snippet}

{#if !model || !t}
  <div class="connecting on-table">
    <span class="spinner" aria-hidden="true"></span>
    <p>{m.table_connecting()}</p>
  </div>
{:else if view === 'sheet' || (view === 'table' && t.archived)}
  <ScoreSheet {model} {handNo} oninvite={shareLink} copied={link.copied} />
{:else if view === 'evaluation'}
  <Evaluation {model} />
{:else}
  <div class="screen on-table" class:playing={h?.phase === 'playing' || holding} class:announcing class:settling>
    <header class="bar">
      <div class="lead">
        <a class="back" href={links.lobby} aria-label={m.tm_back()}>
          <span aria-hidden="true" class="phone-only">‹</span><span class="desk-only">{m.nav_back_tables()}</span>
        </a>
        <div class="titles">
          <strong>{t.name}</strong>
          <span>{subtitle}</span>
        </div>
      </div>
      <span class="steps">
        {#if h}<PhaseSteps {phases} now={stepNow} label={phaseLabel} />{/if}
      </span>
      <span class="menu-desk">
        <ProfileMenu {me} onLogout={logout}>
          {#snippet head()}
            <span class="label">{t.name}</span>
            <a class="item" role="menuitem" href={links.evaluation(t.id)}>
              {m.tm_evaluation()}<span aria-hidden="true" class="chev">›</span>
            </a>
            <button class="item" role="menuitem" aria-haspopup="dialog" onclick={() => (rulesOpen = true)}>
              {m.wr_rules()}<span aria-hidden="true" class="chev">›</span>
            </button>
            {#if model.isHost && !model.running && !model.training}
              <button class="item" role="menuitem" aria-haspopup="dialog" onclick={() => (archiveOpen = true)}>
                {m.tm_archive()}
              </button>
            {/if}
            <button class="item" role="menuitem" aria-haspopup="dialog" onclick={() => (leaveOpen = true)}>
              {model.training ? m.tm_training_end() : m.tm_leave()}
            </button>
          {/snippet}
        </ProfileMenu>
      </span>
      <button class="menu-phone" aria-label={m.tm_label()} aria-haspopup="menu" onclick={() => (menuOpen = true)}>
        <svg width="20" height="20" viewBox="0 0 20 20" aria-hidden="true">
          <path d="M3 5h14M3 10h14M3 15h14" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" />
        </svg>
      </button>
    </header>
    <TableMenu {model} bind:open={menuOpen} bind:rulesOpen bind:leaveOpen onLastTrick={() => (lastOpen = true)} />
    <ArchiveDialog bind:open={archiveOpen} />

    {#if !h}
      <PreStart {model} oninvite={shareLink} copied={link.copied} />
    {:else if settling}
      <Settlement {model} onnext={() => (awaitingNext = true)} />
    {:else}
      {#if t.waitingFor.length}
        <div class="banner" role="status" transition:fly={{ y: -10, duration: motion(220) }}>
          {m.table_offline({ names: offlineNames, count: t.waitingFor.length })}
          {#if redealIn !== null}
            {m.table_redeal_in({ names: offlineNames, count: t.waitingFor.length, seconds: redealIn })}
          {:else}
            {m.table_too_few()}
          {/if}
        </div>
      {/if}

      <section class="stage" aria-label={m.table_stage_label()} tabindex="-1" bind:this={stage}>
        <div class="ring">
          <div class="seat-l"><Seat {model} seat={model.seatAt(1)} winner={winnerSeat === model.seatAt(1)} /></div>
          {#if model.sittingOut.length}<div class="sitout"><SitOut {model} /></div>{/if}
          <div class="seat-r"><Seat {model} seat={model.seatAt(2)} winner={winnerSeat === model.seatAt(2)} /></div>
          <div class="center">
            {#if model.badge}
              <p class="badge">
                <strong>{model.badge}</strong>
                {#if model.kontraText}<span
                    class="chip player"
                    style:--chip-bg={kontraTone && TONE_VAR[kontraTone]}
                    style:--chip-fg={kontraTone && TONE_TEXT[kontraTone]}>
                    {model.kontraText}
                  </span>{/if}
              </p>
            {/if}
            <TableCenter {model} {discard} {announcing} />
          </div>
          {#if model.you !== null}
            <div class="me-chip" class:you={declaringYou}>
              <Disc name={me.displayName} tone="you" size={34} winner={winnerSeat === model.you} />
              <span>{meLine}</span>
            </div>
          {/if}
        </div>
      </section>

      <aside class="side" class:merge={h.phase === 'playing' && !!model.contractLine && !!h.game}>
        {#if model.contractLine && h.game}
          <div class="panel game-card">
            <strong>{model.contractLine}</strong>
            {#if t.currentBock || model.kontraText}
              <div class="chips">
                {#if bockLine}<span class="chip">{bockLine}</span>{/if}
                {#if model.kontraText}<span
                    class="chip player"
                    style:--chip-bg={kontraTone && TONE_VAR[kontraTone]}
                    style:--chip-fg={kontraTone && TONE_TEXT[kontraTone]}>
                    {model.kontraText}
                  </span>{/if}
              </div>
            {/if}
          </div>
        {/if}
        <div class="sheet">
          <ActionPanel {model} bind:discard bind:pressed {selected} />
        </div>
        {#if h.phase === 'playing' && h.lastTrick}
          <div class="panel last-card">
            <div class="row">
              <strong>{m.table_last_trick()}</strong><span>{model.lastTrickLine}</span>
            </div>
            {@render trickCards()}
          </div>
        {/if}
        <div class="mini"><ScoreSheetCard {model} /></div>
      </aside>

      {#if model.you !== null}
        <div class="hand-bar">
          {#if h.canKontra}
            <button
              class="kontra-pill"
              aria-label={m.kontra_say_label()}
              onclick={() => socket.act({ type: 'kontra' })}>
              {m.kontra_say()}
            </button>
          {/if}
          {#key t.handNo + '-' + t.dealer}
            <Hand {model} bind:discard bind:selected pushed={announcing && discard.length === 2} />
          {/key}
          {#if h.phase === 'playing'}
            <div class="hand-play"><PlayButton {model} {selected} /></div>
          {/if}
        </div>
      {/if}
    {/if}
  </div>
{/if}

<p class="sr-only" aria-live="polite">{announce}</p>
<!-- the turn shows as the dashed slot and the enabled actions; screen readers get it said -->
{#if model?.myTurn && view === 'table'}<p class="sr-only" role="status">{m.act_your_turn()}</p>{/if}

{#if model && playerId !== null && view !== 'table'}
  <PlayerCard {model} userId={playerId} back={links.tab(tableId, view, handNo)} />
{/if}

<Dialog bind:open={lastOpen} title={m.table_last_trick()}>
  {#if model?.lastTrickLine}
    <p class="last-note">{model.lastTrickLine}</p>
    {@render trickCards()}
  {/if}
</Dialog>

<style>
  @import '../../styles/breakpoints.css';

  .connecting {
    min-height: 100dvh;
    display: grid;
    place-content: center;
    justify-items: center;
    gap: var(--sp-4);
    background: var(--table);
    color: var(--tableMuted);
    font-weight: 600;
  }
  .spinner {
    width: 2rem;
    height: 2rem;
    border-radius: 50%;
    border: 3px solid var(--felt);
    border-top-color: var(--onTable);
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
    grid-template-rows: auto auto 1fr auto auto;
    grid-template-areas:
      'head'
      'banner'
      'stage'
      'hand'
      'sheet';
    background: var(--table);
    color: var(--onTable);
    --card-focus: var(--onTable);
  }
  .bar {
    grid-area: head;
    display: grid;
    grid-template-columns: var(--tap) minmax(0, 1fr) var(--tap);
    align-items: center;
    gap: 8px;
    padding: calc(env(safe-area-inset-top) + 8px) 16px 8px;
  }
  .lead {
    display: contents;
  }
  .back,
  .menu-phone {
    display: grid;
    place-items: center;
    width: var(--tap);
    height: var(--tap);
    padding: 0;
    border: 0;
    border-radius: 50%;
    background: var(--surface);
    color: var(--ink);
    font-size: 1.375rem;
    font-weight: 900;
    font-family: var(--font-display);
    line-height: 1;
    text-decoration: none;
    cursor: pointer;
  }
  .back .phone-only {
    padding-bottom: 3px;
  }
  .desk-only,
  .steps,
  .menu-desk {
    display: none;
  }
  .titles {
    display: flex;
    flex-direction: column;
    min-width: 0;
    text-align: center;
    line-height: 1.2;
  }
  .titles strong,
  .titles span {
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .titles strong {
    font-size: var(--fs-lg);
    font-weight: 800;
  }
  .titles span {
    font-size: var(--fs-sm);
    font-weight: 500;
    color: var(--tableMuted);
  }
  .banner {
    grid-area: banner;
    margin: 0 16px 6px;
    padding: 8px 14px;
    border: var(--bw) solid var(--line);
    box-shadow: var(--shadow);
    border-radius: var(--r-tile);
    background: var(--surface);
    color: var(--ink);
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
    display: flex;
    flex-direction: column;
    align-items: center;
    padding: 18px 0 10px;
    --circle: min(230px, 60vw);
  }
  .playing .center {
    --circle: min(250px, 66vw);
  }
  .badge {
    display: flex;
    align-items: center;
    gap: 6px;
    z-index: 1;
    margin-bottom: -14px;
    padding: 4px 12px;
    border-radius: var(--r-pill);
    background: var(--surface);
    color: var(--ink);
    font-size: var(--fs-sm);
    font-weight: 800;
  }
  .badge .chip {
    padding: 1px 7px;
    font-size: var(--fs-xs);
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
    background: var(--paper);
    color: var(--ink);
    z-index: var(--z-sheet);
    --card-focus: var(--ink);
  }
  .sheet :global(:focus-visible) {
    outline-color: var(--focus);
  }
  .hand-bar {
    grid-area: hand;
    padding: 0 8px 12px;
    z-index: var(--z-hand);
  }
  .hand-play {
    display: none;
  }
  .stage:focus {
    outline: none;
  }
  .kontra-pill {
    display: block;
    height: var(--tap);
    margin: 0 0 8px 8px;
    padding: 0 16px;
    border: var(--bw) solid var(--line);
    box-shadow: var(--shadow);
    border-radius: calc(22px * var(--radius-scale));
    background: var(--surface);
    color: var(--ink);
    font: inherit;
    font-size: var(--fs-md);
    font-weight: 800;
    cursor: pointer;
  }
  .settling {
    background: var(--paper);
  }
  .settling .bar {
    display: none;
  }
  /* the cream sheet reaches up behind the hand, as one bottom sheet */
  .hand-bar {
    padding-top: 6px;
    border-radius: var(--r-sheet) var(--r-sheet) 0 0;
    background: var(--paper);
    --card-focus: var(--ink);
  }
  .screen:has(.hand-bar) .sheet {
    padding-top: 4px;
    border-radius: 0;
  }
  /* phone declaration: the table steps aside so the whole choice fits above the fold, as in the design */
  /* phone declaration: the game choice needs the room, so only the seats stay on the felt */
  .announcing .center {
    display: none;
  }
  /* the hand stays on the felt above the game choice */
  @media not (--desktop) {
    .screen.announcing .hand-bar {
      background: none;
      --card-focus: var(--onTable);
    }
    .screen.announcing .sheet {
      border-radius: var(--r-sheet) var(--r-sheet) 0 0;
    }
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
    border: var(--bw-thin) solid var(--line);
    border-radius: 50%;
    font-size: var(--fs-label);
    font-weight: 900;
    font-family: var(--font-display);
    color: var(--ink);
  }
  .last-note {
    margin-bottom: var(--sp-4);
    font-size: var(--fs-md);
    font-weight: 600;
  }

  /* ---------- desktop ---------- */
  @media (--desktop) {
    .screen {
      height: 100dvh;
      min-height: 0;
      /* 400–520px panels plus the 28px page margin, which .side keeps as its right padding */
      grid-template-columns: minmax(0, 1fr) clamp(428px, 22vw + 28px, 548px);
      grid-template-rows: 72px auto minmax(0, 1fr) auto;
      grid-template-areas:
        'head head'
        'banner side'
        'stage side'
        'hand hand';
      column-gap: 28px;
      background: var(--paper);
      color: var(--ink);
      --card-focus: var(--ink);
    }
    .screen :global(:focus-visible) {
      outline-color: var(--focus);
    }
    .bar {
      grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr);
      gap: 22px;
      padding: 0 28px;
    }
    .lead {
      display: flex;
      align-items: center;
      gap: 14px;
      min-width: 0;
    }
    .back {
      flex: none;
      width: auto;
      padding: 0 16px 0 12px;
      border: var(--bw) solid var(--line);
      box-shadow: var(--shadow);
      border-radius: calc(22px * var(--radius-scale));
      font-size: 0.875rem;
      font-weight: 800;
      white-space: nowrap;
    }
    .phone-only,
    .menu-phone {
      display: none;
    }
    .desk-only {
      display: inline;
    }
    .steps,
    .menu-desk {
      display: block;
    }
    .menu-desk {
      justify-self: end;
    }
    .titles {
      text-align: left;
    }
    .titles strong {
      font-size: var(--fs-md);
    }
    .titles span {
      color: var(--muted);
    }
    .banner {
      margin: 0 0 0 28px;
    }
    .badge {
      display: none;
    }
    .stage {
      display: grid;
      place-items: center;
      padding: 0 0 32px 28px;
      container-type: size;
    }
    /* the table fills the stage: the seats overhang ~14% on each side, the sit-out chip 24px on top */
    .ring {
      position: relative;
      flex: none;
      display: block;
      width: max(300px, min(66cqw, 88cqh - 32px, 780px));
      aspect-ratio: 1;
      padding: 0;
      container-type: inline-size;
    }
    .center {
      position: absolute;
      inset: 0;
      padding: 0;
      --circle: 100%;
      --circle-bg: var(--table);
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
      --seat-disc: clamp(72px, 20cqw, 150px);
      --seat-name: clamp(0.875rem, 3cqw, 1.375rem);
      --seat-label-bg: var(--paper);
      --seat-line: var(--ink);
    }
    /* centred just outside the circle, whatever the name's width */
    .seat-l {
      left: -3.5%;
      transform: translateX(-50%);
    }
    .seat-r {
      right: -3.5%;
      transform: translateX(50%);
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
      --out-bg: var(--paper);
      --out-edge: var(--muted);
      --out-text: var(--muted);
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
      border: var(--bw) solid var(--line);
      box-shadow: var(--shadow);
      border-radius: calc(24px * var(--radius-scale));
      background: var(--surface);
      color: var(--ink);
      font-size: 0.875rem;
      font-weight: 800;
      white-space: nowrap;
    }
    .me-chip.you {
      background: var(--you);
      color: var(--onAccent);
      font-size: 0.9375rem;
      font-weight: 900;
    }
    .me-chip.you :global(.disc.you) {
      background: var(--ink);
      color: var(--you);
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
    .announcing .center {
      display: grid;
    }
    .screen .side.merge .sheet {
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
    .game-card strong {
      font-size: var(--fs-2xl);
      font-weight: 900;
      font-family: var(--font-display);
      font-stretch: var(--wdth-title);
      line-height: 1.1;
    }
    .chips {
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
    }
    .sheet,
    .screen:has(.hand-bar) .sheet {
      padding: 20px;
      border: var(--bw) solid var(--line);
      box-shadow: var(--shadow);
      border-radius: var(--r-card);
      background: var(--surface);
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
      font-family: var(--font-display);
    }
    .row span {
      font-size: var(--fs-sm);
      font-weight: 600;
      color: var(--muted);
    }
    .mini {
      display: block;
    }
    .hand-bar {
      display: flex;
      align-items: flex-start;
      gap: 24px;
      min-height: 180px;
      padding: 0 28px 18px;
      border-top: var(--bw) solid var(--line);
      border-radius: 0;
      background: var(--surface);
    }
    .settling .bar {
      display: grid;
    }
    .kontra-pill {
      position: absolute;
      left: 28px;
      bottom: calc(100% + 12px);
      margin: 0;
    }
    .hand-bar {
      position: relative;
    }
    /* label and button take only their width, so a full hand of 10 cards fits between them */
    .hand-bar > :global(.hand) {
      flex: 1;
      min-width: 0;
    }
    .hand-play {
      align-self: center;
      display: flex;
      flex: none;
    }
  }
</style>
