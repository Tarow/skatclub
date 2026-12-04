<script lang="ts">
  import { m } from '../paraglide/messages.js';
  import Button from './Button.svelte';
  import Disc from './Disc.svelte';

  export type Chip = 'turn' | 'running' | 'waiting' | 'archived';

  let {
    name,
    meta,
    chip,
    seats,
    free,
    action,
    variant,
    href,
  }: {
    name: string;
    meta: string;
    chip: Chip;
    seats: { name: string; you: boolean }[];
    free: number;
    action: string;
    variant: 'you' | 'primary' | 'secondary';
    href: string;
  } = $props();

  const CHIP: Record<Chip, () => string> = {
    turn: m.card_turn,
    running: m.card_running,
    waiting: m.card_waiting,
    archived: m.card_archived,
  };
</script>

<article class="card">
  <div class="head">
    <div class="txt">
      <h3>{name}</h3>
      <p>{meta}</p>
    </div>
    <span class="chip {chip}">{CHIP[chip]()}</span>
  </div>
  <div class="foot">
    <span class="seats" role="img" aria-label={m.card_seats_label({ taken: seats.length, free })}>
      {#each seats as s, i (i)}
        <Disc name={s.name} tone={s.you ? 'you' : 'surface'} size={30} />
      {/each}
      {#each Array(free) as _, i (i)}
        <span class="free"></span>
      {/each}
    </span>
    <Button size="sm" {variant} {href}>{action}</Button>
  </div>
</article>

<style>
  .card {
    position: relative;
    display: flex;
    flex-direction: column;
    gap: var(--sp-3);
    min-width: 0;
    padding: var(--sp-4) 18px;
    border: var(--bw) solid var(--line);
    box-shadow: var(--shadow);
    border-radius: var(--r-card);
    background: var(--surface);
  }
  /* the action link covers the whole card, so the card is clickable as one target */
  .card :global(a.btn)::after {
    content: '';
    position: absolute;
    inset: 0;
    border-radius: var(--r-card);
  }
  .card:has(:global(a.btn:hover)) {
    box-shadow: var(--sh-pop);
  }
  .head,
  .foot {
    display: flex;
    justify-content: space-between;
    gap: 10px;
  }
  .head {
    align-items: flex-start;
  }
  .foot {
    align-items: center;
  }
  .txt {
    min-width: 0;
  }
  h3 {
    font-size: var(--fs-xl);
    font-weight: 900;
    font-family: var(--font-display);
    font-stretch: 105%;
    line-height: 1.15;
    overflow-wrap: anywhere;
  }
  p {
    margin-top: 3px;
    font-size: var(--fs-sm);
    font-weight: 500;
    line-height: 1.3;
    color: var(--muted);
  }
  .chip {
    flex: none;
    padding: 3px 10px;
    border: var(--bw-thin) solid var(--selected);
    border-radius: var(--r-chip);
    background: var(--selected);
    font-size: var(--fs-xs);
    font-weight: 800;
    white-space: nowrap;
  }
  .chip.turn {
    background: var(--you);
    color: var(--onAccent);
    border-color: var(--line);
  }
  .chip.running {
    background: var(--table);
    border-color: var(--table);
    color: var(--onTable);
  }
  .seats {
    display: flex;
    flex-wrap: wrap;
    gap: 4px;
  }
  .seats :global(.disc) {
    border-width: var(--bw-thin);
  }
  .free {
    width: 30px;
    height: 30px;
    border: var(--bw-thin) dashed var(--disabled);
    border-radius: 50%;
  }
</style>
