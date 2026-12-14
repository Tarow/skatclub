<script lang="ts">
  /** a 34px row ending in the value and meta columns every card shares; share adds a label column and a bar */
  let { label, value, meta = '', share }: { label: string; value: string; meta?: string; share?: number } = $props();
</script>

<div class="row" class:bar={share !== undefined}>
  <span class="label">{label}</span>
  {#if share !== undefined}
    <span class="track" aria-hidden="true"><span class="fill" style="width:{Math.min(1, share) * 100}%"></span></span>
  {/if}
  <span class="v value">{value}</span>
  <span class="v meta">{meta}</span>
</div>

<style>
  .row {
    display: grid;
    grid-template-columns: minmax(0, 1fr) 32px 44px;
    gap: 10px;
    align-items: center;
    height: 34px;
  }
  .row.bar {
    grid-template-columns: 60px minmax(0, 1fr) 32px 44px;
  }
  .label {
    overflow: hidden;
    font-size: 0.875rem;
    font-weight: 700;
    white-space: nowrap;
    text-overflow: ellipsis;
  }
  .track {
    height: 10px;
    border-radius: calc(5px * var(--radius-scale));
    background: var(--selected);
  }
  .fill {
    display: block;
    height: 100%;
    border-radius: calc(5px * var(--radius-scale));
    background: var(--table);
  }
  .value {
    justify-self: end;
    font-size: var(--fs-md);
    font-weight: 900;
    font-variant-numeric: tabular-nums;
    white-space: nowrap;
  }
  .meta {
    justify-self: end;
    font-size: var(--fs-sm);
    font-weight: 600;
    color: var(--muted);
    font-variant-numeric: tabular-nums;
    white-space: nowrap;
  }
</style>
