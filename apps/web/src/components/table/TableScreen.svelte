<script lang="ts">
  import type { Card } from '@skat/engine';
  import { onDestroy } from 'svelte';
  import { fly, fade } from 'svelte/transition';
  import type { Me } from '../../lib/api';
  import { motion } from '../../lib/cardMotion';
  import { socket } from '../../lib/socket.svelte';
  import Avatar from '../Avatar.svelte';
  import Brand from '../Brand.svelte';
  import Button from '../Button.svelte';
  import ActionDock from './ActionDock.svelte';
  import CenterStatus from './CenterStatus.svelte';
  import ContractInfo from './ContractInfo.svelte';
  import Hand from './Hand.svelte';
  import { POSITION, tableModel } from './model';
  import PhaseTrack from './PhaseTrack.svelte';
  import PlayerSeat from './PlayerSeat.svelte';
  import PlayersList from './PlayersList.svelte';
  import ResultOverlay from './ResultOverlay.svelte';
  import ScoreSheet from './ScoreSheet.svelte';
  import TrickArea from './TrickArea.svelte';
  import WaitingRoom from './WaitingRoom.svelte';

  let { me, tableId }: { me: Me; tableId: number } = $props();

  $effect(() => socket.join(tableId));
  onDestroy(() => socket.close());

  const m = $derived(socket.table ? tableModel(socket.table, me) : null);
  const t = $derived(m?.t);
  const h = $derived(m?.h ?? null);

  let discard = $state<Card[]>([]);
  $effect(() => {
    if (h?.phase !== 'declaring') discard = [];
  });

  let now = $state(Date.now());
  $effect(() => {
    if (!t?.redealAt) return;
    const i = setInterval(() => (now = Date.now()), 500);
    return () => clearInterval(i);
  });
  const redealIn = $derived(t?.redealAt ? Math.max(0, Math.ceil((t.redealAt - now) / 1000)) : null);

  let copied = $state(false);
  function invite() {
    navigator.clipboard?.writeText(location.href);
    copied = true;
    setTimeout(() => (copied = false), 1800);
  }

  let railOpen = $state(false);
  let tab = $state<'score' | 'people'>('score');
</script>

