<script lang="ts">
  import { fullDeck, type Card } from '@skat/engine';
  import { cardName } from '../../lib/deck';
  import { settings } from '../../lib/settings.svelte';
  import { socket } from '../../lib/socket.svelte';
  import { m } from '../../paraglide/messages.js';
  import Button from '../../components/ui/Button.svelte';
  import type { TableModel } from './model';

  let { model, selected }: { model: TableModel; selected: Card | null } = $props();

  const h = $derived(model.h!);
  // an illegal selection only happens with highlighting off; the button then stays disabled without a hint
  const ready = $derived(model.myTurn && h.phase === 'playing' && !!selected && h.legal.includes(selected));
  const label = (c: Card | null) => (c ? m.act_play_card({ card: cardName(c, settings.deck) }) : m.act_choose_card());
  // every possible label stacked invisibly, so the button keeps the widest one's width and the hand doesn't shift
  const sizers = $derived([null, ...fullDeck()].map(label));
</script>

<span class="play">
  <Button
    size="lg"
    variant="primary"
    disabled={!ready}
    aria-disabled={!ready}
    onclick={() => ready && selected && socket.act({ type: 'play', card: selected })}>
    <span class="labels">
      <span>{label(selected)}</span>
      {#each sizers as s, i (i)}<span class="sizer" aria-hidden="true">{s}</span>{/each}
    </span>
  </Button>
</span>

<style>
  .play {
    display: contents;
  }
  .labels {
    display: grid;
    justify-items: center;
  }
  .labels > * {
    grid-area: 1 / 1;
    white-space: nowrap;
  }
  .sizer {
    visibility: hidden;
  }
</style>
