<script lang="ts">
  import { links } from '../../lib/routes';
  import { PLAYERS, nextDealer } from '@skat/engine';
  import { scoreText } from '../../lib/scoring';
  import { socket } from '../../lib/socket.svelte';
  import { m } from '../../paraglide/messages.js';

  import Button from '../../components/ui/Button.svelte';
  import Disc from '../../components/ui/Disc.svelte';
  import ArchiveDialog from './ArchiveDialog.svelte';
  import GameSummary from './GameSummary.svelte';
  import type { TableModel } from './model';

  /** settlement: a phase of the table screen, so the desktop header stays and only the content changes. */
  let { model, onnext }: { model: TableModel; onnext: () => void } = $props();
  let archiveOpen = $state(false);

  const t = $derived(model.t);
  // every finished hand, also a passed one, has its row on the score sheet
  const row = $derived(t.scores.at(-1)!);
  // who sits out next: the next dealer, only at a table of four or more; mirrors the server's rotation
  const next = $derived.by(() => {
    const active = t.members.flatMap((x, i) => (x.active ? [i] : []));
    if (active.length <= PLAYERS) return null;
    const prev = t.members.findIndex((x) => x.userId === t.dealer);
    return t.members[active[nextDealer(active, prev < 0 ? null : prev)]!]!.userId;
  });
  const standings = $derived(
    t.members.map((x) => ({
      id: x.userId,
      name: x.name,
      total: scoreText(model.direction, t.totals[x.userId] ?? 0),
      hit: !!row.deltas[x.userId],
      next: x.userId === next,
    })),
  );
  function nextGame() {
    onnext();
    socket.send({ type: 'nextHand' });
  }
</script>

