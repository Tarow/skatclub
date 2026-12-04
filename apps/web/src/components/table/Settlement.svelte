<script lang="ts">
  import { fade, fly } from 'svelte/transition';
  import { motion } from '../../lib/cardMotion';
  import { lossEntry, lossPoints } from '../../lib/scoring';
  import { socket } from '../../lib/socket.svelte';
  import { m as msg } from '../../paraglide/messages.js';

  import Button from '../Button.svelte';
  import Disc from '../Disc.svelte';
  import PlayingCard from '../PlayingCard.svelte';
  import { contractName, matadorText, type TableModel } from './model';
  import ArchiveDialog from './ArchiveDialog.svelte';
  import ResultBreakdown from './ResultBreakdown.svelte';

  let { m }: { m: TableModel } = $props();
  let archiveOpen = $state(false);

  const t = $derived(m.t);
  const h = $derived(m.h!);
  const r = $derived(t.lastResult!.result);
  const players = $derived(t.lastResult!.players);
  const row = $derived(t.scores.at(-1));
  const nameAt = (s: number) => m.nameOf(players[s]);
  const iAmDeclarer = $derived(r.kind === 'game' && players[r.declarer] === m.me.id);
  const iPlayed = $derived(players.includes(m.me.id));

  const tone = $derived(r.kind !== 'game' ? 'neutral' : !r.won ? 'lost' : iAmDeclarer ? 'mine' : 'won');
  const headline = $derived.by(() => {
    if (r.kind === 'passed') return msg.res_passed();
    if (r.kind === 'ramsch') return r.durchmarsch !== null ? 'Durchmarsch' : 'Ramsch';
    if (iAmDeclarer) return r.won ? msg.res_you_win() : msg.res_you_lose();
    const name = nameAt(r.declarer);
    return r.won ? msg.res_player_wins({ name }) : msg.res_player_loses({ name });
  });
  const kicker = $derived.by(() => {
    const no = msg.table_game_no({ n: t.handNo });
    if (r.kind !== 'game' || !iPlayed) return no;
    if (iAmDeclarer) return no;
    return `${no} · ${r.won ? msg.res_team_lost() : msg.res_team_won()}`;
  });
  const listed = $derived(row ? Object.entries(row.deltas).map(([id, delta]) => ({ name: m.nameOf(+id), delta })) : []);
  const totals = $derived(
    t.members.map((x) => ({ x, v: lossPoints(t.totals[x.userId] ?? 0), d: row?.deltas[x.userId] })),
  );
</script>