{#if !m || !t}
  <div class="connecting">
    <span class="spinner" aria-hidden="true"></span>
    <p>Verbinde mit dem Tisch …</p>
  </div>
{:else}
  <div class="screen">
    <header class="bar">
      <Brand />
      <a class="back" href="#/">Tische</a>
      <div class="title">
        <h1>{t.name}</h1>
        {#if t.currentBock}<span class="chip gold">Bockspiel</span>{/if}
        {#if t.bockRemaining > 0}<span class="chip" title="Ausstehende Bockspiele">Bock noch {t.bockRemaining}</span>{/if}
      </div>
      <div class="tools">
        <Button size="sm" variant="ghost" onclick={invite}>{copied ? 'Link kopiert' : 'Einladen'}</Button>
        <span class="rail-toggle">
          <Button size="sm" variant="secondary" onclick={() => (railOpen = true)} aria-expanded={railOpen}>Liste und Spieler</Button>
        </span>
        <Button size="sm" variant="quiet" onclick={() => socket.send({ type: 'leave' })}>Verlassen</Button>
      </div>
    </header>

    <div class="body">
      <section class="felt" aria-label="Spieltisch">
        {#if t.waitingFor.length}
          <div class="banner" role="status" transition:fly={{ y: -10, duration: motion(220) }}>
            <span class="pulse" aria-hidden="true"></span>
            {t.waitingFor.map(m.nameOf).join(', ')} {t.waitingFor.length > 1 ? 'sind' : 'ist'} offline.
            {#if redealIn !== null}
              Ohne {t.waitingFor.length > 1 ? 'sie' : m.nameOf(t.waitingFor[0])} wird in {redealIn} s neu gegeben.
            {:else}
              Zu wenige am Tisch, das Spiel wartet.
            {/if}
          </div>
        {/if}

        {#if !h}
          <WaitingRoom {m} oninvite={invite} {copied} />
        {:else}
          <div class="stage" class:spectator={m.you === null}>
            <div class="head">
              <PhaseTrack {h} />
              {#if h.phase === 'playing'}<ContractInfo {m} />{/if}
            </div>
            <div class="seat-l"><PlayerSeat {m} seat={m.seatAt(1)} place="left" /></div>
            <div class="seat-r"><PlayerSeat {m} seat={m.seatAt(2)} place="right" /></div>
            <div class="center">
              {#if h.phase === 'playing'}
                <TrickArea {m} />
              {:else if h.phase !== 'done'}
                <CenterStatus {m} />
              {/if}
            </div>

            <div class="dock">
              <ActionDock {m} bind:discard />
              {#if m.myTurn && h.phase === 'playing'}
                <span class="your-turn" in:fade={{ duration: motion(200) }}>Du bist am Zug</span>
              {/if}
            </div>

            <div class="mine">
              {#if m.you !== null}
                {#key t.handNo + '-' + t.dealer}
                  <Hand {m} bind:discard />
                {/key}
                <div class="me">
                  <Avatar name={me.username} id={me.id} size="1.6rem" active={m.myTurn} />
                  <span>{POSITION[m.you]}</span>
                  {#if h.declarer === m.you && h.phase !== 'bidding'}<span class="tag decl">Alleinspieler</span>{/if}
                  {#if h.kontra === m.you}<span class="tag kontra">Kontra</span>{/if}
                  {#if h.re && h.declarer === m.you}<span class="tag kontra">Re</span>{/if}
                  {#if m.lastSay(m.you)}<span class="tag">{m.lastSay(m.you)}</span>{/if}
                  {#if h.phase === 'playing' || h.phase === 'done'}
                    <span class="tag">{h.tricksWon[m.you]} {h.tricksWon[m.you] === 1 ? 'Stich' : 'Stiche'}</span>
                  {/if}
                </div>
              {:else}
                <PlayerSeat {m} seat={m.seatAt(0)} place="bottom" />
                <p class="watching">
                  Du schaust zu{m.myMember?.active ? ' und spielst in einer der nächsten Runden mit.' : ' und machst gerade Pause.'}
                </p>
              {/if}
            </div>
          </div>

          {#if h.phase === 'done' && t.lastResult}
            <ResultOverlay {m} />
          {/if}
        {/if}
      </section>

      {#if railOpen}
        <button class="scrim" aria-label="Seitenleiste schließen" onclick={() => (railOpen = false)} transition:fade={{ duration: motion(200) }}></button>
      {/if}
      <aside class="rail" class:open={railOpen} aria-label="Liste und Spieler">
        <div class="rail-head">
          <div class="tabs" role="tablist">
            <button role="tab" aria-selected={tab === 'score'} class:on={tab === 'score'} onclick={() => (tab = 'score')}>
              Liste <span class="count">{t.scores.length}</span>
            </button>
            <button role="tab" aria-selected={tab === 'people'} class:on={tab === 'people'} onclick={() => (tab = 'people')}>
              Am Tisch <span class="count">{t.members.length}</span>
            </button>
          </div>
          <button class="close" aria-label="Schließen" onclick={() => (railOpen = false)}>
            <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" /></svg>
          </button>
        </div>
        <div class="rail-body">
          {#if tab === 'score'}<ScoreSheet {m} />{:else}<PlayersList {m} />{/if}
        </div>
      </aside>
    </div>
  </div>
{/if}

<style>
  .connecting {
    min-height: 100dvh;
    display: grid;
    place-content: center;
    justify-items: center;
    gap: var(--sp-4);
    color: var(--c-text-2);
  }
  .spinner {
    width: 1.75rem;
    height: 1.75rem;
    border-radius: 50%;
    border: 2px solid var(--c-border-strong);
    border-top-color: var(--c-gold);
    animation: spin 0.9s linear infinite;
  }
  @keyframes spin {
    to {
      transform: rotate(360deg);
    }
  }

  .screen {
    height: 100dvh;
    display: grid;
    grid-template-rows: auto 1fr;
  }
  .bar {
    display: flex;
    align-items: center;
    gap: var(--sp-5);
    height: 3.75rem;
    padding: 0 var(--sp-5);
    border-bottom: 1px solid var(--c-border);
  }
  .back {
    color: var(--c-text-2);
    font-size: var(--fs-sm);
    font-weight: var(--fw-medium);
    text-decoration: none;
    padding-left: var(--sp-5);
    border-left: 1px solid var(--c-border);
  }
  .back::before {
    content: '‹';
    margin-right: 6px;
  }
  .back:hover {
    color: var(--c-text);
  }
  .title {
    display: flex;
    align-items: center;
    gap: var(--sp-2);
    min-width: 0;
    margin-right: auto;
  }
  h1 {
    font-size: var(--fs-lg);
    font-weight: var(--fw-bold);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .chip {
    padding: 3px 10px;
    border-radius: var(--r-pill);
    font-size: var(--fs-xs);
    font-weight: var(--fw-semibold);
    color: var(--c-text-2);
    box-shadow: inset 0 0 0 1px var(--c-border-strong);
    white-space: nowrap;
  }
  .chip.gold {
    background: var(--c-gold);
    color: var(--c-on-gold);
    box-shadow: none;
  }
  .tools {
    display: flex;
    align-items: center;
    gap: var(--sp-2);
  }
  .rail-toggle {
    display: none;
  }

  .body {
    position: relative;
    display: grid;
    grid-template-columns: minmax(0, 1fr) 22.5rem;
    gap: var(--sp-4);
    padding: var(--sp-4);
    min-height: 0;
  }

  .felt {
    position: relative;
    display: grid;
    min-height: 0;
    border-radius: var(--r-xl);
    color: var(--c-on-felt);
    background:
      url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='160' height='160'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='.85' numOctaves='2' stitchTiles='stitch'/%3E%3CfeColorMatrix values='0 0 0 0 1 0 0 0 0 1 0 0 0 0 1 0 0 0 .045 0'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)'/%3E%3C/svg%3E"),
      radial-gradient(85% 70% at 50% 42%, var(--c-felt-700) 0%, var(--c-felt-800) 55%, var(--c-felt-900) 100%);
    box-shadow:
      inset 0 0 0 1px var(--c-felt-line),
      inset 0 0 0 7px var(--c-felt-rim),
      inset 0 0 0 8px rgb(198 166 107 / 0.18),
      inset 0 30px 80px -40px rgb(0 0 0 / 0.5),
      var(--sh-2);
    overflow: hidden;
  }

  .banner {
    position: absolute;
    top: var(--sp-5);
    left: 50%;
    transform: translateX(-50%);
    z-index: var(--z-banner);
    display: flex;
    align-items: center;
    gap: var(--sp-2);
    padding: var(--sp-2) var(--sp-4);
    border-radius: var(--r-pill);
    background: rgb(10 20 16 / 0.82);
    box-shadow: inset 0 0 0 1px var(--c-border-strong);
    font-size: var(--fs-sm);
    white-space: nowrap;
  }
  .pulse {
    width: 7px;
    height: 7px;
    border-radius: 50%;
    background: var(--c-danger);
    animation: blink 1.4s ease-in-out infinite;
  }
  @keyframes blink {
    50% {
      opacity: 0.3;
    }
  }

  .stage {
    display: grid;
    grid-template-columns: minmax(0, 1fr) minmax(16rem, 1.25fr) minmax(0, 1fr);
    grid-template-rows: auto minmax(0, 1fr) auto auto;
    grid-template-areas:
      'l head r'
      'l center r'
      'dock dock dock'
      'mine mine mine';
    gap: var(--sp-3) var(--sp-4);
    padding: var(--sp-6) var(--sp-8) var(--sp-5);
    min-height: 0;
  }
  .head {
    grid-area: head;
    display: grid;
    justify-items: center;
    gap: var(--sp-4);
    align-content: start;
  }
  .seat-l {
    grid-area: l;
  }
  .seat-r {
    grid-area: r;
    justify-self: end;
  }
  .center {
    grid-area: center;
    display: grid;
    place-items: center;
    min-height: 13rem;
  }
  .dock {
    grid-area: dock;
    display: grid;
    justify-items: center;
    align-content: end;
    gap: var(--sp-2);
    min-height: 3rem;
    z-index: var(--z-dock);
  }
  .your-turn {
    padding: 5px 14px;
    border-radius: var(--r-pill);
    background: rgb(198 166 107 / 0.16);
    color: var(--c-gold-strong);
    box-shadow: inset 0 0 0 1px rgb(198 166 107 / 0.4);
    font-size: var(--fs-sm);
    font-weight: var(--fw-bold);
  }
  .mine {
    grid-area: mine;
    min-width: 0;
    display: grid;
    justify-items: center;
    gap: var(--sp-3);
    z-index: var(--z-hand);
  }
  .me {
    margin-top: var(--sp-2);
    display: flex;
    align-items: center;
    gap: var(--sp-2);
    color: var(--c-on-felt-2);
    font-size: var(--fs-sm);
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
  .watching {
    color: var(--c-on-felt-3);
    font-size: var(--fs-sm);
  }

  .rail {
    display: grid;
    grid-template-rows: auto minmax(0, 1fr);
    min-height: 0;
    border-radius: var(--r-xl);
    background: var(--c-surface);
    box-shadow: inset 0 0 0 1px var(--c-border);
    overflow: hidden;
  }
  .rail-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: var(--sp-3) var(--sp-3) var(--sp-2);
  }
  .tabs {
    display: flex;
    gap: 2px;
    padding: 3px;
    border-radius: var(--r-pill);
    background: var(--c-bg-raised);
  }
  .tabs button {
    display: flex;
    align-items: center;
    gap: 6px;
    height: 2rem;
    padding: 0 var(--sp-4);
    border: 0;
    border-radius: var(--r-pill);
    background: transparent;
    color: var(--c-text-2);
    font-size: var(--fs-sm);
    font-weight: var(--fw-semibold);
    cursor: pointer;
    transition:
      background var(--dur-2),
      color var(--dur-2);
  }
  .tabs button.on {
    background: var(--c-surface-3);
    color: var(--c-text);
  }
  .count {
    color: var(--c-text-3);
    font-weight: var(--fw-medium);
  }
  .close {
    display: none;
    place-items: center;
    width: 2rem;
    height: 2rem;
    border: 0;
    border-radius: var(--r-pill);
    background: transparent;
    color: var(--c-text-2);
    cursor: pointer;
  }
  .rail-body {
    min-height: 0;
    overflow: auto;
    padding: 0 var(--sp-3) var(--sp-4);
    display: grid;
    align-content: start;
  }
  .scrim {
    display: none;
  }

  /* laptops and tablets: the list moves into a drawer so the table keeps the space */
  @media (max-width: 1180px) {
    .body {
      grid-template-columns: minmax(0, 1fr);
    }
    .rail-toggle {
      display: contents;
    }
    .rail {
      position: fixed;
      top: 0;
      right: 0;
      bottom: 0;
      z-index: var(--z-drawer);
      width: min(24rem, 92vw);
      border-radius: var(--r-xl) 0 0 var(--r-xl);
      box-shadow:
        inset 0 0 0 1px var(--c-border),
        var(--sh-3);
      transform: translateX(105%);
      transition: transform var(--dur-3) var(--ease-out);
    }
    .rail.open {
      transform: none;
    }
    .close {
      display: grid;
    }
    .scrim {
      display: block;
      position: fixed;
      inset: 0;
      z-index: calc(var(--z-drawer) - 1);
      border: 0;
      background: rgb(6 10 8 / 0.55);
    }
  }

  @media (max-width: 760px) {
    .bar {
      gap: var(--sp-3);
      padding: 0 var(--sp-3);
    }
    .bar :global(.brand .word),
    .back {
      display: none;
    }
    .tools :global(.btn.ghost) {
      display: none;
    }
    .body {
      padding: var(--sp-2);
    }
    .felt {
      border-radius: var(--r-lg);
    }
    .stage {
      grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
      grid-template-rows: auto auto minmax(0, 1fr) auto auto;
      grid-template-areas:
        'head head'
        'l r'
        'center center'
        'dock dock'
        'mine mine';
      padding: var(--sp-4) var(--sp-3) var(--sp-3);
      gap: var(--sp-3) var(--sp-2);
    }
    .center {
      min-height: 9rem;
    }
    .banner {
      white-space: normal;
      width: calc(100% - 2rem);
      border-radius: var(--r-md);
    }
  }
</style>
