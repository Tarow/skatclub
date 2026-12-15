<script lang="ts">
  let { value, label, sub }: { value: string; label: string; sub: string } = $props();
</script>

<div class="panel tile">
  <span class="v value">{value}</span>
  <span class="label">{label}</span>
  <span class="v sub">{sub}</span>
</div>

<style>
  @import '../../styles/breakpoints.css';

  .tile {
    display: flex;
    flex-direction: column;
    min-width: 0;
    padding: 16px 18px;
  }
  .value {
    align-self: flex-start;
    font-size: 2.5rem;
    font-weight: 900;
    font-family: var(--font-display);
    font-stretch: var(--wdth-bid);
    font-variant-numeric: tabular-nums;
    line-height: 1;
  }
  .label {
    margin-top: 8px;
    font-size: 0.875rem;
    font-weight: 800;
  }
  .sub {
    align-self: flex-start;
    max-width: 100%;
    margin-top: 2px;
    overflow: hidden;
    font-size: var(--fs-sm);
    font-weight: 600;
    color: var(--muted);
    white-space: nowrap;
    text-overflow: ellipsis;
  }
  @media (--phone) {
    .value {
      font-size: 2.125rem;
    }
  }
</style>
