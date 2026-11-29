<script lang="ts">
  import Button from './Button.svelte';
  import Disc from './Disc.svelte';

  export type Chip = 'turn' | 'running' | 'waiting';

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
    /** without it the card is a static preview */
    href?: string;
  } = $props();

  const CHIP: Record<Chip, string> = { turn: 'Du bist dran', running: 'läuft', waiting: 'wartet' };
</script>

<article class="card" class:live={href}>
  <div class="head">
    <div class="txt">
      <h3>{name}</h3>
      <p>{meta}</p>
    </div>
    <span class="chip {chip}">{CHIP[chip]}</span>
  </div>
  <div class="foot">
    <span class="seats" role="img" aria-label="{seats.length} besetzt, {free} frei">
      {#each seats as s, i (i)}
        <Disc name={s.name} tone={s.you ? 'you' : 'white'} size={30} />
      {/each}
      {#each Array(free) as _, i (i)}
        <span class="free"></span>
      {/each}
    </span>
    {#if href}
      <Button size="sm" {variant} {href}>{action}</Button>
    {:else}
      <span class="preview-btn"><Button size="sm" {variant} tabindex={-1}>{action}</Button></span>
    {/if}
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
    border: var(--bw) solid var(--c-ink);
    border-radius: var(--r-card);
    background: var(--c-white);
  }
  /* the action link covers the whole card, so the card is clickable as one target */
  .live :global(a.btn)::after {
    content: '';
    position: absolute;
    inset: 0;
    border-radius: var(--r-card);
  }
  .live:has(:global(a.btn:hover)) {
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
    font-stretch: 105%;
    line-height: 1.15;
    overflow-wrap: anywhere;
  }
  p {
    margin-top: 3px;
    font-size: var(--fs-sm);
    font-weight: 500;
    line-height: 1.3;
    color: var(--c-muted);
  }
  .chip {
    flex: none;
    padding: 3px 10px;
    border: var(--bw-thin) solid var(--c-chip);
    border-radius: var(--r-chip);
    background: var(--c-chip);
    font-size: var(--fs-xs);
    font-weight: 800;
    white-space: nowrap;
  }
  .chip.turn {
    background: var(--c-you);
    border-color: var(--c-ink);
  }
  .chip.running {
    background: var(--c-cobalt);
    border-color: var(--c-cobalt);
    color: var(--c-on-cobalt);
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
    border: var(--bw-thin) dashed var(--c-disabled);
    border-radius: 50%;
  }
  .preview-btn {
    pointer-events: none;
  }
</style>