<section class="settle" aria-labelledby="settle-title">
  <div class="nav">
    <a class="back" href={links.lobby} aria-label={m.tm_back()}><span aria-hidden="true">‹</span></a>
    <strong id="settle-title">{t.name}</strong>
    <span>{m.table_game_no({ n: row.handNo })}</span>
  </div>

  <GameSummary {model} {row} />

  <div class="sheet-head">
    <h2>{m.table_sheet()}</h2>
    <Button size="sm" href={links.scoreSheet(t.id)}>{m.sheet_open()}</Button>
  </div>
  <ul class="standings" aria-label={m.res_standings()}>
    {#each standings as s (s.id)}
      <li class:hit={s.hit} class:next={s.next}>
        <span class="circle">
          <Disc name={s.name} tone={model.toneOf(s.id)} size={50} out={s.next} />
          <b>{s.total}</b>
        </span>
        <span class="disc-card"><Disc name={s.name} tone={model.toneOf(s.id)} size={40} out={s.next} /></span>
        <strong>{s.total}</strong>
        <span class="name">{s.name}</span>
      </li>
    {/each}
  </ul>

  <footer>
    <span class="sheet-link"><Button block href={links.scoreSheet(t.id)}>{m.sheet_open()}</Button></span>
    {#if model.myMember}
      <Button variant="primary" size="lg" block onclick={nextGame}>{m.res_next_game()}</Button>
    {:else}
      <p class="sub">{m.res_group_starts()}</p>
    {/if}
    {#if model.isHost}
      <button class="archive" onclick={() => (archiveOpen = true)}>
        {model.training ? m.tm_training_end() : m.tm_archive()}
      </button>
    {/if}
  </footer>
</section>

<ArchiveDialog bind:open={archiveOpen} training={!!model.training} />

<style>
  @import '../../styles/breakpoints.css';

  .settle {
    grid-column: 1 / -1;
    grid-row: 1 / -1;
    display: flex;
    flex-direction: column;
    gap: 12px;
    min-height: 100dvh;
    padding: calc(env(safe-area-inset-top) + 10px) 16px 0;
    background: var(--paper);
    color: var(--ink);
    --card-focus: var(--ink);
  }
  .settle :global(:focus-visible) {
    outline-color: var(--focus);
  }
  .nav {
    display: grid;
    grid-template-columns: var(--tap) minmax(0, 1fr) auto;
    align-items: center;
    gap: 10px;
  }
  .back {
    display: grid;
    place-items: center;
    width: var(--tap);
    height: var(--tap);
    border: var(--bw) solid var(--line);
    box-shadow: var(--shadow);
    border-radius: 50%;
    background: var(--surface);
    padding-bottom: 3px;
    font-size: 1.25rem;
    font-weight: 900;
    line-height: 1;
    text-decoration: none;
  }
  .nav strong {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    font-size: 0.875rem;
    font-weight: 700;
  }
  .nav span {
    font-size: 1.0625rem;
    font-weight: 900;
    font-family: var(--font-display);
  }
  .sheet-head {
    display: none;
  }
  .standings {
    display: flex;
    justify-content: space-around;
    margin: 4px 0 0;
    padding: 0;
    list-style: none;
  }
  .standings li {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 4px;
    min-width: 0;
  }
  .circle {
    position: relative;
    display: grid;
    place-items: center;
  }
  .circle :global(.disc) {
    color: transparent;
  }
  .circle b {
    position: absolute;
    font-size: var(--fs-md);
    font-weight: 900;
    font-family: var(--font-display);
    color: var(--ink);
  }
  .circle :global(.disc.fill + b) {
    color: var(--onFill);
  }
  .hit .circle :global(.disc) {
    box-shadow: 0 0 0 4px var(--alert);
  }
  .next .circle :global(.disc) {
    border-color: var(--muted);
    background: var(--paper);
  }
  .next .circle b {
    color: var(--ink);
  }
  .disc-card,
  .standings strong {
    display: none;
  }
  .name {
    max-width: 5.5rem;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    font-size: var(--fs-xs);
    font-weight: 600;
  }
  footer {
    position: sticky;
    bottom: 0;
    margin-top: auto;
    padding: 12px 0 calc(env(safe-area-inset-bottom) + 16px);
    background: var(--paper);
    text-align: center;
  }
  footer :global(.btn) {
    height: 56px;
  }
  .sheet-link {
    display: block;
    margin-bottom: 8px;
  }
  .sheet-link :global(.btn) {
    height: var(--tap);
  }
  .sub {
    font-size: var(--fs-md);
    font-weight: 600;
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

  /* desktop: the content area of the game shell, below its header */
  @media (--desktop) {
    .settle {
      grid-row: 2 / -1;
      gap: 20px;
      width: 100%;
      max-width: 768px;
      min-height: 0;
      justify-self: center;
      /* side padding keeps the loss rings of the outer standings inside the scroll area */
      padding: 8px 4px 0;
      overflow: auto;
    }
    .nav {
      display: none;
    }
    .sheet-head {
      display: flex;
      align-items: center;
      justify-content: space-between;
      margin-bottom: -8px;
    }
    .sheet-head h2 {
      font-size: var(--fs-lg);
      font-weight: 900;
      font-family: var(--font-display);
    }
    .standings {
      display: grid;
      grid-auto-flow: column;
      grid-auto-columns: minmax(0, 1fr);
      gap: 14px;
      margin: 0;
    }
    .standings li {
      display: grid;
      grid-template-columns: auto minmax(0, 1fr);
      grid-template-areas: 'disc num' 'disc name';
      align-items: center;
      column-gap: 12px;
      padding: 12px 14px;
      border: var(--bw) solid var(--line);
      box-shadow: var(--shadow);
      border-radius: var(--r-card);
      background: var(--surface);
    }
    .standings li.hit {
      box-shadow: 0 0 0 3px var(--alert);
    }
    .standings li.next {
      border-style: dashed;
    }
    .circle {
      display: none;
    }
    .disc-card {
      grid-area: disc;
      display: block;
    }
    .standings strong {
      grid-area: num;
      display: block;
      font-size: 1.625rem;
      font-weight: 900;
      font-family: var(--font-display);
      line-height: 1.05;
    }
    .name {
      grid-area: name;
      max-width: 100%;
      font-size: var(--fs-xs);
    }
    .sheet-link {
      display: none;
    }
    footer {
      position: static;
      margin-top: 0;
      padding: 0 0 28px;
    }
  }
</style>
