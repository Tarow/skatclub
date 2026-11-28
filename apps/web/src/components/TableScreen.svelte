<script lang="ts">
  import {
    BID_VALUES,
    type Card,
    type GameType,
    type Seat,
    gameLabel,
    nullValue,
    sortHand,
    SUIT_SYMBOLS,
    SUITS,
  } from '@skat/engine';
  import { onDestroy } from 'svelte';
  import type { Me } from '../lib/api';
  import { socket } from '../lib/socket.svelte';
  import PlayingCard from './PlayingCard.svelte';
  import ScoreSheet from './ScoreSheet.svelte';

  let { me, tableId }: { me: Me; tableId: number } = $props();

  $effect(() => socket.join(tableId));
  onDestroy(() => socket.close());

  const t = $derived(socket.table);
  const h = $derived(t?.hand ?? null);
  const you = $derived(h?.you ?? null);
  const base = $derived<Seat>(you ?? 0);
  const seatAt = (offset: number) => ((base + offset) % 3) as Seat;
  const nameOf = (id: number | undefined) => t?.members.find((m) => m.userId === id)?.name ?? '–';
  const seatName = (s: Seat | null) => (s === null ? '–' : nameOf(t?.players[s]));
  const POS = ['Vorhand', 'Mittelhand', 'Hinterhand'];
  const isHost = $derived(t?.hostId === me.id);
  const myMember = $derived(t?.members.find((m) => m.userId === me.id));
  const activeCount = $derived(t?.members.filter((m) => m.active).length ?? 0);

  const sortedHand = $derived(h ? sortHand(h.hand, h.game ?? undefined) : []);
  const myTurn = $derived(h !== null && you !== null && h.toAct === you);

  // bidding
  const nextBids = $derived(h ? BID_VALUES.filter((v) => v > h.bidding.value).slice(0, 6) : []);
  const lastBidOf = (s: Seat) => {
    const entries = h?.bidLog.filter((b) => b.seat === s) ?? [];
    const last = entries.at(-1);
    if (!last) return '';
    if (last.action.type === 'pass') return 'passe';
    if (last.action.type === 'hold') return 'ja';
    if (last.action.type === 'bid') return String(last.action.value);
    return '';
  };

  // declaring
  let discard = $state<Card[]>([]);
  let game = $state<GameType>({ kind: 'grand' });
  let schneider = $state(false);
  let schwarz = $state(false);
  let ouvert = $state(false);
  $effect(() => {
    if (h?.phase !== 'declaring') {
      discard = [];
      schneider = schwarz = ouvert = false;
    }
  });
  const declareOptions: { label: string; game: GameType; symbol?: string }[] = [
    ...SUITS.map((s) => ({ label: gameLabel({ kind: 'suit', trump: s }), game: { kind: 'suit', trump: s } as GameType, symbol: SUIT_SYMBOLS[s] })),
    { label: 'Grand', game: { kind: 'grand' } },
    { label: 'Null', game: { kind: 'null' } },
  ];
  const sameGame = (a: GameType, b: GameType) => JSON.stringify(a) === JSON.stringify(b);
  const needsDiscard = $derived(h?.phase === 'declaring' && h.skatTaken === true);
  const nullTooLow = $derived(
    !!h && game.kind === 'null' && nullValue({ hand: !h.skatTaken, ouvert, schneider: false, schwarz: false }) < h.bid,
  );
  const canDeclare = $derived(!!h && (!needsDiscard || discard.length === 2) && !nullTooLow);

  function clickCard(c: Card) {
    if (!h) return;
    if (needsDiscard && myTurn) {
      discard = discard.includes(c) ? discard.filter((x) => x !== c) : discard.length < 2 ? [...discard, c] : discard;
    } else if (h.legal.includes(c)) {
      socket.act({ type: 'play', card: c });
    }
  }

  function declare() {
    socket.act({
      type: 'declare',
      game,
      discard: needsDiscard ? discard : undefined,
      schneider: game.kind !== 'null' && schneider,
      schwarz: game.kind !== 'null' && schwarz,
      ouvert,
    });
  }

  const gameText = $derived.by(() => {
    if (!h?.game) return '';
    if (h.game.kind === 'ramsch') return 'Ramsch';
    const a = h.announcements;
    return [
      gameLabel(h.game),
      a.hand && 'Hand',
      a.ouvert ? 'Ouvert' : a.schwarz ? 'Schwarz angesagt' : a.schneider && 'Schneider angesagt',
    ]
      .filter(Boolean)
      .join(' ');
  });

  // a finished trick stays visible until the next card is played
  const shownTrick = $derived(h ? (h.trick.length ? h.trick : h.phase === 'playing' ? (h.lastTrick?.cards ?? []) : []) : []);
  const trickIsOld = $derived(!!h && h.trick.length === 0 && shownTrick.length > 0);
  const posOf = (s: Seat) => (s === seatAt(0) ? 'bottom' : s === seatAt(1) ? 'left' : 'right');

  const lastSummary = $derived(t?.scores.at(-1)?.summary ?? '');
  const result = $derived(t?.lastResult?.result ?? null);
  const myDelta = $derived(t && t.lastResult ? t.scores.at(-1)?.deltas[me.id] : undefined);

  function copyLink() {
    navigator.clipboard?.writeText(location.href);
  }
