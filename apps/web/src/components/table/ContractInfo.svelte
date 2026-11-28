<script lang="ts">
  import { settings } from '../../lib/settings.svelte';
  import { gameName } from '../../lib/deck';
  import SuitIcon from '../SuitIcon.svelte';
  import type { TableModel } from './model';

  let { m }: { m: TableModel } = $props();
  const h = $derived(m.h!);
  const g = $derived(h.game);
  const a = $derived(h.announcements);
  const extras = $derived(
    g && g.kind !== 'ramsch'
      ? ([
          a.hand && 'Hand',
          a.ouvert ? 'Ouvert' : a.schwarz ? 'Schwarz angesagt' : a.schneider ? 'Schneider angesagt' : null,
        ].filter(Boolean) as string[])
      : [],
  );
  const trickNo = $derived(Math.min(10, h.tricksWon.reduce((x, y) => x + y, 0) + 1));
</script>

{#if g}
  <div class="contract">
    <div class="game">
      {#if g.kind === 'suit'}
        <span class="suit"><SuitIcon suit={g.trump} deck={settings.deckId} size="1.05rem" cut="var(--c-paper)" /></span>
      {/if}
      <strong>{gameName(g, settings.deck)}</strong>
      {#each extras as e (e)}<span class="ann">{e}</span>{/each}
      {#if h.kontra !== null}<span class="k">Kontra</span>{/if}
      {#if h.re}<span class="k">Re</span>{/if}
    </div>
    <p>
      {#if h.declarer !== null}{m.seatName(h.declarer)} {h.declarer === m.you ? 'spielst' : 'spielt'}, gereizt bis {h.bid}.{/if}
      {#if h.phase === 'playing'} Stich {trickNo} von 10.{/if}
    </p>
  </div>
{/if}

<style>
  .contract {
    display: grid;
    justify-items: center;
    gap: var(--sp-2);
    text-align: center;
  }
  .game {
    display: flex;
    align-items: center;
    gap: var(--sp-2);
    padding: 5px 6px 5px 6px;
    border-radius: var(--r-pill);
    background: rgb(0 0 0 / 0.18);
    box-shadow: inset 0 0 0 1px var(--c-felt-line);
  }
  .suit {
    display: grid;
    place-items: center;
    width: 1.7rem;
    height: 1.7rem;
    border-radius: 50%;
    background: var(--c-paper);
  }
  strong {
    padding: 0 var(--sp-1);
    color: var(--c-on-felt);
    font-weight: var(--fw-bold);
    font-size: var(--fs-md);
  }
  .game > strong:first-child {
    padding-left: var(--sp-2);
  }
  .ann {
    padding: 3px 9px;
    border-radius: var(--r-pill);
    background: rgb(255 255 255 / 0.1);
    color: var(--c-on-felt);
    font-size: var(--fs-xs);
    font-weight: var(--fw-semibold);
  }
  .k {
    padding: 3px 9px;
    border-radius: var(--r-pill);
    background: var(--c-danger);
    color: #fff;
    font-size: var(--fs-xs);
    font-weight: var(--fw-bold);
  }
  .game > :last-child {
    margin-right: var(--sp-1);
  }
  p {
    color: var(--c-on-felt-2);
    font-size: var(--fs-sm);
  }
</style>