<div class="scrim" transition:fade={{ duration: motion(240) }}>
  <div
    class="sheet"
    data-testid="result"
    in:fly={{ y: 24, duration: motion(360), delay: motion(120) }}
    role="dialog"
    aria-modal="true"
    aria-labelledby="result-title"
    tabindex="-1"
    {@attach (el) => el.focus()}>
    <header class={tone}>
      <p class="kicker">{kicker}</p>
      <h2 id="result-title" class="display">{headline}</h2>
      {#if r.kind === 'game'}
        <div class="tags">
          <span class="tag">{contractName(r.game, r.announcements)}</span>
          {#if r.game.kind !== 'null'}<span class="tag">{matadorText(r.matadors)}</span>{/if}
        </div>
      {:else if r.kind === 'passed'}
        <p class="sub">{msg.res_all_passed()}</p>
      {/if}
    </header>

    <div class="body">
      {#if r.kind !== 'passed'}
        <ResultBreakdown {r} seatName={nameAt} mine={iAmDeclarer} {listed} />
      {/if}

      {#if h.reveal && r.kind !== 'passed'}
        <div class="panel skat">
          <div>
            <span>{msg.res_in_skat()}</span>
            <div class="cards">
              {#each h.reveal.skat as c (c)}<PlayingCard card={c} size="xs" />{/each}
            </div>
          </div>
          {#if h.reveal.discarded}
            <div>
              <span>{msg.res_discarded()}</span>
              <div class="cards">
                {#each h.reveal.discarded as c (c)}<PlayingCard card={c} size="xs" />{/each}
              </div>
            </div>
          {/if}
        </div>
      {/if}

      <ul class="totals" aria-label={msg.res_standings()}>
        <li class="totals-head" aria-hidden="true">
          <strong>{msg.res_standings()}</strong><span>{msg.res_after_game({ n: t.handNo })}</span>
        </li>
        {#each totals as { x, v, d } (x.userId)}
          <li>
            <span class="disc" class:hit={d !== undefined}>
              <Disc name={x.name} tone={m.toneOf(x.userId)} size={50} out={!t.players.includes(x.userId) && !d} />
              <b>{v}</b>
            </span>
            <span class="who" class:strong={d !== undefined}>
              {x.userId === m.me.id ? msg.seat_you() : x.name}{d !== undefined ? ` ${lossEntry(d)}` : ''}
            </span>
          </li>
        {/each}
      </ul>
    </div>

    <footer>
      {#if m.myMember}
        <Button variant="primary" size="lg" block onclick={() => socket.send({ type: 'nextHand' })}>
          {msg.res_next_game()}
        </Button>
      {:else}
        <p class="sub">{msg.res_group_starts()}</p>
      {/if}
      {#if m.isHost}
        <button class="archive" onclick={() => (archiveOpen = true)}>{msg.tm_archive()}</button>
      {/if}
    </footer>
  </div>
</div>

<ArchiveDialog bind:open={archiveOpen} />

<style>
  .scrim {
    position: fixed;
    inset: 0;
    z-index: var(--z-modal);
    display: grid;
    place-items: center;
    padding: var(--sp-4);
    background: var(--scrim);
    overflow: auto;
  }
  .sheet {
    width: min(440px, 100%);
    max-height: calc(100dvh - 2rem);
    display: flex;
    flex-direction: column;
    overflow: auto;
    border: var(--bw) solid var(--line);
    border-radius: calc(28px * var(--radius-scale));
    background: var(--paper);
    color: var(--ink);
    box-shadow: var(--sh-pop);
  }
  header {
    display: flex;
    flex-direction: column;
    gap: 4px;
    padding: 20px 20px 26px;
    border-bottom: var(--bw) solid var(--line);
    border-radius: 0 0 calc(36px * var(--radius-scale)) calc(36px * var(--radius-scale));
    background: var(--table);
    color: var(--onTable);
  }
  header.lost {
    background: var(--seat2);
    color: var(--onAccent);
  }
  header.mine {
    background: var(--you);
    color: var(--onAccent);
  }
  .kicker {
    font-size: 0.875rem;
    font-weight: 700;
  }
  h2 {
    font-size: var(--fs-hero);

    font-family: var(--font-display);
    font-stretch: 115%;
    line-height: 0.95;
  }
  .tags {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    padding-top: 6px;
  }
  .tag {
    padding: 5px 12px;
    border: var(--bw-thin) solid var(--line);
    border-radius: calc(16px * var(--radius-scale));
    background: var(--surface);
    color: var(--ink);
    font-size: 0.875rem;
    font-weight: 800;
  }
  .sub {
    font-size: var(--fs-md);
    font-weight: 600;
  }
  .body {
    padding: 22px 16px 0;
  }
  .skat {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 12px;
    margin-top: 12px;
    padding: 14px 16px;
  }
  .skat span {
    display: block;
    margin-bottom: 8px;
    font-size: var(--fs-sm);
    font-weight: 800;
  }
  .cards {
    display: flex;
    gap: 6px;
  }
  .totals {
    display: flex;
    justify-content: space-between;
    margin: 14px 0 0;
    padding: 0 4px;
    list-style: none;
  }
  .totals li {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 4px;
  }
  .totals .totals-head {
    display: none;
  }
  .disc {
    position: relative;
    display: grid;
    place-items: center;
  }
  .disc :global(.disc) {
    color: transparent;
  }
  .disc b {
    position: absolute;
    font-size: var(--fs-md);
    font-weight: 900;
    font-family: var(--font-display);
    color: var(--ink);
  }
  .disc :global(.disc.fill + b) {
    color: var(--onFill);
  }
  .disc.hit :global(.disc) {
    box-shadow: 0 0 0 4px var(--seat2);
  }
  .who {
    font-size: var(--fs-sm);
    font-weight: 600;
  }
  .who.strong {
    font-weight: 800;
  }
  footer {
    padding: 16px;
    text-align: center;
  }
  .archive {
    margin-top: 10px;
    border: 0;
    background: none;
    font-size: var(--fs-sm);
    font-weight: 700;
    color: var(--muted);
    text-decoration: underline;
    cursor: pointer;
  }
  /* desktop: the result fills the page below the table bar, in two columns as in the design */
  @media (min-width: 1024px) {
    .scrim {
      top: 72px;
      place-items: start center;
      padding: 4px 28px 28px;
      background: var(--paper);
    }
    .sheet {
      width: 100%;
      max-width: 80rem;
      min-height: 100%;
      max-height: none;
      display: grid;
      grid-template-columns: minmax(0, 1fr) 420px;
      grid-template-rows: auto auto auto 1fr auto;
      grid-template-areas:
        'head lines'
        'points skat'
        'points totals'
        '. .'
        '. foot';
      gap: 16px 24px;
      overflow: visible;
      border: 0;
      border-radius: 0;
      background: none;
      box-shadow: none;
    }
    header {
      grid-area: head;
      align-self: start;
      padding: 32px 32px 28px;
      border: var(--bw) solid var(--line);
      box-shadow: var(--shadow);
      border-radius: var(--r-card);
    }
    h2 {
      font-size: 4.5rem;

      font-family: var(--font-display);
    }
    .sheet :global(.score strong) {
      font-size: 4.5rem;

      font-family: var(--font-display);
    }
    .sheet :global(.score .value) {
      width: 124px;
      height: 124px;
    }
    .sheet :global(.score .value strong) {
      font-size: 2.75rem;

      font-family: var(--font-display);
    }
    .sheet :global(.bar) {
      height: 28px;
      margin-top: 18px;
    }
    .body {
      display: contents;
    }
    .sheet :global(.points) {
      grid-area: points;
      align-self: start;
      padding: 26px 32px 28px;
      border: var(--bw) solid var(--line);
      box-shadow: var(--shadow);
      border-radius: var(--r-card);
      background: var(--surface);
    }
    .sheet :global(.lines) {
      grid-area: lines;
      align-self: start;
      margin: 0;
    }
    .skat {
      grid-area: skat;
      margin: 0;
    }
    .totals {
      grid-area: totals;
      align-self: start;
      flex-wrap: wrap;
      row-gap: 12px;
      margin: 0;
      padding: 16px 20px;
      border: var(--bw) solid var(--line);
      box-shadow: var(--shadow);
      border-radius: var(--r-card);
      background: var(--surface);
    }
    .totals .totals-head {
      display: flex;
      flex: 0 0 100%;
      flex-direction: row;
      justify-content: space-between;
      align-items: baseline;
    }
    .totals-head strong {
      font-size: var(--fs-lg);
      font-weight: 900;
      font-family: var(--font-display);
    }
    .totals-head span {
      font-size: var(--fs-sm);
      font-weight: 600;
      color: var(--muted);
    }
    footer {
      grid-area: foot;
      padding: 0;
    }
  }
  @media (max-width: 600px) {
    .scrim {
      padding: 0;
      place-items: stretch;
    }
    .sheet {
      width: 100%;
      max-height: none;
      overflow: visible;
      border: 0;
      border-radius: 0;
      box-shadow: none;
    }
    header {
      padding-top: calc(env(safe-area-inset-top) + 20px);
    }
    /* the next-hand button stays on screen while the breakdown scrolls */
    footer {
      position: sticky;
      bottom: 0;
      margin-top: auto;
      padding-bottom: calc(env(safe-area-inset-bottom) + 16px);
      background: var(--paper);
    }
  }
</style>