</script>

{#if !t}
  <div class="loading">Verbinde mit dem Tisch …</div>
{:else}
  <header>
    <a class="back" href="#/">Lobby</a>
    <h1>{t.name}</h1>
    {#if t.currentBock}<span class="bockflag">Bockspiel</span>{/if}
    {#if t.bockRemaining > 0}
      <span class="bockleft" title="Noch ausstehende Bockspiele">Bock: noch {t.bockRemaining}</span>
    {/if}
    {#if t.status === 'paused'}<span class="paused">Pausiert, ein Spieler ist offline</span>{/if}
    <button class="quiet" onclick={copyLink}>Link kopieren</button>
    <button class="quiet" onclick={() => socket.send({ type: 'leave' })}>Tisch verlassen</button>
  </header>

  <div class="layout">
    <section class="felt" aria-label="Spieltisch">
      {#if !h}
        <div class="waiting">
          <h2>Warten auf Spieler</h2>
          <p>{activeCount} von mindestens 3 Spielern bereit. Teile den Link, damit andere dazukommen.</p>
          {#if isHost}
            <button onclick={() => socket.send({ type: 'start' })} disabled={activeCount < 3}>Spiel starten</button>
          {:else}
            <p>Der Gastgeber {nameOf(t.hostId)} startet das Spiel.</p>
          {/if}
        </div>
      {:else}
        {#each [1, 2] as off (off)}
          {@const s = seatAt(off)}
          <div class="seat {off === 1 ? 'left' : 'right'}" class:turn={h.toAct === s && h.phase !== 'done'}>
            <div class="who">
              <strong>{seatName(s)}</strong>
              <span>{POS[s]}{h.declarer === s ? ', Alleinspieler' : ''}{h.kontra === s ? ', Kontra' : ''}</span>
            </div>
            {#if h.phase === 'bidding'}<span class="say">{lastBidOf(s)}</span>{/if}
            <div class="backs">
              {#if h.ouvert && h.declarer === s}
                {#each sortHand(h.ouvert, h.game ?? undefined) as c (c)}<PlayingCard card={c} small />{/each}
              {:else}
                {#each Array(h.handCounts[s]) as _, i (i)}<PlayingCard small />{/each}
              {/if}
            </div>
            {#if h.phase === 'playing' || h.phase === 'done'}<span class="tricks">{h.tricksWon[s]} Stiche</span>{/if}
          </div>
        {/each}

        <div class="center">
          {#if h.phase === 'done' && result}
            <div class="result" data-testid="result">
              <h2>{lastSummary}</h2>
              {#if result.kind === 'game' && result.game.kind === 'null'}
                <p>{result.won ? 'Kein einziger Stich, gewonnen.' : `Stich bekommen in Runde ${result.tricksPlayed}, verloren.`}</p>
              {:else if result.kind === 'game'}
                <p>
                  {result.won ? 'Gewonnen' : 'Verloren'} mit {result.declarerPoints} zu {result.defenderPoints} Augen.
                  {result.matadors > 0 ? 'Mit' : 'Ohne'} {Math.abs(result.matadors)}, {result.multiplier}-fach{result.overbid ? ', überreizt' : ''}.
                </p>
              {:else if result.kind === 'ramsch'}
                <p>Augen: {result.points.map((p, i) => `${seatName(i as Seat)} ${p}`).join(', ')}</p>
              {:else}
                <p>Alle haben gepasst. Es wird neu gegeben.</p>
              {/if}
              {#if myDelta}<p class="delta">Für dich: {myDelta}</p>{/if}
              {#if h.reveal}
                <div class="skatreveal">
                  <span>Skat</span>
                  {#each h.reveal.skat as c (c)}<PlayingCard card={c} small />{/each}
                  {#if h.reveal.discarded}
                    <span>gedrückt</span>
                    {#each h.reveal.discarded as c (c)}<PlayingCard card={c} small />{/each}
                  {/if}
                </div>
              {/if}
              {#if myMember}
                <button onclick={() => socket.send({ type: 'nextHand' })}>Nächstes Spiel geben</button>
              {/if}
            </div>
          {:else if h.phase === 'playing'}
            <div class="contract">
              {gameText}{#if h.declarer !== null}, {seatName(h.declarer)} spielt{/if}{h.bid ? `, gereizt bis ${h.bid}` : ''}
              {#if h.kontra !== null}<span class="k">{h.re ? 'Re' : 'Kontra'}</span>{/if}
            </div>
            <div class="trick" class:old={trickIsOld} aria-label="Stich">
              {#each shownTrick as tc (tc.card)}
                <div class="tc {posOf(tc.seat)}"><PlayingCard card={tc.card} /></div>
              {/each}
            </div>
          {:else}
            <div class="contract">
              {#if h.phase === 'bidding'}
                Reizen{h.bidding.value ? `: ${h.bidding.value}` : ''}, {seatName(h.toAct)} ist dran
              {:else}
                {seatName(h.declarer)} spielt für {h.bid}{h.phase === 'declaring' ? ' und sagt an …' : ' und entscheidet über den Skat …'}
              {/if}
            </div>
          {/if}
        </div>

        <div class="me" class:turn={myTurn && h.phase !== 'done'}>
          <div class="controls">
            {#if you === null}
              <p class="spectating">
                Du schaust zu. {t.players.includes(me.id) ? '' : myMember?.active ? 'Du bist in einem der nächsten Spiele dabei.' : 'Du machst gerade Pause.'}
              </p>
            {:else}
              <div class="who">
                <strong>{me.username}</strong>
                <span>{POS[you]}{h.declarer === you ? ', Alleinspieler' : ''}</span>
                {#if h.phase === 'bidding'}<span class="say">{lastBidOf(you)}</span>{/if}
                {#if h.phase === 'playing' || h.phase === 'done'}<span>{h.tricksWon[you]} Stiche</span>{/if}
              </div>

              {#if h.canKontra}<button class="kontra" onclick={() => socket.act({ type: 'kontra' })}>Kontra</button>{/if}
              {#if h.canRe}<button class="kontra" onclick={() => socket.act({ type: 're' })}>Re</button>{/if}

              {#if myTurn && h.phase === 'bidding'}
                <div class="panel" aria-label="Reizen">
                  {#if h.bidding.awaiting === 'listener'}
                    <button onclick={() => socket.act({ type: 'hold' })}>Ja, {h.bidding.value}</button>
                    <button class="quiet" onclick={() => socket.act({ type: 'pass' })}>Passe</button>
                  {:else}
                    {#each h.bidding.step === 3 ? [18] : nextBids as v, i (v)}
                      <button class:quiet={i > 0} onclick={() => socket.act({ type: 'bid', value: v })}>
                        {h.bidding.step === 3 ? 'Spielen (18)' : v}
                      </button>
                    {/each}
                    <button class="quiet" onclick={() => socket.act({ type: 'pass' })}>Passe</button>
                  {/if}
                </div>
              {:else if myTurn && h.phase === 'skat'}
                <div class="panel" aria-label="Skat">
                  <button onclick={() => socket.act({ type: 'takeSkat' })}>Skat aufnehmen</button>
                  <button class="quiet" onclick={() => socket.act({ type: 'playHand' })}>Hand spielen</button>
                </div>
              {:else if myTurn && h.phase === 'declaring'}
                <div class="panel declare" aria-label="Spiel ansagen">
                  {#if needsDiscard}
                    <p class="hint">Wähle zwei Karten zum Drücken ({discard.length}/2).</p>
                  {/if}
                  <div class="games" role="radiogroup" aria-label="Spielart">
                    {#each declareOptions as o (o.label)}
                      <button
                        role="radio"
                        aria-checked={sameGame(game, o.game)}
                        class="gamebtn"
                        class:on={sameGame(game, o.game)}
                        onclick={() => (game = o.game)}
                      >
                        {#if o.symbol}<span class="sym s-{o.game.kind === 'suit' ? o.game.trump : ''}">{o.symbol}</span>{/if}
                        {o.label}
                      </button>
                    {/each}
                  </div>
                  <div class="anns">
                    {#if game.kind !== 'null' && h.announcements.hand}
                      <label><input type="checkbox" bind:checked={schneider} /> Schneider</label>
                      <label><input type="checkbox" bind:checked={schwarz} /> Schwarz</label>
                    {/if}
                    {#if game.kind === 'null' || h.announcements.hand}
                      <label><input type="checkbox" bind:checked={ouvert} /> Ouvert</label>
                    {/if}
                  </div>
                  {#if nullTooLow}<p class="hint warn">Null ist weniger wert als dein Reizwert {h.bid}.</p>{/if}
                  <button onclick={declare} disabled={!canDeclare}>Spiel ansagen</button>
                </div>
              {:else if myTurn && h.phase === 'playing'}
                <p class="hint">Du bist am Zug.</p>
              {/if}
            {/if}
          </div>

          {#if you !== null}
            <div class="hand" aria-label="Deine Karten">
              {#each sortedHand as c (c)}
                <PlayingCard
                  card={c}
                  playable={myTurn && (h.legal.includes(c) || needsDiscard)}
                  selected={discard.includes(c)}
                  dim={h.phase === 'playing' && myTurn && !h.legal.includes(c)}
                  onclick={() => clickCard(c)}
                />
              {/each}
            </div>
          {:else}
            {@const s = seatAt(0)}
            <div class="seat bottomseat" class:turn={h.toAct === s && h.phase !== 'done'}>
              <div class="who"><strong>{seatName(s)}</strong><span>{POS[s]}{h.declarer === s ? ', Alleinspieler' : ''}</span></div>
              {#if h.phase === 'bidding'}<span class="say">{lastBidOf(s)}</span>{/if}
              <div class="backs">{#each Array(h.handCounts[s]) as _, i (i)}<PlayingCard small />{/each}</div>
              {#if h.phase === 'playing' || h.phase === 'done'}<span class="tricks">{h.tricksWon[s]} Stiche</span>{/if}
            </div>
          {/if}
        </div>
      {/if}
      {#if socket.error}<div class="toast" role="alert">{socket.error}</div>{/if}
    </section>

    <aside>
      <div class="members">
        <h2>Am Tisch</h2>
        <ul>
          {#each t.members as m (m.userId)}
            <li class:offline={!m.online}>
              <span class="dot" class:on={m.online} aria-hidden="true"></span>
              <span class="mname">{m.name}{m.userId === t.hostId ? ' (Gastgeber)' : ''}</span>
              <span class="role">
                {#if h && h.phase !== 'done' && t.dealer === m.userId}gibt{#if t.players.includes(m.userId)}, spielt{/if}{#if !m.active}, danach Pause{/if}
                {:else if h && h.phase !== 'done' && t.players.includes(m.userId)}spielt{#if !m.active}, danach Pause{/if}
                {:else if !m.active}macht Pause
                {:else if h && h.phase !== 'done'}schaut zu
                {:else}bereit{/if}
              </span>
            </li>
          {/each}
        </ul>
        <div class="memberactions">
          {#if myMember}
            <button class="quiet small" onclick={() => socket.send({ type: 'setActive', active: !myMember.active })}>
              {myMember.active ? 'Pause machen' : 'Wieder mitspielen'}
            </button>
          {/if}
          {#if isHost && h && h.phase !== 'done'}
            <button class="quiet small" onclick={() => socket.send({ type: 'abort' })}>Spiel abbrechen und neu geben</button>
          {/if}
        </div>
      </div>
      <ScoreSheet table={t} />
    </aside>
  </div>
{/if}

<style>
  .loading {
    color: var(--paper);
    padding: 2rem;
  }
  header {
    display: flex;
    align-items: center;
    gap: 0.9rem;
    flex-wrap: wrap;
    padding: 0.8rem clamp(1rem, 3vw, 2rem);
    color: var(--paper);
  }
  header h1 {
    font-size: 1.35rem;
    font-weight: 800;
    margin-right: auto;
  }
  .back {
    color: #cfe0d8;
  }
  .bockflag,
  .bockleft,
  .paused {
    padding: 0.25rem 0.6rem;
    border-radius: 999px;
    font-size: 0.85rem;
    font-weight: 600;
  }
  .bockflag {
    background: var(--brass);
    color: #1d1606;
  }
  .bockleft {
    box-shadow: inset 0 0 0 1.5px var(--brass);
    color: var(--brass);
  }
  .paused {
    background: var(--ink-red);
  }
  .layout {
    display: grid;
    grid-template-columns: 1fr minmax(17rem, 23rem);
    gap: 1.2rem;
    padding: 0 clamp(1rem, 3vw, 2rem) 2rem;
    align-items: start;
  }
  @media (max-width: 900px) {
    .layout {
      grid-template-columns: 1fr;
    }
  }
  .felt {
    position: relative;
    min-height: 38rem;
    border-radius: 22px;
    background: radial-gradient(ellipse at 50% 40%, #2c5a4d 0%, var(--baize) 55%, #1d4036 100%);
    box-shadow:
      inset 0 0 0 10px #4a2e1d,
      inset 0 0 0 12px #6b4630,
      inset 0 0 60px rgb(0 0 0 / 0.35);
    color: var(--paper);
    display: grid;
    grid-template-columns: 1fr 1.4fr 1fr;
    grid-template-rows: auto 1fr auto;
    grid-template-areas:
      'left center right'
      'left center right'
      'me me me';
    padding: 1.6rem;
    gap: 1rem;
  }
  .waiting {
    grid-column: 1 / -1;
    grid-row: 1 / -1;
    place-self: center;
    text-align: center;
    display: grid;
    gap: 0.8rem;
    justify-items: center;
    max-width: 36ch;
  }
  .waiting p {
    margin: 0;
    color: #cfe0d8;
    line-height: 1.45;
  }
  .seat {
    display: grid;
    gap: 0.4rem;
    align-content: start;
    align-self: start;
    justify-items: start;
    padding: 0.6rem;
    border-radius: 12px;
  }
  .seat.left {
    grid-area: left;
  }
  .seat.right {
    grid-area: right;
    justify-items: end;
    text-align: right;
  }
  .turn {
    box-shadow: inset 0 0 0 2px var(--brass);
  }
  .who {
    display: flex;
    flex-direction: column;
    gap: 0.1rem;
  }
  .who span,
  .tricks {
    font-size: 0.85rem;
    color: #cfe0d8;
  }
  .say {
    font-family: var(--hand);
    font-size: 1.7rem;
    color: var(--brass);
    line-height: 1;
    min-height: 1.7rem;
  }
  .backs {
    display: flex;
    flex-wrap: wrap;
    max-width: 14rem;
  }
  .backs :global(.card) {
    margin-right: -1.9rem;
  }
  .right .backs {
    justify-content: flex-end;
  }
  .right .backs :global(.card) {
    margin-right: 0;
    margin-left: -1.9rem;
  }
  .center {
    grid-area: center;
    display: grid;
    align-content: center;
    justify-items: center;
    gap: 1rem;
    text-align: center;
  }
  .contract {
    font-weight: 600;
    max-width: 30ch;
    line-height: 1.35;
  }
  .contract .k {
    margin-left: 0.4rem;
    padding: 0.1rem 0.5rem;
    border-radius: 999px;
    background: var(--ink-red);
  }
  .trick {
    position: relative;
    width: 12rem;
    height: 11rem;
  }
  .trick.old {
    opacity: 0.55;
  }
  .tc {
    position: absolute;
    left: 50%;
    top: 50%;
  }
  .tc.bottom {
    transform: translate(-50%, -20%);
    z-index: 3;
  }
  .tc.left {
    transform: translate(-115%, -70%) rotate(-8deg);
  }
  .tc.right {
    transform: translate(15%, -70%) rotate(8deg);
  }
  .result {
    background: var(--paper);
    color: var(--text);
    border-radius: 14px;
    padding: 1.2rem 1.4rem;
    display: grid;
    gap: 0.6rem;
    justify-items: center;
    max-width: 30rem;
  }
  .result h2 {
    font-size: 1.1rem;
  }
  .result p {
    margin: 0;
    line-height: 1.4;
  }
  .delta {
    font-family: var(--hand);
    font-size: 1.8rem;
    color: var(--ink-red);
  }
  .skatreveal {
    display: flex;
    gap: 0.35rem;
    align-items: center;
    font-size: 0.85rem;
    color: var(--muted);
  }
  .me {
    grid-area: me;
    display: grid;
    gap: 0.8rem;
    justify-items: center;
    padding: 0.6rem;
    border-radius: 14px;
  }
  .controls {
    display: flex;
    gap: 1rem;
    align-items: center;
    flex-wrap: wrap;
    justify-content: center;
  }
  .controls .who {
    flex-direction: row;
    gap: 0.6rem;
    align-items: baseline;
  }
  .panel {
    display: flex;
    gap: 0.5rem;
    flex-wrap: wrap;
    align-items: center;
    justify-content: center;
  }
  .panel .quiet,
  .memberactions .quiet {
    color: var(--paper);
  }
  .declare {
    flex-direction: column;
    background: rgb(0 0 0 / 0.22);
    padding: 0.8rem 1rem;
    border-radius: 14px;
  }
  .games {
    display: flex;
    gap: 0.4rem;
    flex-wrap: wrap;
    justify-content: center;
  }
  .gamebtn {
    background: var(--paper);
    color: var(--text);
    opacity: 0.85;
  }
  .gamebtn.on {
    opacity: 1;
    box-shadow: 0 0 0 3px var(--brass);
  }
  .sym {
    font-size: 1.1rem;
  }
  .s-C { color: var(--kreuz); }
  .s-S { color: var(--pik); }
  .s-H { color: var(--herz); }
  .s-D { color: var(--karo); }
  .anns {
    display: flex;
    gap: 1rem;
  }
  .anns label {
    display: flex;
    gap: 0.35rem;
    align-items: center;
  }
  .hint {
    margin: 0;
    color: #cfe0d8;
  }
  .warn {
    color: #ffb4a8;
  }
  .kontra {
    background: var(--ink-red);
    color: white;
  }
  .kontra:hover:not(:disabled) {
    background: #d22a37;
  }
  .spectating {
    margin: 0;
    color: #cfe0d8;
  }
  .hand {
    display: flex;
    justify-content: center;
    flex-wrap: nowrap;
    padding-top: 1rem;
  }
  .hand :global(.card) {
    margin: 0 -0.6rem;
  }
  .bottomseat {
    justify-items: center;
  }
  .toast {
    position: absolute;
    left: 50%;
    bottom: 1rem;
    transform: translateX(-50%);
    background: var(--ink-red);
    color: white;
    padding: 0.6rem 1rem;
    border-radius: var(--r-ui);
    z-index: 10;
  }
  aside {
    display: grid;
    gap: 1rem;
  }
  .members {
    color: var(--paper);
    background: var(--baize);
    border: 1px solid var(--baize-line);
    border-radius: 14px;
    padding: 0.9rem 1rem;
  }
  .members h2 {
    font-size: 1rem;
    margin-bottom: 0.5rem;
  }
  .members ul {
    list-style: none;
    margin: 0;
    padding: 0;
    display: grid;
    gap: 0.35rem;
  }
  .members li {
    display: flex;
    gap: 0.5rem;
    align-items: center;
  }
  .members li.offline .mname {
    opacity: 0.6;
  }
  .mname {
    margin-right: auto;
  }
  .role {
    font-size: 0.85rem;
    color: #cfe0d8;
  }
  .dot {
    width: 0.55rem;
    height: 0.55rem;
    border-radius: 50%;
    background: #6c7f78;
  }
  .dot.on {
    background: #7fdc9a;
  }
  .memberactions {
    display: flex;
    gap: 0.5rem;
    flex-wrap: wrap;
    margin-top: 0.7rem;
  }
  .small {
    padding: 0.35rem 0.7rem;
    font-size: 0.85rem;
  }
  @media (max-width: 640px) {
    .felt {
      grid-template-columns: 1fr 1fr;
      grid-template-areas:
        'left right'
        'center center'
        'me me';
      padding: 1rem;
    }
    .hand :global(.card) {
      --w: 3.3rem;
      margin: 0 -0.55rem;
    }
    .backs {
      flex-wrap: nowrap;
    }
    .backs :global(.card) {
      margin-right: -2.6rem;
    }
    .right .backs :global(.card) {
      margin-right: 0;
      margin-left: -2.6rem;
    }
  }
</style>
