<script lang="ts">
  import { type Card, rankOf, suitOf, SUIT_NAMES, SUIT_SYMBOLS } from '@skat/engine';

  let {
    card = null,
    small = false,
    playable = false,
    selected = false,
    dim = false,
    onclick,
  }: {
    card?: Card | null;
    small?: boolean;
    playable?: boolean;
    selected?: boolean;
    dim?: boolean;
    onclick?: () => void;
  } = $props();

  const RANK_LABEL: Record<string, string> = { J: 'B', Q: 'D', K: 'K', A: 'A' };
  const RANK_NAME: Record<string, string> = { J: 'Bube', Q: 'Dame', K: 'König', A: 'Ass' };
  const suit = $derived(card ? suitOf(card) : null);
  const rank = $derived(card ? rankOf(card) : null);
  const label = $derived(rank ? (RANK_LABEL[rank] ?? rank) : '');
  const name = $derived(card ? `${SUIT_NAMES[suit!]} ${RANK_NAME[rank!] ?? rank}` : 'verdeckte Karte');
</script>

{#if onclick}
  <button
    type="button"
    class="card s-{suit}"
    class:small
    class:playable
    class:selected
    class:dim
    aria-label={name}
    aria-pressed={selected}
    data-card={card}
    {onclick}
  >
    <span class="corner">{label}<br />{SUIT_SYMBOLS[suit!]}</span>
    <span class="pip">{rank === 'J' ? 'B' : SUIT_SYMBOLS[suit!]}</span>
  </button>
{:else if card}
  <div class="card s-{suit}" class:small class:dim role="img" aria-label={name} data-card={card}>
    <span class="corner">{label}<br />{SUIT_SYMBOLS[suit!]}</span>
    <span class="pip">{rank === 'J' ? 'B' : SUIT_SYMBOLS[suit!]}</span>
  </div>
{:else}
  <div class="card back" class:small role="img" aria-label={name}></div>
{/if}

<style>
  .card {
    --w: 4.6rem;
    position: relative;
    width: var(--w);
    aspect-ratio: 5 / 7.4;
    flex: none;
    padding: 0;
    border-radius: var(--r-card);
    background: #fffdf8;
    box-shadow:
      0 0 0 1px rgb(0 0 0 / 0.18),
      0 2px 4px rgb(0 0 0 / 0.25);
    font-family: var(--ui);
    font-weight: 800;
    color: var(--c);
    display: block;
    text-align: left;
    transition:
      transform 0.12s,
      box-shadow 0.12s;
  }
  button.card:hover:not(:disabled) {
    background: #fffdf8;
  }
  .small {
    --w: 3.1rem;
  }
  .s-C { --c: var(--kreuz); }
  .s-S { --c: var(--pik); }
  .s-H { --c: var(--herz); }
  .s-D { --c: var(--karo); }
  .corner {
    position: absolute;
    top: 0.25em;
    left: 0.35em;
    font-size: calc(var(--w) * 0.22);
    line-height: 0.95;
    text-align: center;
  }
  .pip {
    position: absolute;
    inset: 0;
    display: grid;
    place-items: center;
    padding-top: 18%;
    padding-left: 22%;
    font-size: calc(var(--w) * 0.52);
    line-height: 1;
  }
  .back {
    background:
      repeating-linear-gradient(45deg, transparent 0 5px, rgb(255 255 255 / 0.13) 5px 6px),
      repeating-linear-gradient(-45deg, transparent 0 5px, rgb(255 255 255 / 0.13) 5px 6px),
      #7a1f2b;
    box-shadow:
      inset 0 0 0 3px #fffdf8,
      0 0 0 1px rgb(0 0 0 / 0.2);
  }
  .playable {
    cursor: pointer;
  }
  .playable:hover {
    transform: translateY(-0.6rem);
  }
  button.card:not(.playable) {
    cursor: default;
  }
  .selected {
    transform: translateY(-1rem);
    box-shadow:
      0 0 0 3px var(--brass),
      0 6px 12px rgb(0 0 0 / 0.35);
  }
  .dim {
    filter: brightness(0.72) saturate(0.6);
  }
</style>
