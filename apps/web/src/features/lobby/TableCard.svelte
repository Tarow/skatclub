<script lang="ts">
  import { m } from '../../paraglide/messages.js';
  import Button from '../../components/ui/Button.svelte';
  import Disc from '../../components/ui/Disc.svelte';

  let {
    name,
    meta,
    seats,
    free,
    action,
    variant,
    href,
  }: {
    name: string;
    meta: string;
    seats: { name: string; you: boolean }[];
    free: number;
    action: string;
    variant: 'you' | 'primary' | 'secondary';
    href: string;
  } = $props();
</script>

<article class="card">
  <!-- no status chip: the group and the one action already say it -->
  <div class="txt">
    <h3>{name}</h3>
    <p>{meta}</p>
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
  @import '../../styles/breakpoints.css';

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
  .foot {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 10px;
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
    color: var(--muted);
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
  /* phone: the compact card of the design */
  @media (--phone) {
    .card {
      padding: 12px 14px;
    }
    h3 {
      font-size: 1.125rem;
    }
    .seats :global(.disc) {
      --size: 28px !important;
    }
    .free {
      width: 28px;
      height: 28px;
    }
  }
</style>
