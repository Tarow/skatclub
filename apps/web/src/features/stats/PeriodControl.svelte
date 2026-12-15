<script lang="ts">
  import { m } from '../../paraglide/messages.js';

  /** value: the selected year, null for all years; years newest first */
  let { value, years, onchange }: { value: number | null; years: number[]; onchange: (y: number | null) => void } =
    $props();
  const options = $derived([{ year: null, label: m.st_all() }, ...years.map((y) => ({ year: y, label: String(y) }))]);
</script>

<div class="period" role="group" aria-label={m.st_period()}>
  {#each options as o (o.year)}
    <button type="button" aria-pressed={value === o.year} onclick={() => onchange(o.year)}>{o.label}</button>
  {/each}
</div>

<style>
  @import '../../styles/breakpoints.css';

  .period {
    display: flex;
    align-items: center;
    gap: 2px;
    height: var(--tap);
    padding: 2.5px;
    border: var(--bw) solid var(--line);
    box-shadow: var(--shadow);
    border-radius: calc(22px * var(--radius-scale));
    background: var(--surface);
    /* more years than fit: scroll sideways instead of wrapping */
    overflow-x: auto;
    scrollbar-width: none;
  }
  button {
    flex: none;
    min-width: 76px;
    height: 34px;
    padding: 0 16px;
    border: 0;
    border-radius: calc(17px * var(--radius-scale));
    background: transparent;
    color: var(--ink);
    font-size: 0.875rem;
    font-weight: 800;
    cursor: pointer;
  }
  button[aria-pressed='true'] {
    background: var(--fill);
    color: var(--onFill);
  }
  @media (--phone) {
    .period {
      width: 100%;
    }
    button {
      flex: 1 0 auto;
      min-width: 0;
    }
  }
</style>
